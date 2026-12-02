'use strict';

const {createPublicKey, verify} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {createServer} = require('node:http');
const {DatabaseSync} = require('node:sqlite');
const {advanceTrades, applyTrade, TradeError} = require('./direct-trade-model.mjs');
const {applyEnrollment, isEnrollmentAction} = require('./trade-enrollment.mjs');

const tradePath = '/api/direct-trade';
const firebaseKeysUrl = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
const unitPattern = /^[a-z0-9_-]{1,64}$/;
const keyPattern = /^[A-Za-z0-9_-]{1,128}$/;
const jwtPattern = /^[A-Za-z0-9_-]+$/;
const maxBody = 8192;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isKey(value, pattern) {
  return typeof value === 'string' && pattern.test(value) &&
    !Object.hasOwn(Object.prototype, value) && value !== 'prototype';
}

function normalizeSeed(seed) {
  if (!isRecord(seed) || !isRecord(seed.profiles) || !Array.isArray(seed.blocked) ||
      !seed.blocked.every(key => isKey(key, unitPattern))) {
    throw new Error('Trade seed must contain profiles and blocked keys');
  }
  const profiles = {};
  for (const [uid, profile] of Object.entries(seed.profiles)) {
    if (!isKey(uid, uidPattern) || !isRecord(profile) || typeof profile.name !== 'string' ||
        !profile.name.trim() || profile.name.length > 32 || !isRecord(profile.owned) ||
        !Object.entries(profile.owned).every(([key, copies]) => isKey(key, unitPattern) && copies === 1)) {
      throw new Error('Invalid profile in trade seed');
    }
    profiles[uid] = {name: profile.name.trim(), owned: profile.owned,
      registered:Object.keys(profile.owned).sort(), revision: 0, changes: []};
  }
  return {profiles, blocked: [...new Set(seed.blocked)], trades: {}};
}

function openTradeStore(filename, seed) {
  if (!filename) throw new Error('Trade database path is required');
  const initial = seed === undefined ? null : normalizeSeed(seed);
  const database = new DatabaseSync(filename);
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS direct_trade_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        value TEXT NOT NULL
      ) STRICT;
    `);
    const read = database.prepare('SELECT value FROM direct_trade_state WHERE id = 1');
    const write = database.prepare(`
      INSERT INTO direct_trade_state (id,value) VALUES (1,?)
      ON CONFLICT (id) DO UPDATE SET value = excluded.value
    `);

    function transaction(update) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const row = read.get();
        const state = row ? JSON.parse(row.value) : {profiles: {}, blocked: [], trades: {}};
        const result = update(state);
        const next = JSON.stringify(state);
        if (row?.value !== next) write.run(next);
        database.exec('COMMIT');
        return result;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }

    if (initial) transaction(state => {
      for (const [uid, profile] of Object.entries(initial.profiles)) {
        if (!Object.hasOwn(state.profiles, uid)) state.profiles[uid] = profile;
      }
      state.blocked = initial.blocked;
    });

    let timer, deadline;
    function schedule(nextAt) {
      if (nextAt === deadline) return;
      clearTimeout(timer);
      deadline = nextAt;
      if (nextAt === null) return;
      timer = setTimeout(() => {
        deadline = undefined;
        try { schedule(transaction(advanceTrades)); }
        catch (error) {
          console.error('Trade settlement failed:', error.name, error.code || '');
          schedule(Date.now() + 1000);
        }
      }, Math.max(0, nextAt - Date.now()));
      timer.unref();
    }

    schedule(transaction(advanceTrades));
    return {
      run(uid, action, data, now, review) {
        const outcome = transaction(state => {
          let result, failure;
          try {
            result = isEnrollmentAction(action)
              ? applyEnrollment(state, uid, data, now, review?.admin === true, review?.units || [])
              : applyTrade(state, uid, action, data, now);
          }
          catch (error) {
            if (!(error instanceof TradeError)) throw error;
            // Legitimate expiry or settlement can precede a rejected command.
            failure = error;
          }
          return {result, error: failure, nextAt: advanceTrades(state, now)};
        });
        schedule(outcome.nextAt);
        if (outcome.error) throw outcome.error;
        return outcome.result;
      },
      close() {
        clearTimeout(timer);
        database.close();
      }
    };
  } catch (error) {
    database.close();
    throw error;
  }
}

function firebaseVerifier(project, {fetcher = fetch} = {}) {
  if (typeof project !== 'string' || !project.trim()) throw new Error('Firebase project is required');
  let keys = new Map(), expiresAt = 0, retryAt = 0, refresh = null;
  async function loadKeys(now) {
    if (refresh) return refresh;
    refresh = (async () => {
      try {
        const response = await fetcher(firebaseKeysUrl, {signal: AbortSignal.timeout(6000), redirect: 'error'});
        if (!response.ok) throw new Error('Firebase public keys unavailable');
        const body = await response.json();
        if (!Array.isArray(body.keys) || body.keys.length > 32) throw new Error('Unexpected public key set');
        const next = new Map();
        for (const key of body.keys) {
          if (key?.kty !== 'RSA' || key.use && key.use !== 'sig' || key.alg && key.alg !== 'RS256' ||
              !isKey(key.kid, keyPattern) || typeof key.n !== 'string' || key.n.length < 342 ||
              key.n.length > 700 || !jwtPattern.test(key.n) || typeof key.e !== 'string' ||
              !jwtPattern.test(key.e) || key.e.length > 12) continue;
          next.set(key.kid, createPublicKey({key, format: 'jwk'}));
        }
        if (!next.size) throw new Error('No Firebase public signing key');
        const ttl = Number(response.headers.get('cache-control')?.match(/\bmax-age=(\d+)/i)?.[1] ?? 300);
        const age = Math.max(0, Number(response.headers.get('age')) || 0);
        expiresAt = now + Math.max(0, Math.min(86400, ttl - age)) * 1000;
        keys = next;
      } finally {
        retryAt = now + 30_000;
        refresh = null;
      }
    })();
    return refresh;
  }

  return async function verifyFirebaseToken(token) {
    if (typeof token !== 'string' || token.length > 8192) return null;
    const parts = token.split('.');
    if (parts.length !== 3 ||
        !parts.every(part => jwtPattern.test(part) && part.length % 4 !== 1)) return null;
    let header, claims;
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url'));
    } catch { return null; }
    const now = Date.now(), seconds = Math.floor(now / 1000);
    if (header?.alg !== 'RS256' || !isKey(header.kid, keyPattern) ||
        claims?.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
        !isKey(claims.sub, uidPattern) ||
        ![claims.exp, claims.iat, claims.auth_time].every(value => Number.isSafeInteger(value) && value >= 0) ||
        claims.exp <= seconds || claims.iat >= claims.exp ||
        claims.iat > seconds + 30 || claims.auth_time > claims.iat + 30) return null;
    if (refresh) await refresh;
    if ((expiresAt <= now || !keys.has(header.kid)) && retryAt <= now) await loadKeys(now);
    if (!keys.size || expiresAt + 30_000 <= now) throw new Error('Firebase public keys unavailable');
    const publicKey = keys.get(header.kid);
    if (!publicKey) return null;
    const signature = Buffer.from(parts[2], 'base64url');
    return verify('sha256', Buffer.from(parts[0] + '.' + parts[1]), publicKey, signature) ? claims.sub : null;
  };
}

function sendJson(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const contentType = request.headers['content-type']?.split(';', 1)[0].trim();
  if (contentType !== 'application/json') throw new TradeError(415, 'Ожидался JSON.');
  if (Number(request.headers['content-length']) > maxBody) throw new TradeError(413, 'Запрос слишком большой.');
  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({destroyOnReturn: false})) {
    length += chunk.length;
    if (length > maxBody) {
      request.resume();
      throw new TradeError(413, 'Запрос слишком большой.');
    }
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!isRecord(data) || typeof data.action !== 'string' || data.action.length > 24) throw new Error('invalid action');
    return data;
  } catch { throw new TradeError(400, 'Не удалось прочитать запрос.'); }
}

function createTradeHandler({store, authenticate, allowedOrigin = '', admins = [], eligibleUnits = []}) {
  const configuredOrigin = allowedOrigin ? new URL(allowedOrigin).origin : '';
  return async function handleTrade(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Vary', 'Origin');
    const origin = request.headers.origin;
    const localProtocol = request.socket.encrypted ? 'https:' : 'http:';
    const expectedOrigin = configuredOrigin || localProtocol + '//' + request.headers.host;
    if (origin && origin !== expectedOrigin) return sendJson(response, 403, {error: 'Этот источник не разрешён.'});
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      return response.end();
    }
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST, OPTIONS');
      return sendJson(response, 405, {error: 'Этот метод не поддерживается.'});
    }

    try {
      const token = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9._~-]+)$/i)?.[1];
      const uid = token ? await authenticate(token) : null;
      if (!isKey(uid, uidPattern)) return sendJson(response, 401, {error: 'Войди в онлайн-аккаунт.'});
      const data = await readJson(request);
      const result = store.run(uid, data.action, data, Date.now(), {admin:admins.includes(uid), units:eligibleUnits});
      return sendJson(response, 200, result);
    } catch (error) {
      if (error instanceof TradeError) return sendJson(response, error.status, {error: error.message});
      console.error('Trade service request failed:', error.name, error.code || '');
      return sendJson(response, 503, {error: 'Сервис обменов временно недоступен.'});
    }
  };
}

function runServer() {
  const {SVTD_TRADE_DB, SVTD_TRADE_SEED, SVTD_TRADE_ORIGIN, SVTD_PROGRESS_DB, SVTD_PROGRESS_ORIGIN,
    SVTD_TRADE_ADMINS = '', SVTD_TRADE_ELIGIBLE_UNITS = '', SVTD_FIREBASE_PROJECT,
    PORT = '4317', HOST = '127.0.0.1'} = process.env;
  if (!SVTD_TRADE_DB && !SVTD_PROGRESS_DB) throw new Error('Set SVTD_TRADE_DB or SVTD_PROGRESS_DB');
  const authenticate = firebaseVerifier(SVTD_FIREBASE_PROJECT);
  const routes = new Map();
  const stores = [];
  if (SVTD_TRADE_DB) {
    const seed = SVTD_TRADE_SEED ? JSON.parse(readFileSync(SVTD_TRADE_SEED, 'utf8')) : undefined;
    const store = openTradeStore(SVTD_TRADE_DB, seed);
    stores.push(store);
    routes.set(tradePath, createTradeHandler({store, authenticate, allowedOrigin:SVTD_TRADE_ORIGIN,
      admins:SVTD_TRADE_ADMINS.split(',').map(key => key.trim()).filter(key => isKey(key, uidPattern)),
      eligibleUnits:SVTD_TRADE_ELIGIBLE_UNITS.split(',').map(key => key.trim()).filter(key => isKey(key, unitPattern))}));
  }
  if (SVTD_PROGRESS_DB) {
    const {progressPath, openProgressStore, createProgressHandler} = require('./cloud-progress-server.cjs');
    const store = openProgressStore(SVTD_PROGRESS_DB);
    stores.push(store);
    const allowedOrigin = SVTD_PROGRESS_ORIGIN || SVTD_TRADE_ORIGIN;
    routes.set(progressPath, createProgressHandler({store, authenticate, allowedOrigin}));
  }
  const server = createServer({requestTimeout: 15_000}, (request, response) => {
    const route = routes.get(request.url?.split('?', 1)[0]);
    if (route) return void route(request, response);
    response.setHeader('Cache-Control', 'no-store');
    return sendJson(response, 404, {error: 'Страница не найдена.'});
  });
  server.once('close', () => { for (const store of stores) store.close(); });
  server.listen(Number(PORT), HOST, () => console.log('SVTD service listening on ' + HOST + ':' + server.address().port));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
}

module.exports = {tradePath, openTradeStore, createTradeHandler, firebaseVerifier};
if (require.main === module) runServer();

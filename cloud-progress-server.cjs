'use strict';

const {DatabaseSync} = require('node:sqlite');

const progressPath = '/api/cloud-progress';
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_DEPTH = 32;
const MAX_VALUES = 100_000;
const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const UNIT_PATTERN = /^[a-z0-9_-]{1,64}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const LOCAL_METADATA = new Set(['accountrevision', 'lastseen', 'lastexport', 'seenver', 'cloudprogress', 'directtrade']);
const CREDENTIAL_KEYS = new Set([
  'rt', 'token', 'idtoken', 'refreshtoken', 'accesstoken', 'devicetoken', 'authtoken', 'authorization',
  'cookie', 'password', 'passphrase', 'apikey', 'credential', 'credentials', 'session', 'sessionid'
]);
const PROGRESS_RECORDS = ['own', 'done', 'claimed', 'promos', 'used', 'set', 'inv', 'pet', 'tro'];
const SELECTED_UNITS = ['lo', 'lp'];

class ProgressError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function badSave() {
  return new ProgressError(400, 'Не удалось прочитать сохранение.');
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function balance(value) {
  return Number.isFinite(value) && value >= 0;
}

function sanitizeProgress(progress) {
  if (!isRecord(progress) || !isRecord(progress.own) || !balance(progress.bank) || !balance(progress.seeds) ||
      (progress.gem !== undefined && !balance(progress.gem)) ||
      PROGRESS_RECORDS.some(field => progress[field] !== undefined && !isRecord(progress[field])) ||
      SELECTED_UNITS.some(field => progress[field] !== undefined &&
        (!Array.isArray(progress[field]) || !progress[field].every(key => typeof key === 'string' && UNIT_PATTERN.test(key)))) ||
      Object.entries(progress.own).some(([unit, copies]) =>
        !UNIT_PATTERN.test(unit) || (copies !== 0 && copies !== 1 && typeof copies !== 'boolean'))) {
    throw badSave();
  }

  let values = 0;
  function sanitize(value, depth) {
    if (++values > MAX_VALUES || depth > MAX_DEPTH) throw badSave();
    if (value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value.map(item => sanitize(item, depth + 1));
    if (!isRecord(value)) throw badSave();

    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key) || key.length > 256) throw badSave();
      const lower = key.toLowerCase();
      if (CREDENTIAL_KEYS.has(lower) || (depth === 0 && LOCAL_METADATA.has(lower))) continue;
      if (depth === 0 && lower === 'fb') {
        if (key !== 'fb' || !isRecord(item)) continue;
        const profile = {};
        for (const field of ['nick', 'fav']) {
          if (typeof item[field] === 'string' && item[field].length <= 64) profile[field] = item[field];
        }
        if (Object.keys(profile).length) result.fb = profile;
        continue;
      }
      result[key] = sanitize(item, depth + 1);
    }
    return result;
  }

  return sanitize(progress, 0);
}

function openProgressStore(filename) {
  if (!filename) throw new Error('Progress database path is required');
  const database = new DatabaseSync(filename);
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS cloud_progress (
        uid TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        saved_at INTEGER NOT NULL,
        data TEXT NOT NULL
      ) STRICT;
    `);
    const select = database.prepare('SELECT revision, saved_at, data FROM cloud_progress WHERE uid = ?');
    const update = database.prepare(`
      INSERT INTO cloud_progress (uid, revision, saved_at, data) VALUES (?, ?, ?, ?)
      ON CONFLICT (uid) DO UPDATE SET revision = excluded.revision, saved_at = excluded.saved_at, data = excluded.data
    `);
    function read(uid) {
      const row = select.get(uid);
      return row ? {revision: row.revision, savedAt: row.saved_at, data: JSON.parse(row.data)} :
        {revision: 0, savedAt: null, data: null};
    }
    function write(uid, revision, input) {
      if (!Number.isSafeInteger(revision) || revision < 0 || revision === Number.MAX_SAFE_INTEGER) throw badSave();
      const data = sanitizeProgress(input);
      const encoded = JSON.stringify(data);
      if (Buffer.byteLength(encoded) > MAX_BODY_BYTES) throw new ProgressError(413, 'Сохранение слишком большое.');

      database.exec('BEGIN IMMEDIATE');
      try {
        const current = read(uid);
        if (current.revision !== revision) {
          database.exec('COMMIT');
          return {conflict: true, snapshot: current};
        }
        const snapshot = {revision: revision + 1, savedAt: Date.now(), data};
        update.run(uid, snapshot.revision, snapshot.savedAt, encoded);
        database.exec('COMMIT');
        return {conflict: false, snapshot};
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    return {read, write, close: () => database.close()};
  } catch (error) {
    database.close();
    throw error;
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';', 1)[0].trim() !== 'application/json') {
    throw new ProgressError(415, 'Ожидался JSON.');
  }
  const tooLarge = () => new ProgressError(413, 'Сохранение слишком большое.');
  if (Number(request.headers['content-length']) > MAX_BODY_BYTES) throw tooLarge();

  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({destroyOnReturn: false})) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      request.resume();
      throw tooLarge();
    }
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw badSave(); }
  if (!isRecord(data)) throw badSave();
  return data;
}

function createProgressHandler({store, authenticate, allowedOrigin = ''}) {
  const configuredOrigin = allowedOrigin ? new URL(allowedOrigin).origin : '';
  return async function handleProgress(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Vary', 'Origin');
    const origin = request.headers.origin;
    const protocol = request.socket.encrypted ? 'https:' : 'http:';
    const expectedOrigin = configuredOrigin || protocol + '//' + request.headers.host;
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
      const token = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9._~-]{1,8192})$/i)?.[1];
      const uid = token ? await authenticate(token) : null;
      if (typeof uid !== 'string' || !UID_PATTERN.test(uid)) {
        return sendJson(response, 401, {error: 'Войди в онлайн-аккаунт.'});
      }
      const command = await readJson(request);
      if (command.action === 'read') return sendJson(response, 200, store.read(uid));
      if (command.action !== 'write') throw badSave();

      const {conflict, snapshot} = store.write(uid, command.revision, command.data);
      if (conflict) return sendJson(response, 409, {...snapshot, error: 'Сохранение уже обновлено в другом браузере.'});
      return sendJson(response, 200, snapshot);
    } catch (error) {
      if (error instanceof ProgressError) return sendJson(response, error.status, {error: error.message});
      console.error('Cloud progress request failed:', error.name, error.code || '');
      return sendJson(response, 503, {error: 'Хранилище сохранений временно недоступно.'});
    }
  };
}

module.exports = {progressPath, openProgressStore, createProgressHandler};

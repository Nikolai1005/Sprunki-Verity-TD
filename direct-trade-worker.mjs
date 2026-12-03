import {applyTrade, advanceTrades, TradeError} from './direct-trade-model.mjs';
import {applyEnrollment, isEnrollmentAction} from './trade-enrollment.mjs';
import {verifyTradeAdminProof} from './trade-admin-proof.mjs';

const path = '/api/direct-trade';
const maxBody = 8192;
const maxStateBytes = 768 * 1024;
const maxEnrollmentBytes = 64 * 1024;
const maxAttempts = 6;
const emptyState = '{"profiles":{},"blocked":[],"trades":{}}';
const safeId = /^[a-zA-Z0-9_-]{1,128}$/;
const unitId = /^[a-z0-9_-]{1,64}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true});
const validKey = (pattern, value) => typeof value === 'string' && pattern.test(value) &&
  !Object.hasOwn(Object.prototype, value) && value !== 'prototype';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const busyMessage = 'Обмен обновился. Попробуй ещё раз.';
const defaultEnrollmentUnits = ['sadity', 'moggity', 'cruelity', 'falsity', 'galaxity', 'demonity'];

function configuredKeys(value, pattern) {
  if (typeof value !== 'string' || value.length > 16384) return [];
  const keys = value.split(',').map(key => key.trim()).filter(Boolean);
  return keys.every(key => validKey(pattern, key)) ? [...new Set(keys)] : [];
}

function verifiedProfile({uid, name, owned}) {
  if (!validKey(safeId, uid) || typeof name !== 'string' || !name.trim() || name.length > 32 ||
      !record(owned) || Object.entries(owned).some(([unit, copies]) => !validKey(unitId, unit) || copies !== 1)) {
    throw new TradeError(400, 'Неверные данные подтверждённого профиля.');
  }
  return {uid, name:name.trim(), owned:{...owned}};
}

function enrollState(state, {uid, name, owned}) {
  if (Object.hasOwn(state.profiles, uid)) return false;
  state.profiles[uid] = {name, owned:{...owned}, registered:Object.keys(owned).sort(), revision:0, changes:[]};
  return true;
}

let cachedSeed;
function readEnrollments(raw) {
  if (raw === undefined || raw === '') return null;
  if (raw === cachedSeed?.raw) return cachedSeed.value;
  try {
    if (typeof raw !== 'string' || encoder.encode(raw).byteLength > maxEnrollmentBytes) throw Error();
    const seed = JSON.parse(raw);
    if (!record(seed?.profiles) || (seed.blocked !== undefined &&
        (!Array.isArray(seed.blocked) || !seed.blocked.every(unit => validKey(unitId, unit))))) throw Error();
    const profiles = new Map(Object.entries(seed.profiles).map(([uid, profile]) => {
      if (!record(profile)) throw Error();
      return [uid, verifiedProfile({uid, name:profile.name, owned:profile.owned})];
    }));
    const value = {profiles, blocked:seed.blocked ? [...new Set(seed.blocked)].sort() : null};
    cachedSeed = {raw, value};
    return value;
  } catch { throw Error('Invalid trusted enrollment configuration'); }
}

function openD1Trade(binding) {
  // Read stale writes back from the primary even if replicas are available.
  const database = binding.withSession ? binding.withSession('first-primary') : binding;
  async function change(callback, clock = Date.now) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const row = await database.prepare('SELECT revision, state FROM direct_trade_state WHERE id = 1').first();
      const revision = row?.revision ?? 0;
      const previous = row?.state ?? emptyState;
      const state = JSON.parse(previous);
      const now = clock();
      advanceTrades(state, now);
      let result;
      let failure;
      try { result = callback(state, now); }
      catch (error) {
        if (!(error instanceof TradeError)) throw error;
        // A rejected action may still have followed a legitimate timed completion.
        failure = error;
      }
      const nextAt = advanceTrades(state, now);
      const encoded = JSON.stringify(state);
      if (previous !== encoded) {
        if (encoder.encode(encoded).byteLength > maxStateBytes) {
          throw new TradeError(503, 'Реестр обменов временно недоступен.');
        }
        const statement = revision === 0
          ? database.prepare('INSERT INTO direct_trade_state (id, revision, state) VALUES (1, 1, ?) ON CONFLICT(id) DO NOTHING').bind(encoded)
          : database.prepare('UPDATE direct_trade_state SET revision = revision + 1, state = ? WHERE id = 1 AND revision = ?').bind(encoded, revision);
        const written = await statement.run();
        if (!written.success) throw Error('Could not commit trade state');
        if (written.meta.changes !== 1) continue;
      }
      return { result, failure, nextAt };
    }
    throw new TradeError(409, busyMessage);
  }
  return {
    run(uid, action, data, clock, enrollment, review) {
      return change((state, now) => {
        if (enrollment) {
          if (enrollment.blocked) state.blocked = enrollment.blocked;
          const own = enrollment.profiles.get(uid);
          if (own) enrollState(state, own);
          if (action === 'invite' && Object.hasOwn(state.profiles, uid)) {
            const target = enrollment.profiles.get(data.target);
            if (target) enrollState(state, target);
          }
        }
        if (isEnrollmentAction(action)) {
          return applyEnrollment(state, uid, data, now, review?.admin === true, review?.units || []);
        }
        return applyTrade(state, uid, action, data, now);
      }, clock);
    },
    advance(clock) {
      return change(() => undefined, clock);
    },
    // Call only from an authenticated operator or trusted grant pipeline, not the HTTP handler.
    enroll(profile, clock) {
      const verified = verifiedProfile(profile);
      return change(state => enrollState(state, verified), clock);
    }
  };
}

async function commandFrom(request) {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new TradeError(415, 'Ожидался JSON.');
  }
  if (Number(request.headers.get('content-length')) > maxBody) throw new TradeError(413, 'Запрос слишком большой.');
  if (!request.body) throw new TradeError(400, 'Не удалось прочитать запрос.');
  const stream = request.body.getReader();
  const body = new Uint8Array(maxBody);
  let length = 0;
  try {
    while (true) {
      const {value, done} = await stream.read();
      if (done) break;
      if (length + value.byteLength > maxBody) {
        await stream.cancel();
        throw new TradeError(413, 'Запрос слишком большой.');
      }
      body.set(value, length);
      length += value.byteLength;
    }
  } finally { stream.releaseLock(); }
  try {
    const data = JSON.parse(decoder.decode(body.subarray(0, length)));
    if (!record(data) || typeof data.action !== 'string' || data.action.length > 24) throw Error();
    return data;
  } catch { throw new TradeError(400, 'Не удалось прочитать запрос.'); }
}

function createTradeHandler({ authenticate, pagesOrigin = 'https://nikolai1005.github.io', clock = Date.now } = {}) {
  if (typeof authenticate !== 'function') throw new TypeError('Firebase token verifier is required');
  return async function handleTrade(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== path) return new Response('Not found', {status:404});
    const headers = new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Vary:'Origin'});
    const json = (body, status = 200) => Response.json(body, {status,headers});
    try {
      const origin = request.headers.get('origin');
      const allowed = env.SVTD_TRADE_ORIGIN ? new URL(env.SVTD_TRADE_ORIGIN).origin : pagesOrigin;
      if (origin && origin !== allowed && origin !== url.origin) return json({error:'Этот источник не разрешён.'}, 403);
      if (origin) {
        headers.set('Access-Control-Allow-Origin', origin);
        headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      }
      if (request.method === 'OPTIONS') return new Response(null, {status:204,headers});
      if (request.method !== 'POST') {
        headers.set('Allow', 'POST, OPTIONS');
        return json({error:'Этот метод не поддерживается.'}, 405);
      }
      const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~-]{1,8192})$/i)?.[1];
      const uid = token ? await authenticate(token, env.FIREBASE_PROJECT || 'sprunki-verity-td') : null;
      if (!validKey(safeId, uid)) return json({error:'Войди в онлайн-аккаунт.'}, 401);
      const data = await commandFrom(request);
      const store = openD1Trade(env.DB);
      let review = null;
      if (isEnrollmentAction(data.action)) {
        const reviewing = data.action === 'enrollmentQueue' || data.action === 'enrollmentDecide';
        review = {
          admin:reviewing && (configuredKeys(env.SVTD_TRADE_ADMINS, safeId).includes(uid) ||
            await verifyTradeAdminProof(data.adminProof, uid, data, clock())),
          units:env.SVTD_TRADE_ELIGIBLE_UNITS === undefined ? defaultEnrollmentUnits :
            configuredKeys(env.SVTD_TRADE_ELIGIBLE_UNITS, unitId)
        };
      }
      const outcome = await store.run(uid, data.action, data, clock, readEnrollments(env.SVTD_TRADE_ENROLLMENTS), review);
      // Settle without needing a participant to keep the page open. Any subsequent
      // request will also settle overdue trades if deployment interrupts this task.
      if (data.action === 'ready' && outcome.nextAt !== null && ctx?.waitUntil) {
        const delay = Math.max(0, outcome.nextAt - clock()) + 20;
        ctx.waitUntil(new Promise(resolve => setTimeout(resolve, delay))
          .then(() => store.advance(clock)).catch(error => console.error('Trade settlement failed:', error.name)));
      }
      if (outcome.failure) return json({error:outcome.failure.message}, outcome.failure.status);
      return json(outcome.result);
    } catch (error) {
      if (error instanceof TradeError) return json({error:error.message}, error.status);
      console.error('Trade request failed:', error.name);
      return json({error:'Реестр обменов временно недоступен.'}, 503);
    }
  };
}

export {createTradeHandler, openD1Trade, path as tradePath};

import {verifyFirebaseToken} from './auth.js';
import {finishMail, pollSnapshot, prune, queueFeedback, queueWeekly, retryMail, saveVote, takeMail} from './db.js';
import {mailConfigured, sendMail} from './mail.js';
import {POLL_OPTIONS, weekAt} from './poll.js';

const day = 86_400_000;
const options = new Set(POLL_OPTIONS.map(({id}) => id));
const encoder = new TextEncoder();
const feedbackId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function json(body, status = 200, origin) {
  const headers = {'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8', vary: 'Origin'};
  if (origin) headers['access-control-allow-origin'] = origin;
  return new Response(JSON.stringify(body), {status, headers});
}

function allowedOrigin(origin, configured = '') {
  return Boolean(origin && configured.split(',').some(value => value.trim() === origin));
}

async function bodyOf(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, {stream: true});
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function accountHash(uid, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(uid)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

function feedbackFields(body) {
  if (!body || typeof body.id !== 'string' || !feedbackId.test(body.id) ||
      !['bug', 'idea'].includes(body.type) || typeof body.title !== 'string' || typeof body.body !== 'string') return null;
  const title = body.title.replace(/\s+/g, ' ').trim();
  const text = body.body.replace(/\r\n?/g, '\n').trim();
  const forbidden = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
  if (!title || !text || title.length > 72 || text.length > 600 || forbidden.test(title) || forbidden.test(text)) return null;
  return {id: body.id.toLowerCase(), type: body.type, title, body: text};
}

export async function drainMail(env, now = Date.now(), fetcher = fetch) {
  if (!mailConfigured(env)) return;
  const jobs = await takeMail(env.DB, now);
  const runs = await Promise.allSettled(jobs.map(async job => {
    let outcome;
    try {
      outcome = await sendMail(env, job, fetcher);
    } catch {
      outcome = 'retry';
    }
    const updatedAt = Date.now();
    if (outcome === 'sent') await finishMail(env.DB, job, updatedAt);
    else await retryMail(env.DB, job, updatedAt, {permanent: outcome === 'failed'});
  }));
  if (runs.some(result => result.status === 'rejected')) throw new Error('Community outbox update failed');
}

async function handle(request, env, ctx) {
  const origin = request.headers.get('origin');
  if (!allowedOrigin(origin, env.ALLOWED_ORIGINS)) return json({error: 'origin'}, 403);
  const path = new URL(request.url).pathname;
  const method = {'/v1/poll': 'GET', '/v1/vote': 'PUT', '/v1/feedback': 'POST'}[path];
  if (!method || typeof method !== 'string') return json({error: 'not_found'}, 404, origin);
  if (request.method === 'OPTIONS') return new Response(null, {
    status: 204,
    headers: {
      vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
      'access-control-allow-origin': origin,
      'access-control-allow-methods': method,
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-max-age': '600'
    }
  });
  const reply = (content, status = 200) => json(content, status, origin);
  const unavailable = () => reply({error: 'unavailable', message: 'Связь с Центром временно недоступна.'}, 503);
  if (request.method !== method) return reply({error: 'method'}, 405);
  if (!env.DB || typeof env.ACCOUNT_HASH_KEY !== 'string' || env.ACCOUNT_HASH_KEY.length < 32 || !env.FIREBASE_PROJECT_ID) return unavailable();

  try {
    const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/i)?.[1];
    const account = token && await verifyFirebaseToken(token, env.FIREBASE_PROJECT_ID);
    if (!account) return reply({error: 'login_required', message: 'Подключись к игровому аккаунту и попробуй снова.'}, 401);
    const uidHash = await accountHash(account.uid, env.ACCOUNT_HASH_KEY);
    if (method === 'GET') return reply(await pollSnapshot(env.DB, weekAt(Date.now()), uidHash));

    const body = await bodyOf(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return reply({error: 'invalid_request', message: 'Проверь данные и попробуй снова.'}, 400);
    }
    const now = Date.now();
    if (method === 'PUT') {
      const week = weekAt(now);
      if (body.weekId !== week.weekId) return reply({error: 'week_closed', message: 'Уже началось новое голосование.'}, 409);
      if (!options.has(body.optionId)) return reply({error: 'invalid_option', message: 'Выбери вариант голосования.'}, 400);
      const state = await saveVote(env.DB, week, uidHash, body.optionId);
      return state ? reply(state) : reply({error: 'week_closed', message: 'Уже началось новое голосование.'}, 409);
    }

    if (!mailConfigured(env)) return unavailable();
    const fields = feedbackFields(body);
    if (!fields) return reply({error: 'invalid_feedback', message: 'Проверь заголовок и описание жалобы или идеи.'}, 400);
    const result = await queueFeedback(env.DB, {...fields, uidHash, now});
    if (result.ok) {
      ctx.waitUntil(drainMail(env).catch(() => console.error('Community feedback delivery deferred')));
      return reply(result, 202);
    }
    return reply({error: result.error, message: result.message}, result.status);
  } catch {
    console.error('Community request failed');
    return unavailable();
  }
}

async function scheduled(env, now = Date.now()) {
  if (!env.DB || !mailConfigured(env)) return;
  const closed = weekAt(now - 7 * day);
  if (/^\d{4}-\d{2}-\d{2}$/.test(env.WEEKLY_START_WEEK || '') && closed.weekId >= env.WEEKLY_START_WEEK) {
    await queueWeekly(env.DB, closed, now);
  }
  await drainMail(env, now);
  await prune(env.DB, now);
}

export default {
  fetch: handle,
  scheduled(_event, env, ctx) {
    ctx.waitUntil(scheduled(env));
  }
};

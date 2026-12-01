import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {weekAt} from './poll.js';
import worker, {drainMail} from './worker.js';
import {saveVote} from './db.js';

const origin = 'https://nikolai1005.github.io';
const project = 'svtd-community-test';

function d1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('./migrations/0001.sql', import.meta.url), 'utf8'));
  const api = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      const bind = (...values) => ({
        async first() { return statement.get(...values) || null; },
        async all() { return {results: statement.all(...values)}; },
        async run() { return statement.run(...values); }
      });
      return Object.assign(bind(), {bind});
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) await statement.run();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return {api, sqlite};
}

async function identities() {
  const algorithm = {name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'};
  const keys = await crypto.subtle.generateKey(algorithm, true, ['sign','verify']);
  const jwk = {...await crypto.subtle.exportKey('jwk', keys.publicKey), kid: 'svtd-test-key'};
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  async function token(uid, audience = project) {
    const now = Math.floor(Date.now() / 1000);
    const claims = {sub: uid, iss: 'https://securetoken.google.com/' + audience,
      aud: audience, iat: now - 1, auth_time: now - 2, exp: now + 3600};
    const parts = encode({alg:'RS256',kid:jwk.kid}) + '.' + encode(claims);
    const signed = await crypto.subtle.sign(algorithm, keys.privateKey, new TextEncoder().encode(parts));
    return parts + '.' + Buffer.from(signed).toString('base64url');
  }
  return {jwk, token};
}

test('each Moscow voting week closes on Monday at 00:00', () => {
  const boundary = Date.parse('2026-12-07T00:00:00+03:00');
  assert.deepEqual(weekAt(boundary - 1), {weekId:'2026-11-30', endsAt:boundary});
  assert.equal(weekAt(boundary).weekId, '2026-12-07');
});

test('verified API, weekly total, message retries and provider idempotency', async (t) => {
  const {api, sqlite} = d1();
  t.after(() => sqlite.close());
  const {jwk, token} = await identities();
  const tokens = [await token('user-one'), await token('user-two'), await token('someone-else','another-project')];
  let failOnce = true;
  const mails = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (new URL(url).hostname === 'www.googleapis.com') {
      return Response.json({keys: [jwk]}, {headers:{'cache-control':'max-age=300'}});
    }
    assert.equal(url, 'https://api.resend.com/emails');
    mails.push({key: init.headers['idempotency-key'], payload: JSON.parse(init.body)});
    if (failOnce) {
      failOnce = false;
      return new Response(null,{status:503});
    }
    return Response.json({id:'simulated-delivery'});
  });
  const env = {
    DB: api, ALLOWED_ORIGINS: origin, FIREBASE_PROJECT_ID: project, ACCOUNT_HASH_KEY: 'test'.repeat(12),
    MAIL_API_KEY: 'test-key', MAIL_FROM: 'from@example.test', ADMIN_EMAIL: 'admin@example.test'
  };
  const ctx = {work:[], waitUntil(promise) { this.work.push(promise); }};
  async function request(path, {method = 'GET', uid = 0, body, requestOrigin = origin, credentials = true} = {}) {
    const headers = {origin:requestOrigin};
    if (credentials) headers.authorization = 'Bearer ' + tokens[uid];
    if (body !== undefined) headers['content-type'] = 'application/json';
    return worker.fetch(new Request('https://worker.example.test/v1/' + path,
      {method,headers,body:body === undefined ? undefined : JSON.stringify(body)}), env, ctx);
  }
  const preflight = await request('vote', {method:'OPTIONS',credentials:false});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin);
  assert.equal(preflight.headers.get('access-control-allow-methods'),'PUT');
  assert.equal((await request('poll',{requestOrigin:'https://other.example.test'})).status,403);
  assert.equal((await request('poll',{credentials:false})).status,401);
  assert.equal((await request('poll',{uid:2})).status,401);
  const poll = await (await request('poll')).json();
  assert.equal(poll.total,0);

  const cast = (uid, optionId, weekId = poll.weekId) => request('vote',{method:'PUT',uid,body:{weekId,optionId}});
  assert.equal((await cast(0,'wrong')).status,400);
  assert.equal((await cast(0,'trading','1900-01-01')).status,409);
  assert.equal((await (await cast(0,'new-bosses')).json()).total,1);
  assert.equal((await (await cast(0,'trading')).json()).total,1);
  assert.equal((await (await cast(1,'winter-event')).json()).total,2);
  assert.equal((await (await request('poll')).json()).vote,'trading');

  const feedback = {id:crypto.randomUUID(),type:'bug',title:'Ошибка',body:'После клика окно пропало.'};
  const post = (body) => request('feedback',{method:'POST',body});
  assert.equal((await post({...feedback,body:'ы'.repeat(3000)})).status,400);
  assert.equal((await post(feedback)).status,202);
  await Promise.all(ctx.work.splice(0));
  assert.equal(mails.length,1);
  assert.equal(mails[0].payload.to[0],'admin@example.test');
  assert.match(mails[0].payload.text,/окно пропало/);
  assert.equal((await post(feedback)).status,202);
  assert.equal((await post({...feedback, title:'Подмена'})).status,409);
  await Promise.all(ctx.work.splice(0));
  assert.equal(mails.length,1);
  await drainMail(env, Date.now()+120_000);
  assert.equal(mails.length,2);
  assert.equal(mails[0].key,mails[1].key);
  assert.equal(sqlite.prepare("SELECT state FROM community_mail WHERE kind = 'feedback'").get().state,'sent');
  assert.equal(sqlite.prepare("SELECT payload FROM community_mail WHERE kind = 'feedback'").get().payload,null);

  const closed = weekAt(Date.now()-7*86_400_000);
  assert.equal(await saveVote(env.DB, closed, 'filtered', 'trading'),null);
  sqlite.prepare('INSERT INTO community_votes (week_id,uid_hash,option_id) VALUES (?,?,?)').run(closed.weekId,'seed','new-bosses');
  env.WEEKLY_START_WEEK = closed.weekId;
  worker.scheduled({},env,ctx);
  await Promise.all(ctx.work.splice(0));
  worker.scheduled({},env,ctx);
  await Promise.all(ctx.work.splice(0));
  assert.equal(mails.length,3);
  assert.match(mails[2].key,/^svtd\/weekly\//);
  assert.match(mails[2].payload.text,/Всего голосов: 1/);
  assert.match(mails[2].payload.text,/Новые боссы — 1/);
  assert.equal(sqlite.prepare("SELECT state FROM community_mail WHERE kind = 'weekly'").get().state,'sent');
});

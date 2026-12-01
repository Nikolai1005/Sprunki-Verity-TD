import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {weekAt} from './poll.js';
import worker from './worker.js';
import {saveVote} from './db.js';

const origin = 'https://nikolai1005.github.io';
const project = 'svtd-community-test';
const database = 'https://community-fixture.firebaseio.com';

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

test('shared voting and admin-only game mailbox', async (t) => {
  const {api, sqlite} = d1();
  t.after(() => sqlite.close());
  const {jwk, token} = await identities();
  const tokens = [await token('user-one'), await token('user-two'), await token('someone-else','another-project'), await token('owner')];
  let role = true;
  let roleChecks = 0;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    if (url.hostname === 'www.googleapis.com') {
      return Response.json({keys: [jwk]}, {headers:{'cache-control':'max-age=300'}});
    }
    assert.equal(url.origin, database);
    assert.ok(!init.method || init.method === 'GET');
    assert.equal(init.redirect, 'error');
    roleChecks++;
    if (url.pathname === '/admins/owner.json') {
      assert.equal(url.searchParams.get('auth'), tokens[3]);
      return Response.json(role);
    }
    assert.equal(url.pathname, '/admins/user-one.json');
    assert.equal(url.searchParams.get('auth'), tokens[0]);
    return Response.json(null);
  });
  const env = {
    DB: api, ALLOWED_ORIGINS: origin, FIREBASE_PROJECT_ID: project,
    FIREBASE_DATABASE_URL: database, ACCOUNT_HASH_KEY: 'test'.repeat(12)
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
  const accepted = await post(feedback);
  assert.equal(accepted.status,201);
  assert.deepEqual(await accepted.json(),{ok:true,id:feedback.id,status:'received'});
  assert.equal((await post(feedback)).status,201);
  assert.equal((await post({...feedback, title:'Подмена'})).status,409);
  assert.equal((await request('inbox',{credentials:false})).status,401);
  assert.equal(roleChecks,0);
  assert.equal((await request('inbox')).status,403);
  const readInbox = (query = '') => request('inbox'+query,{uid:3});
  const result = await readInbox();
  assert.equal(result.status,200);
  assert.equal(result.headers.get('cache-control'),'no-store');
  const first = await result.json();
  assert.deepEqual(first.entries.map(entry=>entry.kind),['feedback']);
  assert.deepEqual(Object.keys(first.entries[0]).sort(),['createdAt','id','kind','payload']);
  assert.equal(first.entries[0].payload.body,feedback.body);
  assert.equal((await readInbox('?before=0')).status,400);

  const closed = weekAt(Date.now()-7*86_400_000);
  assert.equal(await saveVote(env.DB, closed, 'filtered', 'trading'),null);
  sqlite.prepare('INSERT INTO community_votes (week_id,uid_hash,option_id) VALUES (?,?,?)').run(closed.weekId,'seed','new-bosses');
  env.WEEKLY_START_WEEK = closed.weekId;
  // Opening the mailbox recovers a closed result even if the cron has not run yet.
  const second = await (await readInbox()).json();
  assert.deepEqual(second.entries.map(entry=>entry.kind),['weekly','feedback']);
  assert.equal(second.entries[0].payload.totals['new-bosses'],1);
  assert.equal(second.entries[0].payload.total,1);
  for(let i=0;i<2;i++){
    worker.scheduled({},env,ctx);
    await Promise.all(ctx.work.splice(0));
  }
  assert.equal((await (await readInbox()).json()).entries.length,2);
  role = false;
  assert.equal((await readInbox()).status,403);
});

'use strict';

const assert = require('node:assert/strict');
const {generateKeyPairSync, sign} = require('node:crypto');
const {once} = require('node:events');
const {mkdtemp, rm} = require('node:fs/promises');
const {createServer} = require('node:http');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const {test} = require('node:test');
const {setTimeout: delay} = require('node:timers/promises');
const {createTradeHandler, firebaseVerifier, openTradeStore, tradePath} = require('./direct-trade-server.cjs');

test('Firebase identity comes from a signed project-scoped token', async () => {
  const project = 'svtd-fixture';
  const now = Math.floor(Date.now() / 1000);
  const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
  const jwk = {kid: 'test-key', ...publicKey.export({format: 'jwk'})};
  let fetches = 0;
  const authenticate = firebaseVerifier(project, {fetcher: async () => {
    fetches++;
    return Response.json({keys: [jwk]}, {headers: {'cache-control': 'max-age=300'}});
  }});
  const claims = {sub: 'alice', aud: project, iss: 'https://securetoken.google.com/' + project, iat: now - 20, auth_time: now - 30, exp: now + 60};
  const encode = object => Buffer.from(JSON.stringify(object)).toString('base64url');
  const header = encode({alg: 'RS256', kid: jwk.kid});
  function token(payload) {
    const input = header + '.' + encode(payload);
    return input + '.' + sign('sha256', Buffer.from(input), privateKey).toString('base64url');
  }
  const alice = token(claims);
  const forged = header + '.' + encode({...claims, sub: 'bob'}) + '.' + alice.split('.')[2];
  assert.equal(await authenticate(alice), 'alice');
  assert.equal(await authenticate(token({...claims, aud: 'other-project'})), null);
  assert.equal(await authenticate(token({...claims, exp: now - 10})), null);
  assert.equal(await authenticate(forged), null);
  assert.equal(fetches, 1);
});

test('both holdings settle without clients after a restart and are not overwritten or issued twice', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'svtd-trade-server-test-'));
  const file = join(directory, 'trades.sqlite');
  const seed = {blocked: [], profiles: {
    alice: {name: 'Alice', owned: {verity: 1, sadity: 1}},
    bob: {name: 'Bob', owned: {lovity: 1, falsity: 1}}
  }};
  let server, store, endpoint;
  async function stop() {
    if (!server) return;
    await new Promise(resolve => server.close(resolve));
    store.close();
    server = null;
  }
  t.after(async () => {
    await stop();
    await rm(directory, {recursive: true, force: true});
  });
  async function start() {
    store = openTradeStore(file, seed);
    server = createServer(createTradeHandler({
      store,
      authenticate: token => ({aliceToken: 'alice', bobToken: 'bob'})[token]
    }));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    endpoint = 'http://127.0.0.1:' + server.address().port + tradePath;
  }
  async function call(uid, action, data = {}, status = 200, extraHeaders = {}) {
    const headers = {'Content-Type': 'application/json', ...extraHeaders};
    if (uid) headers.Authorization = 'Bearer ' + uid + 'Token';
    const response = await fetch(endpoint, {method: 'POST', headers, body: JSON.stringify({action, ...data})});
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }
  await start();
  await call(null, 'state', {}, 401);
  await call('alice', 'state', {}, 403, {Origin: 'https://outside.example'});
  const ownState = await call('alice', 'state', {uid: 'bob', inventory: {falsity: 1}});
  assert.equal(ownState.uid, 'alice');
  assert.deepEqual(ownState.inventory, seed.profiles.alice.owned);
  await call('alice', 'enroll', {uid: 'alice', inventory: {falsity: 1}}, 404);
  const {id} = await call('alice', 'invite', {target: 'bob'});
  await call('alice', 'accept', {id}, 403);
  await call('bob', 'accept', {id});
  await call('alice', 'offer', {id, version: 0, units: ['sadity']});
  await call('bob', 'offer', {id, version: 1, units: ['falsity']});
  await call('alice', 'ready', {id, version: 2});
  const both = await call('bob', 'ready', {id, version: 2});
  const scheduled = both.trades.find(trade => trade.id === id);
  assert.equal(scheduled.status, 'countdown');
  assert.equal(scheduled.finishAt - both.serverNow, 3000);
  assert.equal(both.revision, 0);

  await stop();
  await start();
  const connection = new DatabaseSync(file, {readOnly: true});
  let settled;
  try {
    const read = connection.prepare('SELECT value FROM direct_trade_state WHERE id = 1');
    assert.equal(JSON.parse(read.get().value).trades[id].status, 'countdown');
    for (let i = 0; i < 80; i++) {
      settled = JSON.parse(read.get().value);
      if (settled.trades[id].status === 'completed') break;
      await delay(50);
    }
  } finally { connection.close(); }
  assert.equal(settled.trades[id].status, 'completed');
  assert.deepEqual(settled.profiles.alice.owned, {verity: 1, falsity: 1});
  assert.deepEqual(settled.profiles.bob.owned, {lovity: 1, sadity: 1});

  await stop();
  await start();
  const alice = await call('alice', 'complete', {id});
  const bob = await call('bob', 'complete', {id});
  assert.deepEqual(alice.changes, [{revision: 1, removed: ['sadity'], added: ['falsity']}]);
  assert.deepEqual(bob.changes, [{revision: 1, removed: ['falsity'], added: ['sadity']}]);
  assert.deepEqual(alice.inventory, settled.profiles.alice.owned);
  assert.deepEqual(bob.inventory, settled.profiles.bob.owned);
  assert.deepEqual(await call('bob', 'count', {unit: 'falsity'}), {unit: 'falsity', count: 1});
});

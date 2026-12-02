'use strict';

const assert = require('node:assert/strict');
const {once} = require('node:events');
const {mkdtemp, rm} = require('node:fs/promises');
const {createServer} = require('node:http');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {test} = require('node:test');
const {createProgressHandler, openProgressStore, progressPath} = require('./cloud-progress-server.cjs');

const firstSave = {
  bank: 1740,
  seeds: 125,
  gem: 29,
  own: {verity: 1, lovity: 1, demonity: 1},
  lo: ['verity', 'demonity'],
  done: {easy: true},
  bossRush: {runs: 3},
  fb: {nick: 'Игрок', fav: 'demonity'}
};

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'svtd-progress-test-'));
  const file = join(directory, 'progress.sqlite');
  const identities = new Map([['firstBrowser', 'alice'], ['secondBrowser', 'alice'], ['bobBrowser', 'bob']]);
  let endpoint, server, store;

  async function stop() {
    if (!server) return;
    await new Promise(resolve => server.close(resolve));
    store.close();
    server = null;
  }
  async function start() {
    store = openProgressStore(file);
    server = createServer(createProgressHandler({store, authenticate: token => identities.get(token)}));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    endpoint = 'http://127.0.0.1:' + server.address().port + progressPath;
  }

  t.after(async () => {
    await stop();
    await rm(directory, {recursive:true, force:true});
  });
  await start();

  async function call(token, body, extraHeaders = {}) {
    const headers = {'Content-Type':'application/json', ...extraHeaders};
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(endpoint, {method:'POST', headers, body:JSON.stringify(body)});
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return {status: response.status, body: await response.json()};
  }

  return {call, restart: async () => { await stop(); await start(); }};
}

test('one UID shares its cloud progress across authenticated browser sessions and restart', async t => {
  const {call, restart} = await fixture(t);
  const empty = {revision:0, savedAt:null, data:null};
  assert.deepEqual(await call('firstBrowser', {action:'read'}), {status:200, body:empty});
  assert.equal((await call(null, {action:'read'})).status, 401);
  assert.equal((await call('firstBrowser', {action:'read'}, {Origin:'https://outside.example'})).status, 403);

  const written = await call('firstBrowser', {action:'write', uid:'bob', revision:0, data:firstSave});
  assert.equal(written.status, 200);
  assert.equal(written.body.revision, 1);
  assert.ok(Number.isSafeInteger(written.body.savedAt));
  assert.deepEqual(written.body.data, firstSave);
  assert.deepEqual(await call('secondBrowser', {action:'read'}), written);
  assert.deepEqual(await call('bobBrowser', {action:'read', uid:'alice'}), {status:200, body:empty});

  await restart();
  assert.deepEqual(await call('secondBrowser', {action:'read'}), written);
});

test('simultaneous writes never replace a newer snapshot', async t => {
  const {call} = await fixture(t);
  await call('firstBrowser', {action:'write', revision:0, data:firstSave});
  const writes = await Promise.all([
    call('firstBrowser', {action:'write', revision:1, data:{...firstSave, bank:1800}}),
    call('secondBrowser', {action:'write', revision:1, data:{...firstSave, gem:31}})
  ]);
  const accepted = writes.find(response => response.status === 200);
  const stale = writes.find(response => response.status === 409);
  assert.equal(accepted.body.revision, 2);
  assert.equal(stale.body.revision, 2);
  assert.equal(stale.body.savedAt, accepted.body.savedAt);
  assert.deepEqual(stale.body.data, accepted.body.data);
  assert.deepEqual(await call('secondBrowser', {action:'read'}), accepted);
});

test('cloud snapshots accept real progress fields and discard authentication or device metadata', async t => {
  const {call} = await fixture(t);
  const submitted = {
    ...firstSave,
    fb: {...firstSave.fb, rt:'refresh credential', uid:'fake-uid', email:'external@example.test'},
    accountRevision:'device-only', lastSeen:2, lastExport:1, seenVer:'old',
    cloudProgress:{revision:1}, directTrade:{revision:7},
    set:{...firstSave.set, snd:1, AccessToken:'should not be stored'}
  };
  const result = await call('firstBrowser', {action:'write', revision:0, data:submitted});
  assert.equal(result.status, 200);
  const expected = {...firstSave, set:{snd:1}};
  assert.deepEqual(result.body.data, expected);
  assert.deepEqual((await call('firstBrowser', {action:'read'})).body.data, expected);

  const polluted = JSON.parse('{"bank":90,"seeds":10,"own":{"verity":1},"done":{"__proto__":{"polluted":true}}}');
  assert.equal((await call('firstBrowser', {action:'write', revision:1, data:polluted})).status, 400);
  assert.equal((await call('firstBrowser', {action:'write', revision:1, data:{...firstSave, own:[]}})).status, 400);
  assert.equal((await call('firstBrowser', {action:'write', revision:1, data:{...firstSave, huge:'a'.repeat(1024 * 1024)}})).status, 413);
  assert.deepEqual((await call('firstBrowser', {action:'read'})).body.data, expected);
});

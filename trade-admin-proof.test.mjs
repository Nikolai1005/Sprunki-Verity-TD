import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {tradeAdminMessage, verifyTradeAdminProof} from './trade-admin-proof.mjs';

const curve = {name:'ECDSA', namedCurve:'P-256'};
const algorithm = {name:'ECDSA', hash:'SHA-256'};
const encoder = new TextEncoder();
const now = 1_798_500_000_000;
const uid = 'adminFirebaseUID';
const queue = {action:'enrollmentQueue'};
const decision = {
  action:'enrollmentDecide', id:'73ee83d5-a7ae-453b-9589-6ac89e4a6d60', version:7,
  decision:'approve', units:['sadity','cruelity']
};

async function fixture() {
  const {privateKey, publicKey} = await crypto.subtle.generateKey(curve, true, ['sign','verify']);
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  async function sign(body, expiresAt = now + 60_000) {
    const message = tradeAdminMessage(uid, body, expiresAt);
    assert.ok(message);
    const signature = await crypto.subtle.sign(algorithm, privateKey, encoder.encode(message));
    return {expiresAt, signature:Buffer.from(signature).toString('base64url')};
  }
  return {jwk, sign};
}

test('signatures authorize only the authenticated UID and exact administrative decision', async () => {
  const {jwk, sign} = await fixture();
  const proof = await sign(decision);
  assert.equal(await verifyTradeAdminProof(proof, uid, decision, now, jwk), true);
  const unordered = {...decision, units:[...decision.units].reverse()};
  assert.equal(await verifyTradeAdminProof(proof, uid, unordered, now, jwk), true);
  for (const change of [
    {id:'some-other-request'}, {version:8}, {decision:'decline'}, {units:['sadity']},
    {units:['sadity','demonity']}, {action:'enrollmentQueue'}
  ]) assert.equal(await verifyTradeAdminProof(proof, uid, {...decision, ...change}, now, jwk), false);
  assert.equal(await verifyTradeAdminProof(proof, 'otherUid', decision, now, jwk), false);
  assert.equal(await verifyTradeAdminProof(proof, uid, decision, now), false);
  assert.equal(await verifyTradeAdminProof(await sign(queue), uid, queue, now, jwk), true);
});

test('proofs fail closed on expiry, unreasonable deadlines and malformed input', async () => {
  const {jwk, sign} = await fixture();
  const ready = await sign(queue);
  assert.equal(await verifyTradeAdminProof(ready, uid, queue, ready.expiresAt - 1, jwk), true);
  assert.equal(await verifyTradeAdminProof(ready, uid, queue, ready.expiresAt, jwk), false);
  assert.equal(await verifyTradeAdminProof(await sign(queue, now + 90_001), uid, queue, now, jwk), false);
  for (const value of [null, {}, {...ready, expiresAt:String(ready.expiresAt)},
    {...ready, expiresAt:ready.expiresAt + 1}, {...ready, signature:'x'.repeat(86)},
    {...ready, signature:ready.signature + '='}, {...ready, signature:[]}]) {
    assert.equal(await verifyTradeAdminProof(value, uid, queue, now, jwk), false);
  }
  for (const body of [null, {action:'enrollmentMine'}, {...decision, id:'constructor'},
    {...decision, units:[]}, {...decision, units:['sadity','sadity']}, {...decision, units:['__proto__']}]) {
    assert.equal(tradeAdminMessage(uid, body, ready.expiresAt), null);
    assert.equal(await verifyTradeAdminProof(ready, uid, body, now, jwk), false);
  }
});

test('canonical wire format uses the public in-game admin key and only the relevant fields', async () => {
  const game = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const server = await readFile(new URL('./trade-admin-proof.mjs', import.meta.url), 'utf8');
  const j = JSON.parse(game.match(/^var APUB=(\{[^\n]+?\});/m)[1]);
  assert.match(server, new RegExp(`x:'${j.x}'`));
  assert.match(server, new RegExp(`y:'${j.y}'`));
  const expiresAt = now + 60_000;
  assert.equal(tradeAdminMessage(uid, queue, expiresAt),
    JSON.stringify(['svtd:trade-enrollment:1',uid,'enrollmentQueue',expiresAt]));
  assert.equal(tradeAdminMessage(uid, {...decision, decision:'decline'}, expiresAt),
    JSON.stringify(['svtd:trade-enrollment:1',uid,'enrollmentDecide',decision.id,7,'decline',[],expiresAt]));
  assert.equal(tradeAdminMessage(uid, decision, expiresAt),
    JSON.stringify(['svtd:trade-enrollment:1',uid,'enrollmentDecide',decision.id,7,'approve',['cruelity','sadity'],expiresAt]));
});

test('the game client supplies valid proofs on its admin requests only', async () => {
  const source = await readFile(new URL('./direct-trade-client.js', import.meta.url), 'utf8');
  const {privateKey, publicKey} = await crypto.subtle.generateKey(curve, true, ['sign','verify']);
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  const location = new URL('https://game.example/');
  const endpoint = 'https://server.example/api/direct-trade';
  const requests = [];
  const ON = {uid:null};
  const window = {SVTD_DIRECT_TRADE:{endpoint}};
  runInNewContext(source, {
    window, URL, location, AbortController, setTimeout, clearTimeout, crypto, ON,
    M:{fb:{nick:'Admin'}}, ADM:privateKey, onOk:() => true,
    onAuth:async () => { ON.uid = uid; return 'test-identity'; },
    u8:input => encoder.encode(input), b64u:bytes => Buffer.from(bytes).toString('base64url'),
    fetch:async (url, options) => {
      assert.equal(String(url), endpoint);
      assert.equal(options.headers.Authorization, 'Bearer test-identity');
      requests.push(JSON.parse(options.body));
      return Response.json({});
    }
  });
  await window.DirectTrade.request('enrollmentMine');
  await window.DirectTrade.request(queue.action);
  await window.DirectTrade.request(decision.action, decision);
  assert.equal(requests[0].adminProof, undefined);
  for (const body of requests.slice(1)) {
    assert.equal(await verifyTradeAdminProof(body.adminProof, uid, body, Date.now(), jwk), true);
  }
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {createTradeHandler, openD1Trade, tradePath} from './direct-trade-worker.mjs';

const origin = 'https://nikolai1005.github.io';
const endpoint = `https://private-game.example${tradePath}`;
const sql = readFileSync(new URL('./drizzle/0002_direct_trade_state.sql', import.meta.url), 'utf8');

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(sql);
  t.after(() => sqlite.close());
  let conflicts = 0;
  const db = {
    withSession(kind) { assert.equal(kind, 'first-primary'); return db; },
    prepare(text) {
      const statement = sqlite.prepare(text);
      function wrap(args) {
        return {
          bind(...bound) { return wrap(bound); },
          async first() { return statement.get(...args) ?? null; },
          async run() {
            const {changes} = statement.run(...args);
            if (!changes) conflicts++;
            return {success:true, meta:{changes}};
          }
        };
      }
      return wrap([]);
    },
  };
  let now = 5000;
  const auth = { one:'alice', two:'bob', three:'visitor' };
  const handler = createTradeHandler({ authenticate:(token, project) => {
    assert.equal(project, 'sprunki-verity-td');
    return auth[token];
  }, clock:() => now });
  const roster = {
    profiles:{ alice:{name:'Алиса', owned:{verity:1,sadity:1}}, bob:{name:'Боб',owned:{verity:1,falsity:1}} },
    blocked:['old-test-only']
  };
  const env = { DB:db, SVTD_TRADE_ENROLLMENTS:JSON.stringify(roster) };
  async function send(token, body, testedEnv = env, ctx) {
    const request = new Request(endpoint, {method:'POST', headers:{authorization:`Bearer ${token}`,
      origin, 'content-type':'application/json'}, body:JSON.stringify(body)});
    const response = await handler(request, testedEnv, ctx);
    return { status:response.status, data:await response.json(), headers:response.headers };
  }
  return { db, env, send, handler, store:openD1Trade(db), adjust(ms){now += ms;},
    persisted:() => JSON.parse(sqlite.prepare('SELECT state FROM direct_trade_state').get().state), conflicts:() => conflicts };
}

test('enrollment is trusted only; public aggregates and status reveal no private collections', async t => {
  const {db, env, send, handler, store} = fixture(t);
  assert.equal((await send('invalid', {action:'status'})).status,401);
  assert.deepEqual((await send('one', {action:'status'}, {DB:db})).data,{enrolled:false});
  const spoof = await send('three',{action:'enroll', uid:'alice', owned:{secret:1}});
  assert.equal(spoof.status,403);
  assert.match(spoof.data.error,/подтверждённая организатором/);
  assert.deepEqual((await send('three',{action:'count',unit:'sadity'})).data,{unit:'sadity',count:0});
  assert.deepEqual((await send('three',{action:'status'})).data,{enrolled:false});
  assert.deepEqual((await send('one',{action:'status'})).data,{enrolled:true});
  assert.deepEqual((await send('three',{action:'count',unit:'sadity'})).data,{unit:'sadity',count:1});
  assert.equal((await send('three',{action:'state',uid:'alice'})).status,403);
  const state = await send('one',{action:'state'});
  assert.equal(state.headers.get('access-control-allow-origin'),origin);
  assert.equal(state.headers.get('cache-control'),'no-store');
  assert.deepEqual(state.data.registered,['sadity','verity']);
  const id = (await send('one',{action:'invite',target:'bob'})).data.id;
  const bob = (await send('two',{action:'state'}, {DB:db})).data;
  assert.deepEqual(bob.registered,['falsity','verity']);
  assert.ok(bob.trades.some(trade => trade.id===id));
  assert.equal((await store.enroll({uid:'alice',name:'Откат',owned:{old:1}})).result,false);
  assert.equal((await send('one',{action:'state'})).data.inventory.old,undefined);
  const preflight = await handler(new Request(endpoint,{method:'OPTIONS',headers:{origin}}),env);
  assert.equal(preflight.status,204);
  const unauthorizedOrigin = await handler(new Request(endpoint,{method:'OPTIONS',headers:{origin:'https://foreign.invalid'}}),env);
  assert.equal(unauthorizedOrigin.status,403);
});

test('finalization is atomic, cannot happen early, and cannot duplicate receipts under concurrent requests', async t => {
  const { send, adjust, conflicts } = fixture(t);
  const [initiated, mirrored] = await Promise.all([
    send('one',{action:'invite',target:'bob'}), send('two',{action:'invite',target:'alice'}),
  ]);
  const {id} = initiated.data;
  assert.equal(mirrored.data.id,id);
  const trade = initiated.data.trades[0];
  const first = trade.from === 'alice' ? 'one' : 'two';
  const second = first === 'one' ? 'two' : 'one';
  const given = first === 'one' ? 'sadity' : 'falsity';
  const wanted = first === 'one' ? 'falsity' : 'sadity';
  assert.equal((await send(first,{action:'accept',id})).status,403);
  assert.equal((await send(second,{action:'accept',id})).status,200);
  assert.equal((await send(first,{action:'offer',id,version:0,units:['verity']})).status,409);
  assert.equal((await send(first,{action:'offer',id,version:0,units:['unowned']})).status,409);
  assert.equal((await send(first,{action:'offer',id,version:0,units:[given]})).status,200);
  assert.equal((await send(second,{action:'offer',id,version:0,units:[wanted]})).status,409);
  assert.equal((await send(second,{action:'offer',id,version:1,units:[wanted]})).status,200);
  const confirmations = await Promise.all([send(first,{action:'ready',id,version:2}), send(second,{action:'ready',id,version:2})]);
  assert.deepEqual(confirmations.map(response => response.status), [200,200]);
  adjust(2999);
  const early = await send(first,{action:'complete',id});
  assert.equal(early.data.trades[0].status,'countdown');
  assert.deepEqual(early.data.changes,[]);
  adjust(1);
  const responses = await Promise.all([
    send(first,{action:'complete',id}),send(second,{action:'complete',id}),send(first,{action:'complete',id})
  ]);
  assert.ok(conflicts()>0,'parallel requests must have exercised D1 compare-and-swap retry');
  assert.ok(responses.every(response => response.status===200 && response.data.trades[0].status==='completed'));
  assert.deepEqual(responses[0].data.changes,[{revision:1,removed:[given],added:[wanted]}]);
  assert.deepEqual(responses[1].data.changes,[{revision:1,removed:[wanted],added:[given]}]);
  assert.deepEqual(responses[2].data.changes,responses[0].data.changes);
  assert.equal(responses[0].data.inventory[wanted],1);
  assert.equal(responses[0].data.inventory[given],undefined);
  assert.ok(responses[0].data.registered.includes(given));
  assert.ok(!responses[0].data.registered.includes(wanted));
  const counts = await Promise.all([send('three',{action:'count',unit:given}),send('three',{action:'count',unit:wanted})]);
  assert.deepEqual(counts.map(response => response.data.count),[1,1]);
});

test('scheduled completion persists both collections even if both browsers close', async t => {
  const {send, adjust, persisted} = fixture(t);
  const {id} = (await send('one', {action:'invite',target:'bob'})).data;
  assert.equal((await send('two',{action:'accept',id})).status,200);
  assert.equal((await send('one',{action:'offer',id,version:0,units:['sadity']})).status,200);
  assert.equal((await send('two',{action:'offer',id,version:1,units:['falsity']})).status,200);
  assert.equal((await send('one',{action:'ready',id,version:2})).status,200);
  const tasks = [];
  const second = await send('two',{action:'ready',id,version:2},undefined,{waitUntil:promise => tasks.push(promise)});
  assert.equal(second.status,200);
  assert.equal(persisted().trades[id].status,'countdown');
  assert.equal(tasks.length,1);
  adjust(3000);
  await Promise.all(tasks);
  const final = persisted();
  assert.equal(final.trades[id].status,'completed');
  assert.equal(final.profiles.alice.owned.falsity,1);
  assert.equal(final.profiles.bob.owned.sadity,1);
});

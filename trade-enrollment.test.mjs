import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {applyTrade, TradeError} from './direct-trade-model.mjs';
import {createTradeHandler, tradePath} from './direct-trade-worker.mjs';
import {applyEnrollment, isEnrollmentAction} from './trade-enrollment.mjs';

const ALLOWED = ['verity', 'lovity', 'sadity', 'falsity', 'moggity'];
const status = expected => error => error instanceof TradeError && error.status === expected;

function fixture() {
  const tradingProfile = {name:'Алиса', owned:{moggity:1}, registered:['moggity'], revision:2, changes:[]};
  const state = {profiles:{alice:tradingProfile}, trades:{}, blocked:['moggity']};
  let time = 0;
  return {
    state, tradingProfile,
    call(uid, action, data = {}, isAdmin = false, allowed = ALLOWED) {
      return applyEnrollment(state, uid, {action,...data}, ++time, isAdmin, allowed);
    }
  };
}

test('players submit their own selected units and only trusted admins see the queue', () => {
  const {state, call} = fixture();
  assert.equal(isEnrollmentAction('enrollmentMine'),true);
  assert.equal(isEnrollmentAction('invite'),false);
  assert.throws(() => call('constructor','enrollmentMine'),status(401));
  assert.deepEqual(call('bob','enrollmentMine'),{
    enrolled:false, request:null, limits:{maxUnits:64, blocked:['verity','lovity','moggity'],allowed:['falsity','sadity']}
  });
  for (const units of [[],['sadity','sadity'],['constructor']]) {
    assert.throws(() => call('bob','enrollmentSubmit',{name:'Боб',units}),status(400));
  }
  for (const units of [['verity'],['lovity'],['moggity'],['unknown']]) {
    assert.throws(() => call('bob','enrollmentSubmit',{name:'Боб',units}),status(409));
  }
  assert.throws(() => call('bob','enrollmentSubmit',{name:'<script>',units:['sadity']}),status(400));
  const submitted = call('bob','enrollmentSubmit',{uid:'alice', name:'Боб',units:['sadity','falsity']});
  assert.equal(submitted.request.uid,undefined);
  assert.equal(submitted.request.status,'pending');
  assert.deepEqual(submitted.request.units,['falsity','sadity']);
  assert.equal(submitted.request.id,call('bob','enrollmentSubmit',{name:'Боб',units:['falsity','sadity']}).request.id);
  assert.equal(submitted.request.version,call('bob','enrollmentMine').request.version);
  assert.equal(call('eve','enrollmentMine',{uid:'bob'}).request,null);
  assert.equal(state.profiles.bob,undefined);
  assert.equal(applyTrade(state,'eve','count',{unit:'sadity'}).count,0);
  assert.throws(() => call('bob','enrollmentQueue',{isAdmin:true}),status(403));
  assert.throws(() => call('eve','enrollmentDecide',{id:submitted.request.id,version:1,decision:'approve',units:['sadity'],isAdmin:true}),status(403));
  const queue = call('admin','enrollmentQueue',{},true);
  assert.deepEqual(queue.requests,[{ ...submitted.request, uid:'bob' }]);
});

test('trusted approval is a versioned subset and cannot overwrite a trading profile', () => {
  const {state, tradingProfile, call} = fixture();
  const {request} = call('bob','enrollmentSubmit',{name:'Боб',units:['sadity']});
  const decision = {id:request.id,decision:'approve',units:['sadity']};
  assert.throws(() => call('bob','enrollmentDecide',{...decision,version:1},true),status(403));
  assert.throws(() => call('admin','enrollmentDecide',{...decision,version:1,units:['falsity']},true),status(400));
  assert.throws(() => call('admin','enrollmentDecide',{...decision,version:1},true,null),status(503));
  const updated = call('bob','enrollmentSubmit',{name:'Боб',units:['sadity','falsity']});
  assert.equal(updated.request.id,request.id);
  assert.equal(updated.request.version,2);
  assert.throws(() => call('admin','enrollmentDecide',{...decision,version:1},true),status(409));
  assert.throws(() => call('admin','enrollmentDecide',{...decision,version:2},true,['falsity']),status(409));
  const approved = call('admin','enrollmentDecide',{...decision,version:2},true);
  assert.equal(approved.request.status,'approved');
  assert.deepEqual(approved.request.approvedUnits,['sadity']);
  assert.equal(approved.request.reviewedBy,undefined);
  assert.deepEqual(state.profiles.bob,{name:'Боб',owned:{sadity:1},registered:['sadity'],revision:0,changes:[]});
  assert.strictEqual(state.profiles.alice,tradingProfile);
  assert.equal(applyTrade(state,'eve','count',{unit:'sadity'}).count,1);
  assert.equal(applyTrade(state,'eve','count',{unit:'falsity'}).count,0);
  assert.equal(call('bob','enrollmentMine').enrolled,true);
  assert.deepEqual(call('admin','enrollmentQueue',{},true),{requests:[]});
  assert.throws(() => call('admin','enrollmentDecide',{...decision,version:2},true),status(409));
  assert.throws(() => call('bob','enrollmentSubmit',{name:'Боб',units:['falsity']}),status(409));
  assert.throws(() => call('alice','enrollmentSubmit',{name:'Алиса',units:['sadity']}),status(409));
});

test('declining does not create holdings and a later submission cannot reuse the old approval', () => {
  const {state, call} = fixture();
  const first = call('bob','enrollmentSubmit',{name:'Боб',units:['sadity']}).request;
  const decline = call('admin','enrollmentDecide',{id:first.id,version:1,decision:'decline'},true);
  assert.equal(decline.request.status,'declined');
  assert.equal(state.profiles.bob,undefined);
  assert.deepEqual(call('admin','enrollmentQueue',{},true),{requests:[]});

  const second = call('bob','enrollmentSubmit',{name:'Боб',units:['falsity']}).request;
  assert.notEqual(first.id,second.id);
  assert.throws(() => call('admin','enrollmentDecide',{id:first.id,version:1,decision:'approve',units:['sadity']},true),status(404));
  state.profiles.bob = {name:'Боб',owned:{sadity:1},registered:['sadity'],revision:2,changes:[]};
  assert.deepEqual(call('admin','enrollmentQueue',{},true),{requests:[]});
  assert.throws(() => call('admin','enrollmentDecide',{id:second.id,version:1,decision:'approve',units:['falsity']},true),status(409));
  assert.deepEqual(state.profiles.bob.owned,{sadity:1});
});

test('parallel approvals pass through the Worker compare-and-swap exactly once', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL('./drizzle/0002_direct_trade_state.sql', import.meta.url), 'utf8'));
  function bind(statement, args = []) {
    return {
      bind(...values) { return bind(statement, values); },
      async first() { return statement.get(...args) || null; },
      async run() { return {success:true, meta:{changes:statement.run(...args).changes}}; }
    };
  }
  const DB = {prepare(sql) { return bind(sqlite.prepare(sql)); }};
  const handler = createTradeHandler({authenticate:token => token});
  const env = {DB, SVTD_TRADE_ADMINS:'owner,reviewer', SVTD_TRADE_ELIGIBLE_UNITS:'sadity,falsity'};
  async function send(token, action, data = {}) {
    const request = new Request(`https://test.example${tradePath}`, {
      method:'POST', headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
      body:JSON.stringify({action,...data})
    });
    const response = await handler(request, env);
    return {status:response.status, data:await response.json()};
  }
  const applicant = 'player-one';
  const submitted = await send(applicant,'enrollmentSubmit',{name:'Игрок',units:['sadity','falsity']});
  assert.equal(submitted.status,200);
  const {id,version} = submitted.data.request;
  const decision = {id,version,decision:'approve',units:['sadity']};
  const spoof = await send('visitor','enrollmentDecide',{...decision,isAdmin:true});
  assert.equal(spoof.status,403);
  const decisions = await Promise.all(['owner','reviewer'].map(uid => send(uid,'enrollmentDecide',decision)));
  assert.deepEqual(decisions.map(item => item.status).sort(),[200,409]);
  assert.deepEqual((await send(applicant,'state')).data.inventory,{sadity:1});
  assert.equal((await send('visitor','count',{unit:'sadity'})).data.count,1);
  assert.equal((await send('visitor','count',{unit:'falsity'})).data.count,0);
  assert.equal((await send('visitor','enrollmentMine',{uid:applicant})).data.request,null);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const html = fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const between = (start,end) => html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const source = between('function rewardHistoryChanged(', 'function save(') +
  between('async function coJoin(', 'function coGuestUpd(');

function profile() {
  const app = {
    ON:{uid:'player'}, CO:{}, M:{fb:{nick:'name'},done:{},bank:30,gem:4,own:{verity:1}},
    room:{o:true,k:'medium',m:'snow',t:3000}, clock:4000, state:{gc:540,w:6},
    startNow(key) {app.G={key,map:app.room.m,d:{co:350},shots:[]}},
    db:async(route,method) => {
      if(route.endsWith('/j'))return {ok:true,j:method?.m==='PUT'?{u:app.ON.uid,t:++app.clock}:null};
      return {ok:true,j:{...app.room,sn:{s:JSON.stringify(app.state)}}};
    },
    save() {if(app.fail)return false;app.saved=JSON.stringify(app.M);return true},
    simonityQuestWin(){app.M.done.simonityQuest=1},
    onAuth(){},onOk:()=>true,coOkMode:()=>true,coChip(){},petBar(){},hkBar(){},coBar(){},
    document:{body:{classList:{add(){},remove(){}}}},$:()=>({}),say(){},
    setInterval(){},clearInterval(){},setTimeout(){},frMsg(message){throw Error(message)}
  };
  vm.runInNewContext(source,app);
  app.join = async (host='host') => app.coJoin(host,'host');
  app.finish = (ov=2,props={}) => app.finishGuestRound({ov,gc:app.state.gc,
    guest:{uid:app.ON.uid,joinedAt:app.G.joinedAt},...props});
  app.balance = () => [app.M.bank,app.M.gem];
  return app;
}

test('rejoining a room does not repay a disconnect and a win pays only the balance',async()=>{
  for(const stamp of [3000,undefined]){
    const p=profile();
    p.room.t=stamp;
    await p.join();
    p.coHostGone();
    assert.deepEqual(p.balance(),[300,4]);
    p.M=JSON.parse(p.saved);
    const joined=p.G.joinedAt;
    await p.join();
    assert.notEqual(p.G.joinedAt,joined);
    p.state.gc=800;
    p.coHostGone();
    assert.deepEqual(p.balance(),[300,4]);
    await p.join();
    p.finish();
    p.finish();
    p.coHostGone();
    assert.deepEqual(p.balance(),[730,6]);
    assert.deepEqual(p.M.own,{verity:1});
    assert.equal(p.M.claimed,undefined);
    assert.equal(p.M.done.simonityQuest,1);
    p.M=JSON.parse(p.saved);
    await p.join();
    p.finish();
    assert.deepEqual(p.balance(),[730,6]);
    p.room.t=3001;
    await p.join();
    p.finish();
    assert.deepEqual(p.balance(),[1430,8]);
  }
});

test('a failed save rolls back both compensation and the final award for a retry',async()=>{
  const p=profile();
  await p.join();
  p.fail=true;
  p.coHostGone();
  assert.deepEqual(p.balance(),[30,4]);
  assert.equal(p.M.coGuestRewards,undefined);
  p.fail=false;
  p.coHostGone();
  const paid=JSON.parse(p.saved);
  await p.join();
  p.fail=true;
  p.finish();
  assert.deepEqual(JSON.parse(JSON.stringify(p.M)),paid);
  p.fail=false;
  p.coHostGone();
  assert.deepEqual(p.balance(),[600,6]);
  assert.ok(p.rewardHistoryChanged(JSON.parse(p.saved),paid));
  assert.ok(!p.rewardHistoryChanged(JSON.parse(p.saved),p.M));
});

test('no reward from tests, other seats, old joins, or an unconfirmed room',async()=>{
  const p=profile();
  p.state.adminTest=true;
  await p.join();p.coHostGone();
  delete p.state.adminTest;
  await p.join();p.finish(2,{adminTest:true});
  await p.join();p.finish(2,{guest:{uid:'other',joinedAt:p.G.joinedAt}});
  await p.join();p.finish(2,{guest:{uid:p.ON.uid,joinedAt:p.G.joinedAt-1}});
  await p.join();p.ON.uid='another';p.coHostGone();
  p.state={};
  await p.join();p.coHostGone();
  assert.deepEqual(p.balance(),[30,4]);
  assert.equal(p.M.done.simonityQuest,undefined);
  assert.equal(p.saved,undefined);
});

test('a defeat never subtracts paid coins, and history is bounded per profile',async()=>{
  const p=profile();
  await p.join();p.coHostGone();
  p.state.gc=100;
  await p.join();p.finish(1);
  assert.deepEqual(p.balance(),[300,4]);
  await p.join('different-host');p.finish(1);
  assert.deepEqual(p.balance(),[350,4]);
  for(let i=0;i<70;i++){
    p.room.t++;
    await p.join();
    p.finish(1);
  }
  assert.equal(p.M.coGuestRewards.length,64);
  assert.deepEqual(p.balance(),[3850,4]);
});

test('a second tab cannot overwrite the award or stay in the round retrying a duplicate',async()=>{
  const first=profile(), second=profile();
  await first.join();
  await second.join();
  first.finish();
  second.fail=true;
  second.gameSaveKey='test';
  second.localStorage={getItem:()=>first.saved};
  second.finish();
  assert.equal(second.G.over,2);
  assert.deepEqual(first.balance(),[600,6]);
  assert.deepEqual(second.balance(),[30,4]);
  assert.equal(second.M.done.simonityQuest,undefined);
  assert.equal(second.saved,undefined);
});

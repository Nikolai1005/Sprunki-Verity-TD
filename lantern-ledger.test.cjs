const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function boot(profile = {own:{verity:1}, cos:{own:{}}, bank:710, gem:12}) {
  const window = new EventTarget();
  const clock = {now:0, canSave:true, saves:0};
  const globals = {
    window, M:profile, document:new EventTarget(), navigator:{}, CustomEvent, URLSearchParams, location:{search:''},
    TY:{gingerbreadity:{}, santafarmity:{}}, Date:class extends Date {static now(){return clock.now;}},
    save:() => {clock.saves++; return clock.canSave;}
  };
  const ctx = vm.createContext(globals);
  for (const script of ['winter-progress.js','lantern-ledger.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,script),'utf8'), ctx);
  }
  return {clock, window, profile, ledger:window.LanternLedger};
}

function finalWave(overrides = {}) {
  return {
    result:'win', stage:2, wave:5, totalWave:10, remaining:0, bossHp:0,
    bossMax:2500, coreHp:15, players:[{id:'one'},{id:'two'}], ...overrides
  };
}

test('the raid opens at 20:30 Moscow on 5 December and closes with its ten-minute shop', async () => {
  const {clock, ledger, profile} = boot();
  const s = ledger.session();
  const {startsAt,shopAt,endsAt} = s.window();
  assert.equal(startsAt, Date.parse('2026-12-05T17:30:00Z'));
  assert.equal(shopAt, Date.parse('2026-12-05T17:50:00Z'));
  assert.equal(endsAt, Date.parse('2026-12-05T18:00:00Z'));
  assert.equal(ledger.windowAt(startsAt - 1).phase, 'before');
  assert.equal(ledger.windowAt(shopAt - 1).phase, 'mission');
  assert.equal(ledger.windowAt(endsAt - 1).phase, 'shop');
  assert.equal(ledger.windowAt(Date.parse('2026-12-13T23:30:00+03:00')).phase, 'closed');
  assert.equal(endsAt-shopAt, 600_000);
  clock.now=startsAt-1;
  assert.equal((await s.win(0)).ok,false);
  assert.equal(profile.winter,undefined);
  clock.now=startsAt;
  assert.equal(s.window().phase,'mission');
  assert.equal((await s.deliver(0)).ok,false);
  assert.equal((await s.win(3)).ok,false);
  for (let house=0;house<3;house++) {
    assert.equal((await s.win(house)).ok,true);
    assert.equal((await s.win(house)).ok,false);
    const claims=await Promise.all([s.deliver(house),s.deliver(house)]);
    assert.equal(claims.filter(r=>r.ok).length,1);
  }
  assert.equal(s.state().earned,96);
  assert.equal(s.state().lights,3);
  assert.equal((await s.useLight(() => false)).ok,false);
  assert.equal(s.state().lights,3);
  assert.equal((await s.useLight()).ok,true);
  assert.equal(s.state().lights,2);
  assert.equal((await s.buy('gingerbreadity')).ok,false);
  assert.equal((await s.win(3)).ok,false);
  assert.equal((await s.winAssault(finalWave(),'one')).ok,true);
  assert.equal(s.state().assaultWon,true);
  clock.now=shopAt;
  assert.equal(s.window().phase,'shop');
  const orders=await Promise.all([s.buy('gingerbreadity'),s.buy('gingerbreadity')]);
  assert.equal(orders.filter(r=>r.ok).length,1);
  assert.equal(s.state().balance,76);
  clock.canSave=false;
  assert.equal((await s.buy('santafarmity')).ok,false);
  assert.equal(s.state().balance,76);
  assert.equal(profile.own.santafarmity,undefined);
  clock.canSave=true;
  assert.equal((await s.buy('santafarmity')).ok,true);
  assert.deepEqual({...profile.own},{verity:1,gingerbreadity:1,santafarmity:1});
  assert.equal(s.state().earned,132);
  assert.equal(s.state().balance,0);
  clock.now=endsAt;
  assert.equal(s.window().phase,'closed');
  assert.equal((await s.useLight()).ok,false);
  assert.equal((await s.buy('gingerbreadity')).ok,false);
  assert.deepEqual([profile.bank,profile.gem],[710,12]);
});

test('practice routes, retries and reward rain keep the event economy bounded', async () => {
  const {clock,ledger,profile,window}=boot();
  const live=ledger.session();
  clock.now=live.window().startsAt;
  let drop=null;
  window.LanternOnline={rainCurrent:()=>drop};
  assert.equal((await live.rain('rain-0')).ok,false);
  for (let i=0;i<4;i++){
    drop={id:'rain-'+i,expiresAt:clock.now+60000};
    const results=await Promise.all([live.rain(drop.id),live.rain(drop.id)]);
    assert.equal(results.filter(r=>r.ok).length,i<3?1:0);
  }
  assert.equal(live.state().earned,12);
  const old=JSON.stringify(profile);
  const practice=ledger.session(true);
  for(let i=0;i<3;i++){await practice.win(i);await practice.deliver(i);}
  assert.equal((await practice.winAssault(finalWave(),'one')).ok,true);
  assert.equal(practice.state().assaultWon,true);
  assert.equal(practice.nextShop(),true);
  assert.equal((await practice.buy('gingerbreadity')).ok,true);
  assert.equal(practice.state().balance,76);
  assert.equal(JSON.stringify(profile),old);
  assert.equal(live.nextShop(),false);
  clock.now=live.window().shopAt;
  assert.equal((await live.buy('santafarmity')).ok,false);
});

test('opening a shop rehearsal starts a fresh ten-minute shop with only practice rewards', async () => {
  const {clock, ledger, profile} = boot();
  const before = JSON.stringify(profile);
  const live = ledger.session(false, true);
  assert.equal(live.window().phase, 'before');
  const preview = ledger.session(true, true);
  assert.equal(preview.window().phase, 'shop');
  assert.equal(preview.window().endsAt - preview.window().now, 600_000);
  assert.equal(preview.state().balance, 132);
  assert.equal((await preview.buy('gingerbreadity')).ok, true);
  assert.equal((await preview.buy('gingerbreadity')).ok, false);
  assert.equal((await preview.buy('santafarmity')).ok, true);
  assert.equal(preview.state().balance, 0);
  clock.now += 600_000;
  assert.equal(preview.window().phase, 'closed');
  const reopened = ledger.session(true, true);
  assert.equal(reopened.window().phase, 'shop');
  assert.equal(reopened.state().balance, 132);
  assert.equal(reopened.state().owned.length, 0);
  const raid = ledger.session(true);
  assert.equal(raid.window().phase, 'mission');
  assert.equal(raid.state().balance, 0);
  assert.equal(JSON.stringify(profile), before);
  clock.now = live.window().shopAt;
  assert.equal(live.state().balance, 0);
  assert.equal((await live.buy('santafarmity')).ok, false);
});

test('old saves keep collections and a delivered gift survives reload and other winter transactions',async()=>{
  const {clock,ledger,window,profile}=boot({own:{verity:1,lovity:1},bank:887,gem:13,cos:{own:{}},winter:{personal:{spark:true},artifacts:{crown:true}}});
  const run=ledger.session();
  clock.now=run.window().startsAt;
  await run.win(0);
  await run.deliver(0);
  assert.equal((await window.WinterProgress.markIntro('winter')).ok,true);
  const loaded=boot(JSON.parse(JSON.stringify(profile)));
  loaded.clock.now=clock.now;
  const again=loaded.ledger.session();
  assert.equal(again.state().cleared,1);
  assert.equal(again.state().balance,24);
  assert.equal((await again.deliver(0)).ok,false);
  assert.equal((await again.win(2)).ok,false);
  assert.equal(loaded.profile.winter.artifacts.crown,true);
  assert.equal(loaded.profile.winter.personal.spark,true);
  assert.equal(loaded.profile.winter.intro.winter,true);
});

test('only a participant in a completed assault after all three deliveries gets the boss title', async () => {
  const {clock,ledger,profile} = boot();
  const session = ledger.session();
  clock.now = session.window().startsAt;
  assert.equal((await session.winAssault(finalWave(),'one')).ok,false);
  assert.equal(profile.winter,undefined);
  profile.winter = {lantern:{delivered:3}};
  for (const invalid of [{result:'lose'}, {wave:4}, {stage:1}, {totalWave:9}, {remaining:1},
    {bossHp:1}, {bossMax:0}, {coreHp:0}, {players:[]}, {players:[{id:'three'}]}]) {
    assert.equal((await session.winAssault(finalWave(invalid),'one')).ok,false);
  }
  assert.equal((await session.winAssault(finalWave(),'')).ok,false);
  assert.equal(session.state().earned,96);
  assert.equal(profile.winter.titles,undefined);
  assert.equal(clock.saves,0);
  clock.now = session.window().endsAt;
  assert.equal((await session.winAssault(finalWave(),'two')).ok,false);
});

test('one reward survives a retry, simultaneous callbacks, spending, save reload and title selection', async () => {
  const {clock,ledger,profile,window} = boot();
  const session = ledger.session();
  clock.now = session.window().shopAt;
  profile.winter = {titles:{prior:'Ледяной друг'},lantern:{delivered:3},futureKey:7};
  const winter = window.WinterProgress;
  assert.equal((await winter.equipTitle('santa-boss')).ok,false);
  clock.canSave = false;
  assert.equal((await session.winAssault(finalWave(),'two')).ok,false);
  assert.equal(session.state().earned,96);
  assert.equal(profile.winter.titles['santa-boss'],undefined);
  clock.canSave = true;
  const before = clock.saves;
  const claims = await Promise.all([session.winAssault(finalWave(),'two'),ledger.session().winAssault(finalWave(),'two')]);
  assert.ok(claims.every(result=>result.ok));
  assert.equal(claims.filter(result=>result.alreadyClaimed).length,1);
  assert.equal(clock.saves,before+1);
  assert.equal(session.state().balance,132);
  assert.equal((await session.buy('santafarmity')).ok,true);
  assert.equal((await winter.equipTitle('santa-boss')).ok,true);
  assert.equal(profile.cos.title,'santa-boss');
  assert.equal(profile.winter.titles['santa-boss'],'Санта-Босс');
  assert.equal(profile.winter.titles.prior,'Ледяной друг');
  assert.equal(profile.winter.futureKey,7);
  const loaded = boot(JSON.parse(JSON.stringify(profile)));
  loaded.clock.now = clock.now;
  const next = loaded.ledger.session();
  assert.equal(next.state().assaultWon,true);
  assert.equal((await next.winAssault(finalWave(),'two')).alreadyClaimed,true);
  assert.equal(loaded.clock.saves,0);
  assert.equal(next.state().earned,132);
  assert.equal(next.state().balance,56);
  assert.equal(loaded.profile.cos.title,'santa-boss');
  loaded.clock.canSave = false;
  assert.equal((await loaded.window.WinterProgress.equipTitle('prior')).ok,false);
  assert.equal(loaded.profile.cos.title,'santa-boss');
  loaded.clock.canSave = true;
  assert.equal((await loaded.window.WinterProgress.equipTitle('')).ok,true);
  assert.equal(loaded.profile.cos.title,undefined);
  assert.equal(winter.conflicts(loaded.profile,profile),true);
});

test('a legacy base victory keeps its payout but the new final battle unlocks the title', async () => {
  const {clock,ledger,profile} = boot();
  profile.winter = {lantern:{delivered:3,baseWon:true,bought:{gingerbreadity:true}}};
  profile.own.gingerbreadity = 1;
  const session = ledger.session();
  clock.now = session.window().shopAt;
  assert.equal(session.state().assaultWon,false);
  assert.equal(session.state().balance,76);
  const claim = await session.winAssault(finalWave(),'one');
  assert.equal(claim.ok,true);
  assert.doesNotMatch(claim.message,/36/);
  assert.equal(session.state().assaultWon,true);
  assert.equal(session.state().balance,76);
  assert.equal(profile.winter.titles['santa-boss'],'Санта-Босс');
  assert.equal(profile.own.gingerbreadity,1);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function boot(profile = {own:{verity:1}, cos:{own:{}}, bank:710, gem:12}) {
  const window = new EventTarget();
  const clock = {now:0, canSave:true};
  const globals = {
    window, M:profile, document:new EventTarget(), navigator:{}, CustomEvent, URLSearchParams, location:{search:''},
    TY:{gingerbreadity:{}, santafarmity:{}}, Date:class extends Date {static now(){return clock.now;}},
    save:() => clock.canSave
  };
  const ctx = vm.createContext(globals);
  for (const script of ['winter-progress.js','lantern-ledger.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,script),'utf8'), ctx);
  }
  return {clock, window, profile, ledger:window.LanternLedger};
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
  assert.equal((await s.win(3)).ok,true);
  assert.equal((await s.win(3)).ok,false);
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
  await practice.win(3);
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

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function farmShop() {
  const app = {matchMedia:() => ({matches:false}), SpecialVerityEffects:{emit() {}}};
  app.window = app;
  vm.createContext(app);
  for (const script of ['lantern-units.js','adminity-units.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,script),'utf8'),app,{filename:script});
  }
  return app.AdminityShop;
}

test('SantaFarmity pays the displayed tier once on every completed wave, including each fourth wave',() => {
  const shop = farmShop();
  const farm = {k:'santafarmity',x:20,y:60};
  const battle = {units:[farm],coins:0,wave:0};
  for (const [tier,amount] of [50,70,100].entries()) {
    // Older towers have no upgradeLevel until their first purchase.
    if (tier) farm.upgradeLevel = tier+1;
    const offer = shop.special(farm);
    assert.ok(offer.text.includes(String(amount)));
    assert.equal(offer.cost,[155,225,0][tier]);
    for (let wave = 0; wave < 4; wave++) {
      const before = battle.coins;
      battle.wave++;
      shop.pay(battle);
      shop.pay(battle);
      assert.equal(battle.coins-before,amount);
    }
  }
});

test('both co-op modes pay only the SantaFarmity owner on the host simulation',() => {
  const shop = farmShop();
  for (const mode of [{coop:{g:'guest'}},{iceExpedition:{pairId:'pair'}}]) {
    for (const guestOwned of [false,true]) {
      const tower = {k:'santafarmity',og:guestOwned,x:20,y:60,upgradeLevel:3};
      const battle = {...mode,wave:4,units:[tower],coins:10,gc:20};
      const guestCopy = {...battle,guest:true};
      shop.pay(guestCopy);
      assert.deepEqual([guestCopy.coins,guestCopy.gc],[10,20]);
      shop.pay(battle);
      shop.pay(battle);
      assert.deepEqual([battle.coins,battle.gc],guestOwned ? [10,120] : [110,20]);
      assert.equal(battle.cashHostIncome || 0,guestOwned ? 0 : 100);
    }
  }
});

test('a guest disconnect does not transfer farm income to the host or replay the missed wave',()=>{
  const shop = farmShop();
  for (const k of ['santafarmity','cashity']) {
    const battle={coop:{g:null},coins:50,gc:10,wave:4,units:[{k,og:1,x:20,y:60}]};
    shop.pay(battle);
    battle.coop.g='guest';
    shop.pay(battle);
    assert.deepEqual([battle.coins,battle.gc],[50,10]);
    battle.wave++;
    shop.pay(battle);
    assert.deepEqual([battle.coins,battle.gc],[50,k==='cashity'?54:60]);
  }
});

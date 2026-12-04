const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function arena() {
  const battle = {en:[], units:[], run:true, cool:0, ticketBattleTime:0};
  const world = {
    G:battle, C:40, tot:640, segs:[[[0,100],[640,100],640,0]], cv:{width:640,height:400},
    TY:{}, RA:{}, pos:distance => [distance,100], inv:enemy => !!enemy.hidden,
    xD:() => 1, petD:() => 1, xC:() => 1, petC:() => 1, xR:() => 1, petR:() => 1,
    lordN:() => false, hwPh:() => '', SpecialVerityEffects:{emit() {}},
    ClassicVerityEffects:{recoil(enemy,n) {enemy.d = Math.max(0,enemy.d-n);return true;}},
    hit(enemy,n) {
      if (enemy.dead) return;
      world.NerdityRemote.recordHit(battle,battle.cu,enemy,Math.min(enemy.hp,n));
      enemy.hp -= n;
      if (enemy.hp <= 0) enemy.dead = true;
    }
  };
  world.window = world;
  vm.createContext(world);
  for (const name of ['regular-dash-lash','regular-angel','regular-nerdity','regular-verity-units']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,name+'.js'),'utf8'),world,{filename:name+'.js'});
  }
  world.RegularVerityUnits.register();
  return {
    world,battle,
    place(key,x=120) {
      const tower = {k:key,x,y:130};
      battle.units.push(tower);
      return tower;
    },
    enemy(distance,extra = {}) {
      const enemy = {d:distance,hp:1000,...extra};
      battle.en.push(enemy);
      return enemy;
    },
    attack(tower,enemy,phaseTwo=false) {
      battle.cu = tower;
      try {
        world.RegularVerityUnits.attack(tower,enemy,world.TY[tower.k].dmg*(phaseTwo?2.5:1),world.pos(enemy.d),phaseTwo);
      } finally { battle.cu = null; }
    },
    tick(dt) {
      battle.ticketBattleTime += dt;
      world.RegularVerityUnits.step(battle,dt);
    }
  };
}

test('Speedity sweeps distant enemies and overlapping trails apply only the strongest tick',() => {
  const {place,enemy,attack,tick} = arena();
  const a = place('speedity'), b = place('speedity');
  const near = enemy(120), far = enemy(600), hidden = enemy(230,{hidden:true});
  attack(a,near,true);
  attack(b,near,true);
  assert.equal(far.hp,945);
  tick(.5);
  assert.equal(far.hp,939);
  assert.equal(hidden.hp,1000);
});

test('Freakity pulls toward the tower and another tongue cannot renew the same hold',() => {
  const {place,enemy,attack,tick} = arena();
  const a = place('freakity'), b = place('freakity'), target = enemy(160);
  attack(a,target,true);
  assert.equal(target.d,128);
  attack(b,target,true);
  assert.equal(target.d,128);
  tick(.1);
  assert.ok(target.stun > 0);
  assert.ok(Math.abs(target.hp - (1000-65-3.9)) < 1e-8);
  const boss = enemy(160,{boss:1});
  attack(b,boss,true);
  assert.equal(boss.d,160);
});

test('God Verity bombs hit after falling and phase two deploys exactly two speakers',() => {
  const {place,enemy,attack,tick,battle} = arena();
  const tower = place('godverity'), main = enemy(115), secondaries = [121,123,128,132].map(d=>enemy(d));
  attack(tower,main);
  tick(.2);
  assert.equal(main.hp,1000);
  tick(.1);
  assert.equal(main.hp,957);
  assert.deepEqual(secondaries.map(e=>1000-e.hp).map(n=>Number(n.toFixed(2))),[23.65,23.65,23.65,0]);
  battle.p2 = true;
  tick(.05);
  assert.equal(tower.godSpeakers.length,2);
  battle.p2 = false;
  tick(6.1);
  assert.equal(tower.godSpeakers,undefined);
});

test('Nerdity portal charges on attributed allied damage up to its cap and releases only once',() => {
  const {world,battle,place,enemy,attack,tick} = arena();
  const nerd = place('nerdity'), ally = place('freakity'), targets = [110,120,130,140,150,160].map(d=>enemy(d));
  const remote = world.NerdityRemote;
  assert.ok(remote.command(battle,nerd,'portal'));
  tick(15);
  attack(nerd,targets[0],true);
  assert.ok(remote.status(battle,nerd).charging);
  remote.recordHit(battle,nerd,targets[0],1000);
  assert.equal(remote.status(battle,nerd).energy,0);
  remote.recordHit(battle,ally,targets[0],1000);
  assert.equal(remote.status(battle,nerd).energy,255);
  assert.ok(remote.command(battle,nerd,'release'));
  assert.deepEqual(targets.map(e=>e.hp),[1000,949,949,949,949,949]);
  assert.equal(remote.command(battle,nerd,'release'),false);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname,'lantern-battle.js'),'utf8');
const TY = {
  verity:{dmg:12,rate:.5}, lovity:{dmg:5,rate:.8}, cruelity:{dmg:30,rate:1},
  pumpkinity:{dmg:10,rate:.9}, simonity:{dmg:21,rate:.95}
};

// Follow the visible enemies through the public joystick controls, without healing.
function fight(house,team,active) {
  let hero, foes, frame, stats, seed = 1234;
  const outcomes = [], leads = [], counts = [], shots = new Set();
  const window = new EventTarget();
  window.matchMedia = () => ({matches:false});
  window.LanternArt = {
    background() { foes = []; },
    hero(ctx,x,y,r,key,outline,shot) {
      if (r === 24) hero = {x,y};
      if (shot) {
        assert.equal(r,21);
        assert.ok(shot.progress>=0 && shot.progress<1);
        assert.ok([shot.x,shot.y,shot.tx,shot.ty].every(Number.isFinite));
        shots.add(key);
      }
    },
    enemy(ctx,x,y,r,kind) { foes.push({x,y}); leads[stats.wave-1] ??= kind; }
  };
  const ctx = new Proxy({measureText:()=>({width:25})},{get:(target,k)=>target[k] ?? (()=>{})});
  const math = Object.create(Math);
  math.random = () => ((seed = (1664525*seed+1013904223)>>>0) / 4294967296);
  vm.runInNewContext(source,{
    window, TY, document:new EventTarget(), Math:math,
    requestAnimationFrame(cb) { frame = cb; return 1; },
    cancelAnimationFrame() { frame = null; }
  });
  const control = window.LanternBattle.start({
    canvas:{getContext:()=>ctx}, house, team,
    onUpdate(s) { stats = s; counts[s.wave-1] ??= s.remaining; },
    onWin:()=>outcomes.push('win'), onLose:()=>outcomes.push('loss')
  });
  assert.equal(control.heal(),false);
  let tick;
  for (let t=1;frame && t<=1800;t++) {
    if (active) {
      control.attack();
      const distance = e => Math.hypot(e.x-hero.x,e.y-hero.y);
      const near = foes.sort((a,b)=>distance(a)-distance(b))[0];
      if (near && distance(near)>90) control.input((near.x-hero.x)/distance(near),(near.y-hero.y)/distance(near));
      else control.input(0,0);
    }
    tick = frame;
    tick(t*50);
  }
  assert.equal(frame,null,'battle must end and cancel its animation frame');
  // A stale frame must not repeat either completion callback.
  tick(100000);
  control.stop();
  assert.equal(control.heal(),false);
  return {outcomes,counts,leads,hp:stats.hp,shots};
}

test('each house has its own three waves and one victory callback',()=>{
  const keys = Object.keys(TY);
  for (let h=0;h<3;h++) {
    for (let i=0;i<keys.length;i++) {
      const team = [keys[i],keys[(i+1)%keys.length]];
      const {outcomes,counts,leads,shots} = fight(h,team,true);
      assert.deepEqual(shots,new Set(team));
      assert.deepEqual(outcomes,['win'],JSON.stringify({h,team}));
      assert.deepEqual(counts,[4+h,5+h,6+h]);
      assert.deepEqual(leads,Array(3).fill(['scout','brute','thrower'][h]));
    }
  }
});

test('idle defeat does not yield a victory, and the base is never a fourth house',()=>{
  const {outcomes,hp} = fight(2,['verity','lovity'],false);
  assert.deepEqual(outcomes,['loss']);
  assert.equal(hp,0);
  assert.throws(()=>fight(3,['verity','lovity'],true),{name:'RangeError'});
});

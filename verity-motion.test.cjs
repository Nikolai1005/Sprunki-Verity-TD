const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname,'verity-motion.js'),'utf8');

// Independent roster, including seasonal units, fusions and the encounter rewards.
const roster = `
bossity simonity monster lord verity lovity cruelity pumpkinity sadity moggity
falsity galaxity demonity batv ghostv vamp jack phonk skel reaper orbity cadentity
glitch fwall virusv hacker obesity gumity manip byehw fx_sweet fx_mood fx_liar
fx_phant fx_abyss fx_dracul fx_glitchk fx_loveexe busity pressity freezity bombity
magnetity hackol vexe pumpkity turkeyity cranberrity pieity cornucopity harvestity
turkinity hacketurkity prismity polarity metronity voltity cashity discolordity
gingerbreadity santafarmity speedity freakity godverity nerdity frostity glacierity
ancientfrostlord ancientmamontity raidverity chronosity futurity 1x1xty
`.trim().split(/\s+/);
const tower = k => ({k,x:100,y:140,cx:2,cy:3,n:1,cd:.5});

function client(reduce=false) {
  let ms=0;
  const window={matchMedia:()=>({matches:reduce})};
  class Path2D {
    constructor(d) {assert.match(d,/^M/);this.d=d;}
  }
  vm.runInNewContext(source,{window,performance:{now:()=>ms},Path2D,
    Math:Object.assign(Object.create(Math),{random(){assert.fail('animation consumed gameplay RNG');}})});
  return {...window.VerityMotion,tick:n=>ms+=n};
}

function canvas() {
  const calls=[],stack=[];
  const ctx={calls,globalAlpha:1,save(){stack.push(this.globalAlpha);},
    restore(){assert.ok(stack.length);this.globalAlpha=stack.pop();},
    check(){assert.equal(stack.length,0);assert.equal(this.globalAlpha,1);}};
  for(const name of ['translate','rotate','scale','moveTo','lineTo','quadraticCurveTo',
                     'beginPath','stroke','fill','arc','ellipse']) {
    ctx[name]=(...args)=>{
      for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),name);
      calls.push([name,...args]);
    };
  }
  return ctx;
}

test('all 73 towers have bounded poses and visible emblems in both phases, even at 3×',()=>{
  const api=client();
  assert.equal(new Set(roster).size,73);
  for(const key of roster)for(const p2 of [false,true]){
    const u=Object.freeze(tower(key));
    const game=Object.freeze({units:Object.freeze([u]),spd:3});
    assert.ok(api.supports(key),key);
    api.emit(game,u,[45,160],p2);
    api.tick(63);
    const c=canvas();
    assert.ok(api.pose(c,game,u),key);
    c.restore();
    api.draw(c,game);
    c.check();
    assert.ok(c.calls.some(([op,p])=>op==='fill'&&p?.d),key);
    api.tick(600);
    const rest=canvas();
    assert.equal(api.pose(rest,game,u),false);
    api.draw(rest,game);
    assert.deepEqual(rest.calls,[]);
  }
});

test('motion reduction leaves a stationary symbol, including arcing and spiraling shots',()=>{
  const api=client(true);
  for(const key of roster) {
    const u=tower(key), game={units:[u]};
    api.emit(game,u,[140,180],true);
    const a=canvas(),b=canvas();
    assert.equal(api.pose(a,game,u),false);
    api.draw(a,game);
    api.tick(160);
    api.draw(b,game);
    assert.ok(a.calls.length,key);
    assert.deepEqual(a.calls,b.calls,key);
    a.check();b.check();
  }
});

test('outdated, moved or sold towers cannot transfer an animation to another cell or match',()=>{
  const api=client(), c=canvas(), u=tower('verity'), game={units:[u]};
  api.emit(game,u,[160,50],false);
  api.draw(c,{units:[u]});
  u.cx++;
  assert.equal(api.pose(c,game,u),false);
  api.draw(c,game);
  u.cx--;
  api.draw(c,game);
  api.emit(game,u,[160,50],false);
  game.units=[tower('verity')];
  api.draw(c,game);
  assert.deepEqual(c.calls,[]);
});

test('invalid coordinates, unsupported units and finished battles are ignored',()=>{
  const api=client(), c=canvas(), u=tower('verity'), game={units:[u]};
  api.emit(game,u,[Infinity,0],false);
  api.emit(game,u,null,false);
  u.x=NaN;
  api.emit(game,u,[20,10],false);
  u.x=100;
  assert.equal(api.supports('constructor'),false);
  game.over=1;
  api.emit(game,u,[0,0],false);
  api.draw(c,game);
  assert.deepEqual(c.calls,[]);
});

test('dense battles keep a single symbol per attacking tower and omit expensive trails',()=>{
  const api=client(), c=canvas(), game={units:Array.from({length:30},()=>tower('lord'))};
  for(const u of game.units)for(let i=0;i<4;i++)api.emit(game,u,[i*20,30],true);
  api.tick(90);
  api.draw(c,game);
  c.check();
  assert.equal(c.calls.filter(([op])=>op==='fill').length,30);
  assert.equal(c.calls.filter(([op])=>op==='lineTo').length,0);
});

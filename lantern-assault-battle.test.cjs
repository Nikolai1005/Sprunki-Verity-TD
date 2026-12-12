'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'lantern-assault-battle.js'),'utf8'),context);
const battle=context.window.LanternAssaultBattle;

test('only two distinct players, bounded inputs, immutable snapshots and no empty-party progression',()=>{
  const game=battle.create();
  for(const dt of [-1,0,Infinity,NaN,1])game.step(dt);
  assert.equal(game.snapshot().time,0);
  game.setMembers([{id:'one',team:['pumpkinity','pumpkinity','unknown']},{id:'one'}]);
  const start=game.snapshot();
  assert.equal(start.players.length,1);
  assert.deepEqual(Array.from(start.players[0].team,u=>u.key),['pumpkinity','verity']);
  start.players[0].team[0].key='invalid';
  game.setMembers([{id:'one'},{id:'two'},{id:'three'}]);
  game.input('not-in-room',{x:1,y:1,attack:true});
  game.input('one',{x:1e9,y:NaN});
  game.step(100);
  const state=game.snapshot();
  assert.equal(state.players.length,2);
  assert.equal(state.players[0].team[0].key,'pumpkinity');
  assert.equal(state.players[0].x,316.2);
  assert.equal(state.players[0].y,218);
  assert.equal(state.time,.1);
  assert.equal(state.effects.length,0);
});

function play(members,mode) {
  const game=battle.create(members);
  const waves=new Set(),skills=new Set();
  let s=game.snapshot(),summon=false,warn=false,intermission=false;
  // 20 simulation ticks per second. Players swing every 200 ms, subject to cooldown.
  for(let i=0;i<8000 && !s.result;i++){
    waves.add(s.stage+'/'+s.wave);
    if(s.totalWave===5 && s.pause>=4)intermission=true;
    for(const fx of s.effects)skills.add(fx.kind);
    if(s.bossMax){
      assert.equal(s.totalWave,10);
      if(s.enemies.some(e=>e.warn?.flare))warn=true;
      if(s.bossAwake && s.remaining>1)summon=true;
    }
    if(mode!=='idle'){
      const nearest=s.enemies.reduce((a,b)=>a.x<b.x?a:b,{x:Infinity});
      for(const [j,p] of s.players.entries()){
        const chase=mode==='pursuit' && s.enemies.length;
        const x=chase ? Math.max(210,nearest.x-(nearest.kind==='boss'?95:75))-p.x : 0;
        const y=chase ? nearest.y+25*j-p.y : 0;
        game.input(p.id,{x:Math.abs(x)>6?Math.sign(x):0,y:Math.abs(y)>6?Math.sign(y):0,attack:i%4===0});
      }
    }
    game.step(.05);
    s=game.snapshot();
  }
  assert.ok(s.result,'simulation must end');
  const final=JSON.stringify(s);
  game.setMembers([{id:'late'}]);
  game.input(members[0].id,{attack:true});
  game.step(.1);
  assert.equal(JSON.stringify(game.snapshot()),final,'repeated ticks must not change a terminal result');
  return {s,waves,skills,warn,summon,intermission};
}

const host={id:'host',team:['lovity','pumpkinity']};
const guest={id:'guest',team:['simonity','cruelity']};

for(const party of [[host],[host,guest]]){
  test('two five-wave stages, telegraphed boss and one terminal outcome for '+party.length+' player(s)',()=>{
    const {s,waves,skills,warn,summon,intermission}=play(party,'pursuit');
    assert.equal(s.result,'win');
    assert.deepEqual([...waves],['1/1','1/2','1/3','1/4','1/5','2/1','2/2','2/3','2/4','2/5']);
    assert.ok(intermission && warn && summon && s.bossAwake);
    assert.ok(s.coreHp>0);
    assert.equal(s.bossMax,party.length===1?1770:3275);
    assert.equal(s.bossHp,0);
    assert.equal(s.remaining,0);
    assert.equal(s.players.length,party.length);
    for(const kind of ['swing',...party.flatMap(p=>p.team)])assert.ok(skills.has(kind),kind);
  });
}

test('recruits alone cannot protect the sleigh, active players can',()=>{
  const party=[{id:'one',team:['verity','cruelity']},{id:'two',team:['verity','cruelity']}];
  const idle=play(party,'idle');
  assert.equal(idle.s.result,'lose');
  assert.equal(idle.s.coreHp,0);
  assert.ok(!idle.skills.has('swing'));
  assert.equal(play(party,'strike').s.result,'win');
});

test('both views animate only the recruit closest to the shot and leave the snapshot unchanged',()=>{
  const keys=['verity','lovity','cruelity','pumpkinity','simonity'];
  const ctx=new Proxy({measureText:()=>({width:24})},{get:(target,k)=>target[k]??(()=>{})});
  const canvas={width:900,height:440,getContext:()=>ctx};
  const shots=[];
  context.document={createElement:()=>canvas};
  context.LanternArt={
    background(){}, sleigh(){},
    hero(c,x,y,r,key,outline,shot){if(shot)shots.push([key,r,x,y])}
  };
  for (const key of keys) {
    const team=[key,key==='verity'?'lovity':'verity'];
    const state=battle.create([{id:'host',team},{id:'guest',team}]).snapshot();
    state.stage=2;
    const ally=state.players[1].team[0];
    state.effects.push({kind:key,x:ally.x,y:ally.y,tx:410,ty:240,progress:.4});
    const before=JSON.stringify(state);
    for(const id of ['host','guest']){
      shots.length=0;
      battle.draw(canvas,state,id);
      assert.deepEqual(shots,[[key,16,ally.x,ally.y]]);
      assert.equal(JSON.stringify(state),before);
    }
  }
});

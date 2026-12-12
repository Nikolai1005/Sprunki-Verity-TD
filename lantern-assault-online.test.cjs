const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const load = name => fs.readFileSync(require.resolve('./lantern-assault-'+name+'.js'),'utf8');
const online = load('online');
const battle = load('battle');
const leader='AAAAAA', partner='BBBBBB', rival='CCCCCC';
const clone = v => JSON.parse(JSON.stringify(v));
const flush = () => new Promise(resolve=>setImmediate(resolve));

// Each tab has independent timers, authentication and event state. Only the
// in-memory room and its conditional writes are shared. No live Firebase calls.
function setup() {
  let now=1_800_000_000_000;
  const rooms={}, players={}, timers=new Set(), hits=[], created=[];
  const flags={};
  const onCode=uid=>'VT-'+uid;
  function client(uid) {
    const tab={states:[],errors:[],phase:'mission',delivered:3};
    const session={state:()=>({delivered:tab.delivered}),window:()=>({phase:tab.phase})};
    async function db(path,opt={}) {
      if (path==='players') {
        const c=JSON.parse(new URLSearchParams(opt.q).get('equalTo'));
        return {ok:true,j:Object.fromEntries(Object.entries(players).filter(([,v])=>v.c===c))};
      }
      const [root,id,slot]=path.split('/');
      assert.equal(root,'rooms');
      const parent=slot?rooms[id]:rooms;
      const key=slot||id;
      const before=parent?.[key]??null;
      const etag=value=>JSON.stringify(value);
      if (opt.ifMatch && opt.ifMatch!==etag(before)) return {ok:false,st:412};
      if (opt.m==='PUT') {
        const value=clone(opt.b);
        const terminal=slot==='sn' && JSON.parse(value.s).phase==='ended';
        if (terminal && flags.failFinal) {
          flags.failFinal=false;
          throw Error('Temporary outage');
        }
        value.t=now;
        if(value.sn)value.sn.t=now;
        parent[key]=value;
        if (flags.dropReply===slot && slot) {
          flags.dropReply=null;
          throw Error('Response lost after commit');
        }
      } else if (opt.m==='DELETE') delete parent[key];
      const j=clone(parent?.[key]??null);
      return {ok:true,st:200,j,etag:opt.etag?etag(j):null};
    }
    const ctx={
      window:{},crypto,db,ON:{uid},M:{fb:{nick:uid}},CO:{},TY:{verity:{}},
      onAuth:async()=>{},onOk:()=>true,onCode,frPing:async()=>{players[uid]={c:onCode(uid)};},
      qs:(k,v)=>k+'='+encodeURIComponent(JSON.stringify(v)),Date:{now:()=>now},performance:{now:()=>now},
      setInterval(fn,delay) {
        const timer={fn,delay,next:now+delay,tab};
        timers.add(timer);
        return timer;
      },
      clearInterval:timer=>timers.delete(timer)
    };
    vm.runInNewContext(battle,ctx);
    ctx.LanternAssaultBattle={create(members) {
      created.push(uid);
      const engine=ctx.window.LanternAssaultBattle.create(members);
      return {...engine,input(id,value){if(value.attack)hits.push(id);engine.input(id,value);}};
    }};
    vm.runInNewContext(online,ctx);
    tab.open=async(kind,options={})=>{
      const channel=await ctx.window.LanternAssaultOnline[kind]({
        session,team:['verity','simonity'],code:leader,
        onState:state=>{
          tab.states.push(state);
          if(state.phase==='ended')tab.channel?.close(); // UI leaves immediately
        },onEnd:reason=>tab.errors.push(reason),...options
      });
      tab.channel=channel;
      return channel;
    };
    return Object.assign(tab,{ctx,session});
  }
  async function advance(ms) {
    for(let i=0;i<ms;i+=50){
      now+=50;
      for(const timer of timers) {
        if(timer.next>now||timer.tab.suspended)continue;
        timer.next=now+timer.delay;
        await timer.fn();
      }
    }
  }
  const host=client(leader),guest=client(partner);
  async function begin() {
    await host.open('host');
    await guest.open('join');
    await advance(400);
    await host.channel.start();
    await advance(400);
  }
  return {rooms,timers,flags,client,host,guest,advance,begin,hits,created};
}

test('rehearsals, locked missions and ordinary co-op rooms are isolated',async()=>{
  const {rooms,timers,host,guest}=setup();
  host.session.rehearse=true;
  await assert.rejects(host.open('host'),/три подарка/);
  host.session.rehearse=false;
  host.delivered=2;
  await assert.rejects(host.open('host'),/три подарка/);
  host.delivered=3;
  await assert.rejects(host.open('host',{team:['verity','verity']}),/двух Верити/);
  await assert.rejects(guest.open('join',{code:partner}),/напарника/);
  await assert.rejects(guest.open('join',{code:'invalid'}),/формате/);
  host.ctx.CO.room=leader;
  await assert.rejects(host.open('host'),/текущего/);
  host.ctx.CO.room=null;
  rooms[leader]={k:'easy',o:true};
  await assert.rejects(host.open('host'),/уже есть/);
  assert.deepEqual(rooms[leader],{k:'easy',o:true});
  assert.equal(timers.size,0);
});

test('two simultaneous joins reserve one seat and only the host can start',async()=>{
  const {host,guest,client,advance,created,rooms}=setup();
  await host.open('host');
  await assert.rejects(host.channel.start(),/напарника/);
  await assert.rejects(client(leader).open('host'),/уже есть/);
  const contenders=[guest,client(rival)];
  const results=await Promise.allSettled(contenders.map(t=>t.open('join')));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const winner=contenders.find(t=>t.channel);
  assert.equal(winner.channel.start,undefined);
  await advance(400);
  const starts=await Promise.allSettled([host.channel.start(),host.channel.start()]);
  assert.equal(starts.filter(r=>r.status==='fulfilled').length,1);
  assert.deepEqual(created,[leader]);
  await assert.rejects(client(winner.channel.id).open('join'),/напарник/);
  assert.equal(rooms[leader].j.u,winner.channel.id);
});

test('lost replies, input retries, ten waves and final acknowledgement use one shared result',async()=>{
  const {host,guest,begin,advance,flags,created,hits,timers,rooms}=setup();
  await begin();
  flags.dropReply='j';
  guest.channel.input({x:1,y:0,attack:true});
  await advance(800);
  assert.equal(hits.filter(id=>id===partner).length,1);
  assert.ok(host.channel.snapshot().players[1].x>295);
  flags.dropReply='sn';
  flags.failFinal=true;
  for(let i=0;i<1600&&!guest.channel.snapshot()?.result;i++){
    for (const tab of [host,guest])tab.channel.input({x:0,y:0,attack:true});
    await advance(200);
  }
  await advance(2000);
  assert.equal(flags.failFinal,false);
  assert.deepEqual(created,[leader]);
  for(const tab of [host,guest]){
    assert.deepEqual(tab.errors,[]);
    assert.equal(tab.states.filter(s=>s.phase==='ended').length,1);
    const final=tab.channel.snapshot();
    assert.equal(final.result,'win');
    assert.equal(final.totalWave,10);
    assert.ok(final.bossMax>0 && final.bossHp===0 && final.coreHp>0);
  }
  assert.deepEqual(clone(guest.channel.snapshot()),clone(host.channel.snapshot()));
  assert.equal(rooms[leader],undefined);
  assert.equal(timers.size,0);
});

test('a stale tab yields its seat to the same player, recovery preserves the battle',async()=>{
  const {host,guest,begin,client,advance,created,rooms,timers}=setup();
  await begin();
  guest.suspended=true;
  await advance(4000);
  const pausedTime=host.channel.snapshot().time;
  await advance(1000);
  assert.equal(host.channel.snapshot().time,pausedTime);
  await assert.rejects(client(rival).open('join'),/закрыта/);
  const replacement=client(partner);
  await replacement.open('join');
  guest.suspended=false;
  await advance(1000);
  assert.equal(guest.errors.length,1);
  assert.equal(rooms[leader].j.u,partner);
  assert.ok(replacement.channel.snapshot().time>pausedTime);
  assert.deepEqual(created,[leader]);
  replacement.channel.close();
  await flush();
  await advance(16000);
  await flush();
  assert.equal(host.errors.length,1);
  assert.equal(rooms[leader],undefined);
  assert.equal(timers.size,0);
});

test('closing or replacing a room stops play without overwriting a new game',async()=>{
  const {host,guest,begin,advance,rooms,timers}=setup();
  await begin();
  rooms[leader]={k:'easy',o:true,sn:{s:'{}'},j:{u:rival}};
  guest.channel.input({x:0,y:1,attack:true});
  await advance(2000);
  await flush();
  assert.equal(host.errors.length,1);
  assert.equal(guest.errors.length,1);
  assert.deepEqual(rooms[leader],{k:'easy',o:true,sn:{s:'{}'},j:{u:rival}});
  assert.equal(timers.size,0);
});

test('a guest admission with a lost reply releases its seat and both tabs can then leave',async()=>{
  const {host,guest,rooms,timers,flags}=setup();
  await host.open('host');
  flags.dropReply='j';
  await assert.rejects(guest.open('join'));
  await flush();
  assert.equal(rooms[leader].j,undefined);
  await guest.open('join');
  guest.channel.close();
  host.channel.close();
  await flush();
  assert.equal(rooms[leader],undefined);
  assert.equal(timers.size,0);
});

test('event expiry cancels both clients and ignores guest-supplied results',async()=>{
  const {host,guest,rooms,timers,advance,begin}=setup();
  await begin();
  Object.assign(rooms[leader].j,{result:'win',snapshot:{result:'win'}});
  await advance(500);
  assert.equal(host.channel.snapshot().result,null);
  assert.equal(guest.channel.snapshot().result,null);
  host.phase=guest.phase='closed';
  await advance(500);
  await flush();
  assert.equal(host.errors.length,1);
  assert.equal(guest.errors.length,1);
  assert.equal(rooms[leader],undefined);
  assert.equal(timers.size,0);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname,'verity-motion-sync.js'),'utf8');

function client() {
  let ms=0, reads=0;
  const calls=[];
  const window={VerityMotion:{emit(battle,unit,point,phase){
    calls.push({battle,unit,point:[...point],phase});
    // Real emit also offers to record a cue. Guests must never relay it.
    window.VerityMotionSync.record(battle,unit,point,phase);
  }}};
  vm.runInNewContext(source,{window,performance:{now(){reads++;return ms}}});
  return {calls,...window.VerityMotionSync,tick:n=>ms+=n,reads:()=>reads};
}
const tower = (cx=0,k='verity') => ({k,cx,cy:3,x:40*cx+20,y:140,cd:0,n:1});
const guest = () => ({guest:1,units:[tower(),tower(1,'manip')]});
const wire = value => JSON.parse(JSON.stringify(value));

test('solo, empty rooms and guest echoes never allocate a timed cue',()=>{
  const c=client();
  for (const battle of [{},{coop:{g:null}},{iceExpedition:{pairId:''}}, {guest:1,coop:{g:'a'}}]) {
    const unit=tower();
    battle.units=[unit];
    const before=wire(battle);
    c.record(battle,unit,[4,5],false);
    assert.equal(c.snapshot(battle),undefined);
    assert.deepEqual(battle,before);
  }
  assert.equal(c.reads(),0);
});

test('one latest pose per tower, including copied identities, with no replay on duplicate or older snapshots',()=>{
  const host=client(), other=client(), battle={coop:{g:'a',joinedAt:3},units:[tower(),tower(1,'lovity')]};
  const mirrored=guest(), before=wire(mirrored);
  host.record(battle,battle.units[0],[1,2],false);
  const old=wire(host.snapshot(battle));
  host.record(battle,battle.units[1],[660,140.3],true);
  battle.units[1].k='manip';
  host.record(battle,battle.units[0],[-20,83.8],false);
  const current=wire(host.snapshot(battle));
  assert.deepEqual(current,[[2,1,660,140,1],[3,0,-20,84,0]]);
  other.receive(mirrored,current);
  other.receive(mirrored,current);
  other.receive(mirrored,old);
  assert.equal(other.calls.length,2);
  assert.equal(other.calls[0].unit,mirrored.units[1]);
  assert.equal(other.calls[0].phase,true);
  assert.equal(other.calls[1].unit,mirrored.units[0]);
  assert.deepEqual(other.calls[1].point,[-20,84]);
  assert.equal(other.snapshot(mirrored),undefined);
  assert.deepEqual(mirrored,before);
  other.receive(guest(),old);
  assert.equal(other.calls.length,3);
});

test('a winter pair reindexes visible towers, dropping stale, moved or replaced towers',()=>{
  const host=client(), other=client();
  const a=tower(), b=tower(1), c=tower(2), d=tower(3);
  const battle={iceExpedition:{pairId:'snow'},units:[a,b,c,d]};
  for(const unit of battle.units)host.record(battle,unit,[11,24],true);
  a.cx=4;
  battle.units=[d,a,tower(2)];
  host.tick(500);
  const snapshot=wire(host.snapshot(battle));
  assert.deepEqual(snapshot,[[4,0,11,24,1]]);
  const mirrored={guest:1,iceExpedition:{guest:true},units:wire(battle.units)};
  other.receive(mirrored,snapshot);
  assert.equal(other.calls[0].unit,mirrored.units[0]);
  host.tick(250);
  assert.equal(host.snapshot(battle),undefined);
  host.record(battle,d,[2,3],false);
  battle.over=2;
  assert.equal(host.snapshot(battle),undefined);
});

test('guest turnover discards queued cues and packets are bounded on both ends',()=>{
  const host=client(), other=client(), battle={coop:{g:'v',joinedAt:1},units:[tower()]};
  const unit=battle.units[0];
  host.record(battle,unit,[10,20],false);
  battle.coop.joinedAt++;
  assert.equal(host.snapshot(battle),undefined);
  battle.units=Array.from({length:80},(_,i)=>({...tower(i%16),cy:Math.floor(i/16)}));
  for (const u of battle.units)host.record(battle,u,[660,200],true);
  const rows=wire(host.snapshot(battle));
  assert.equal(rows.length,24);
  assert.ok(JSON.stringify(rows).length<600);
  const mirrored={guest:true,units:wire(battle.units)};
  other.receive(mirrored,[...Array.from({length:50},(_,i)=>[i+1,0,22,44,0]),...rows]);
  assert.equal(other.calls.length,24);
  assert.equal(other.calls[0].unit,mirrored.units[56]);
});

test('malformed, unsupported and out-of-bounds rows do not consume later valid events',()=>{
  const c=client(), b=guest();
  const valid=[1,0,640,400,0];
  c.receive(b,undefined);
  c.receive(b,[null,{},[],[2,-1,0,1,0],[2,2,0,1,0],[2,0,3,-80,1],[3,0,1000,3,1],
    [4,0,NaN,1,1],[5,1,3,4,9],[6,0.5,0,0,0],[7,0,0,0,'1'],[Infinity,0,0,0,1],valid]);
  assert.equal(c.calls.length,1);
  assert.equal(c.calls[0].unit,b.units[0]);
  b.over=1;
  c.receive(b,[[2,0,0,0,1]]);
  assert.equal(c.calls.length,1);
});

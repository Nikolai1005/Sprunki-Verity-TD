const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, 'lantern-online.js'), 'utf8');

function createTransport() {
  const rows = new Map();
  const calls = [];
  let online = true;
  async function db(uid, path, op = {}) {
    calls.push(path);
    if (!online) throw Error('offline');
    const [root, season, key] = path.split('/');
    assert.equal(root, 'lb');
    assert.equal(season, 'lantern-2026');
    if (!key) return {ok:true,j:Object.fromEntries(rows)};
    assert.equal(key,uid);
    const previous = rows.get(key);
    const etag = '"' + (previous?.w ?? 'null') + '"';
    if (!op.m) return {ok:true,j:previous ?? null,etag};
    if (etag !== op.ifMatch) return {ok:false,st:412};
    assert.equal(op.m, 'PUT');
    assert.ok(op.b.w <= 400 && (!previous || op.b.w > previous.w));
    rows.set(key, {...op.b, t:1010});
    return {ok:true};
  }
  return {db, calls, setOnline: value => {online = value;}};
}

function client(shared, uid, name) {
  let score = 0, at = 10000;
  const messages = [];
  const slot = () => ({startsAt:0,shopAt:120000,endsAt:180000,now:at,
    phase:at<120000?'mission':'shop'});
  const window = {LanternLedger:{windowAt:slot}, LanternEvent:{announce:(...args)=>messages.push(args)}};
  vm.runInNewContext(source, {
    window, M:{fb:{nick:name}}, ON:{uid}, Date:class extends Date {static now(){return at;}},
    onOk:()=>true,onAuth:()=>Promise.resolve(),onCode:()=>uid,qs:(k,v)=>k+'='+v,
    db:(path,op)=>shared.db(uid,path,op)
  });
  const session = {rehearse:false,window:slot,state:()=>({earned:score})};
  return {api:window.LanternOnline,session,messages,setScore:value=>{score=value;},setTime:value=>{at=value;}};
}

test('two online players keep their highest lifetime score in an isolated season', async () => {
  const net=createTransport(), a=client(net,'u1','Лиса'), b=client(net,'u2','Кот');
  a.setScore(56);b.setScore(132);
  await Promise.all([a.api.publish(a.session),b.api.publish(b.session)]);
  const expected=[{name:'Кот',score:132},{name:'Лиса',score:56}];
  const board = async player => JSON.parse(JSON.stringify(await player.api.board(player.session)));
  assert.deepEqual(await board(a),expected);
  assert.deepEqual(await board(b),expected);
  const oldDevice=client(net,'u2','Кот');
  oldDevice.setScore(24);
  await oldDevice.api.publish(oldDevice.session);
  assert.deepEqual(await board(a),expected);

  const otherDevice=client(net,'u1','Лиса');
  otherDevice.setScore(96);a.setScore(144);
  await Promise.all([otherDevice.api.publish(otherDevice.session),a.api.publish(a.session)]);
  assert.deepEqual((await board(b)).map(row=>row.score),[144,132]);
  net.setOnline(false);
  assert.deepEqual(await board(b),[]);
  assert.match(b.api.status(b.session),/Не удалось/);

  const before=net.calls.length;
  const practice={...a.session,rehearse:true};
  assert.equal(await a.api.publish(practice),false);
  assert.deepEqual(JSON.parse(JSON.stringify(await a.api.board(practice))),[{name:'Ты',score:144}]);
  assert.equal(net.calls.length,before);
});

test('host rain keeps its command ID across polling, restore and independent clients', () => {
  const net=createTransport(), a=client(net,'u1','Лиса'), b=client(net,'u2','Кот');
  const announcement={id:'-abc_1',at:10000};
  a.api.receive(a.api.rainText,announcement);
  b.api.receive(b.api.rainText,announcement);
  const clean = data=>JSON.parse(JSON.stringify(data));
  assert.deepEqual(clean(a.api.rainCurrent()),clean(b.api.rainCurrent()));
  assert.equal(a.api.rainCurrent().id,'rain--abc_1');
  assert.equal(a.api.rainCurrent().expiresAt,70000);
  const cmd={ty:'msg',x:a.api.rainText,t:10000};
  b.api.restoreRain(announcement.id,cmd);
  assert.equal(b.messages.length,1);
  const reopened=client(net,'u2','Кот');
  reopened.api.restoreRain(announcement.id,cmd);
  assert.equal(reopened.api.rainCurrent().id,a.api.rainCurrent().id);
  reopened.setTime(70000);
  assert.equal(reopened.api.rainCurrent(),null);
  reopened.api.receive(a.api.rainText,{id:'-next',at:10000});
  assert.equal(reopened.messages.length,1);
  a.api.receive('Хранители, спасибо!',{id:'m2',at:10000});
  assert.equal(a.messages.at(-1)[1],'message');

  a.setTime(119000);
  a.api.receive(a.api.rainText,{id:'near-close',at:119000});
  assert.equal(a.api.rainCurrent().expiresAt,120000);
  a.setTime(120000);
  assert.equal(a.api.rainCurrent(),null);
  assert.equal(a.api.practiceRain(a.session),null);
});

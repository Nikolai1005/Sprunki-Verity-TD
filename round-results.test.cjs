const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const html = read('index.html');
function extract(first,next) {
  const from=html.indexOf(first), to=html.indexOf(next,from);
  assert.ok(from>=0 && to>from,first);
  return html.slice(from,to);
}

function fixture() {
  const elements={}, saves=[], seasonal=[];
  const game={
    cur:'game', G:null, $:id=>elements[id]??={dataset:{}},
    document:{addEventListener(){}}, requestAnimationFrame(){}, draw(){}, say(){},
    simonityQuestWin:()=>false, startNow(){}, ROUND_WAVES:{easy:10},
    WinterProgress:{recordVictory:async record=>{seasonal.push(record.id)}},
    save(){if(game.unavailable)return false;saves.push(game.coins);return true},
    coins:0, wins:0, seasonal, saves
  };
  game.window=game;
  vm.createContext(game);
  vm.runInContext(extract('function endGame(w,t)','function legacyBattleBoss(')+
                  extract('var last=0;','var VER='),game);
  const end=game.endGame;
  game.endGame=(outcome,msg)=>{
    // Like the map and achievement hooks, these run before the base endGame.
    if(outcome===2){game.coins+=100;game.wins++}
    end(outcome,msg);
  };
  vm.runInContext(read('winter-battle.js'),game);
  return game;
}

test('the finishing tick is the last paid tick even at triple speed',()=>{
  for(const spd of [1,2,3]){
    const f=fixture();
    f.G={spd,over:0};
    f.upd=()=>{f.coins+=300;f.endGame(1,'defeat')};
    f.loop(50);f.loop(100);f.endGame(2,'late call');
    assert.equal(f.coins,300);
    assert.deepEqual(f.saves,[300]);
    assert.equal(f.wins,0);
  }
});

test('retry persists the existing win, duplicate callbacks are ignored, next match pays normally',()=>{
  const f=fixture();
  const match=id=>({key:'easy',wave:10,over:0,winterRound:{id,chapter:'holiday'}});
  f.G=match('first');f.unavailable=true;
  f.endGame(2,'win');f.endGame(2,'repeat');
  const retry=f.$('retry-round-save');
  assert.equal(retry.className,'');
  retry.onclick();
  assert.deepEqual(f.saves,[]);
  f.unavailable=false;
  retry.onclick();
  assert.equal(retry.className,'hide');
  f.endGame(2,'repeat');
  assert.deepEqual(f.saves,[100]);
  f.G=match('second');
  f.endGame(2,'win');
  assert.equal(f.wins,2);
  assert.deepEqual(f.saves,[100,200]);
  assert.deepEqual(f.seasonal,['first','second']);
});

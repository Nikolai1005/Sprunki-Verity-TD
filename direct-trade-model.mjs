const INVITE_LIFE=2*60_000;
const SESSION_LIFE=10*60_000;
const COUNTDOWN=3_000;
const HISTORY_LIFE=24*60*60_000;
const MAX_INCOMING=6;
const MAX_INVITES_PER_MINUTE=8;
const MAX_OFFER=8;
const MAX_RECENT_CHANGES=24;
const SAFE_ID=/^[A-Za-z0-9_-]{1,128}$/;
const STARTERS=['verity','lovity'];

class TradeError extends Error {
  constructor(status,message){
    super(message);
    this.name='TradeError';
    this.status=status;
  }
}

function safeId(value){
  return typeof value==='string'&&SAFE_ID.test(value)&&!Object.hasOwn(Object.prototype,value)&&value!=='prototype';
}

function entry(map,key){
  return safeId(key)&&map&&Object.hasOwn(map,key)?map[key]:undefined;
}

function profileFor(state,uid){
  const profile=entry(state.profiles,uid);
  if(!profile)throw new TradeError(403,'Этот аккаунт пока не подключён к обменам. Нужна коллекция, подтверждённая организатором игры.');
  return profile;
}

function participants(trade,uid){
  return trade.from===uid||trade.to===uid;
}

function busy(trade){
  return trade.status==='open'||trade.status==='countdown';
}

function isPending(trade,now){
  return trade.status==='pending'&&now<trade.expiresAt;
}

function canBlockTrade(trade,uid,now){
  return participants(trade,uid)&&(trade.status==='countdown'||trade.status==='open'&&now<trade.expiresAt);
}

function completedTrade(trade,status,reason,now){
  trade.status=status;
  trade.updatedAt=now;
  if(reason)trade.reason=reason;
}

function checkVersion(trade,version){
  if(!Number.isSafeInteger(version)||trade.version!==version){
    throw new TradeError(409,'Предложение изменилось. Проверь состав обмена и подтверди снова.');
  }
}

function offerError(given,giver,recipient,blocked){
  for(const key of given){
    if(blocked.includes(key)||entry(giver?.owned,key)!==1)return 'Один из Верити больше недоступен для обмена.';
    if(entry(recipient?.owned,key)===1)return 'У второго игрока уже есть один из предложенных Верити.';
  }
  return null;
}

function validatePair(trade,from,to,blocked){
  const given=trade.offers[trade.from], received=trade.offers[trade.to];
  if(!from||!to)return 'Один из игроков больше не подключён к обменам.';
  if(!given.length||!received.length)return 'Каждый игрок должен предложить хотя бы одного Верити.';
  return offerError(given,from,to,blocked)||offerError(received,to,from,blocked);
}

function withExchange(profile,removed,added){
  const owned={...profile.owned};
  for(const key of removed)delete owned[key];
  for(const key of added)owned[key]=1;
  const revision=(profile.revision||0)+1;
  const changes=[...(profile.changes||[]).slice(1-MAX_RECENT_CHANGES),{revision,removed:[...removed],added:[...added]}];
  return {...profile,owned,revision,changes};
}

function settle(state,trade,blocked,now){
  const from=entry(state.profiles,trade.from),to=entry(state.profiles,trade.to);
  const reason=validatePair(trade,from,to,blocked);
  if(reason){
    completedTrade(trade,'cancelled',reason,now);
    return;
  }
  const given=trade.offers[trade.from],received=trade.offers[trade.to];
  // Both inventory updates run in the same store transaction as the terminal trade status.
  state.profiles[trade.from]=withExchange(from,given,received);
  state.profiles[trade.to]=withExchange(to,received,given);
  completedTrade(trade,'completed',null,now);
}

function blockedUnits(state){
  return [...new Set([...STARTERS,...(state.blocked||[])])];
}

function advanceTrades(state,now=Date.now()){
  const blocked=blockedUnits(state);
  let nextFinishAt=null;
  for(const trade of Object.values(state.trades||{})){
    if(trade.status!=='countdown')continue;
    if(now>=trade.finishAt)settle(state,trade,blocked,now);
    else if(nextFinishAt===null||trade.finishAt<nextFinishAt)nextFinishAt=trade.finishAt;
  }
  return nextFinishAt;
}

function refresh(state,uid,blocked,now){
  for(const trade of Object.values(state.trades)){
    if(!participants(trade,uid))continue;
    if(trade.status==='countdown'&&now>=trade.finishAt){
      settle(state,trade,blocked,now);
    }else if((trade.status==='pending'||trade.status==='open')&&now>=trade.expiresAt){
      completedTrade(trade,'expired','Время на обмен истекло.',now);
    }
  }
}

function ownTrade(state,uid,id){
  const trade=entry(state.trades,id);
  if(!trade||!participants(trade,uid))throw new TradeError(404,'Обмен не найден.');
  return trade;
}

function showState(state,uid,blocked,now,id){
  const profile=profileFor(state,uid);
  const relevant=Object.values(state.trades).filter(trade=>participants(trade,uid));
  const active=relevant.filter(trade=>trade.status==='pending'||busy(trade));
  const recent=relevant.filter(trade=>trade.status!=='pending'&&!busy(trade)&&now-trade.updatedAt<HISTORY_LIFE)
    .sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,10);
  return {uid,inventory:{...profile.owned},revision:profile.revision||0,
    registered:[...(profile.registered||[])],changes:structuredClone(profile.changes||[]),blocked:[...blocked],serverNow:now,
    trades:structuredClone([...active,...recent]),...(id?{id}:{})};
}

function invite(state,uid,target,now){
  if(target===uid||!entry(state.profiles,target))throw new TradeError(404,'Этот игрок ещё не подключён к обменам.');
  const trades=Object.values(state.trades);
  for(const trade of trades){
    if(isPending(trade,now)&&participants(trade,uid)&&participants(trade,target))return trade.id;
  }
  if(trades.some(trade=>canBlockTrade(trade,uid,now)||canBlockTrade(trade,target,now))){
    throw new TradeError(409,'Один из игроков уже участвует в обмене.');
  }
  if(trades.some(trade=>trade.from===uid&&isPending(trade,now))){
    throw new TradeError(409,'Дождись ответа или отмени прошлое приглашение.');
  }
  if(trades.filter(trade=>trade.from===uid&&now-trade.createdAt<60_000).length>=MAX_INVITES_PER_MINUTE){
    throw new TradeError(429,'Слишком много приглашений. Попробуй чуть позже.');
  }
  if(trades.filter(trade=>trade.to===target&&isPending(trade,now)).length>=MAX_INCOMING){
    throw new TradeError(429,'У игрока слишком много приглашений. Попробуй позже.');
  }
  for(const trade of trades){
    if(trade.status!=='countdown'&&now-Math.max(trade.updatedAt,trade.expiresAt)>HISTORY_LIFE){
      delete state.trades[trade.id];
    }
  }
  const id=crypto.randomUUID();
  state.trades[id]={id,from:uid,to:target,
    names:{[uid]:profileFor(state,uid).name||'Игрок',[target]:profileFor(state,target).name||'Игрок'},
    status:'pending',offers:{[uid]:[],[target]:[]},ready:{[uid]:false,[target]:false},
    version:0,expiresAt:now+INVITE_LIFE,createdAt:now,updatedAt:now};
  return id;
}

function accept(state,trade,uid,now){
  if(trade.to!==uid)throw new TradeError(403,'Принять приглашение может только получатель.');
  if(busy(trade))return;
  if(trade.status!=='pending')throw new TradeError(409,'Приглашение больше не действует.');
  const otherBusy=Object.values(state.trades).some(candidate=>
    candidate!==trade&&(canBlockTrade(candidate,uid,now)||canBlockTrade(candidate,trade.from,now)));
  if(otherBusy)throw new TradeError(409,'Один из игроков уже участвует в обмене.');
  trade.status='open';
  trade.expiresAt=now+SESSION_LIFE;
  trade.updatedAt=now;
}

function updateOffer(state,trade,uid,data,blocked,now){
  if(trade.status!=='open')throw new TradeError(409,'Предложение можно изменить в открытом обмене.');
  checkVersion(trade,data.version);
  const units=data.units;
  if(!Array.isArray(units)||units.length>MAX_OFFER||!units.every(safeId)||new Set(units).size!==units.length){
    throw new TradeError(400,'В предложении должен быть список разных Верити.');
  }
  const other=uid===trade.from?trade.to:trade.from;
  const reason=offerError(units,profileFor(state,uid),profileFor(state,other),blocked);
  if(reason)throw new TradeError(409,reason);
  const ordered=[...units].sort();
  const prior=trade.offers[uid];
  if(prior.length===ordered.length&&prior.every((key,index)=>key===ordered[index]))return;
  trade.offers[uid]=ordered;
  trade.ready[uid]=false;
  trade.ready[other]=false;
  trade.version++;
  trade.expiresAt=now+SESSION_LIFE;
  trade.updatedAt=now;
}

function setReady(state,trade,uid,data,blocked,now){
  if(!busy(trade))throw new TradeError(409,'Этот обмен больше не открыт.');
  checkVersion(trade,data.version);
  const ready=data.ready===undefined?true:data.ready;
  if(typeof ready!=='boolean')throw new TradeError(400,'Некорректное подтверждение готовности.');
  if(ready===trade.ready[uid])return;
  if(ready){
    const reason=validatePair(trade,entry(state.profiles,trade.from),entry(state.profiles,trade.to),blocked);
    if(reason)throw new TradeError(409,reason);
  }else{
    trade.version++;
  }
  trade.ready[uid]=ready;
  trade.expiresAt=now+SESSION_LIFE;
  trade.updatedAt=now;
  if(trade.ready[trade.from]&&trade.ready[trade.to]){
    trade.status='countdown';
    trade.finishAt=now+COUNTDOWN;
  }else if(trade.status==='countdown'){
    trade.status='open';
    delete trade.finishAt;
  }
}

function applyTrade(state,uid,action,data={},now=Date.now()){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new TradeError(400,'Некорректные данные обмена.');
  if(action==='status')return {enrolled:Boolean(entry(state.profiles,uid))};
  if(action==='count'){
    if(!safeId(data.unit))throw new TradeError(400,'Неизвестный Верити.');
    const count=Object.values(state.profiles).filter(profile=>entry(profile.owned,data.unit)===1).length;
    return {unit:data.unit,count};
  }
  profileFor(state,uid);
  state.trades??={};
  const blocked=blockedUnits(state);
  refresh(state,uid,blocked,now);
  if(action==='state')return showState(state,uid,blocked,now);
  if(action==='invite')return showState(state,uid,blocked,now,invite(state,uid,data.target,now));

  const trade=ownTrade(state,uid,data.id);
  switch(action){
    case 'accept': accept(state,trade,uid,now);break;
    case 'offer': updateOffer(state,trade,uid,data,blocked,now);break;
    case 'ready': setReady(state,trade,uid,data,blocked,now);break;
    case 'cancel':
      if(trade.status==='pending'||busy(trade))completedTrade(trade,'cancelled','Обмен отклонён.',now);
      break;
    case 'complete': break;
    default: throw new TradeError(400,'Неизвестное действие обмена.');
  }
  return showState(state,uid,blocked,now,trade.id);
}

export {applyTrade,advanceTrades,TradeError};

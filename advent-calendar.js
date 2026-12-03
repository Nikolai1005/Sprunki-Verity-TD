(() => {
  'use strict';

  const startsAt = Date.parse('2026-12-01T00:00:00+03:00');
  const openingAt = Date.parse('2026-12-14T00:00:00+03:00');
  const endsAt = Date.parse('2027-01-11T00:00:00+03:00');
  const dayMs = 24 * 60 * 60 * 1000;
  const receiptField = 'advent2026';
  const rewardLock = 'sprunki-verity-rewards';
  const listeners = new Set();
  let dateTimer;

  const hearth = {type:'cosmetic', category:'nc', id:'advent_hearth', label:'Цвет ника «Свет камина»',
    name:'Свет камина', color:'#ffd196'};
  const lantern = {type:'cosmetic', category:'fr', id:'advent_lantern', label:'Рамка «Зимний фонарь»',
    name:'Зимний фонарь', color:'#ffc883'};
  const plural = new Intl.PluralRules('ru-RU');
  const coins = amount => ({type:'coins', amount, label:amount+' '+({one:'монета',few:'монеты'}[plural.select(amount)]||'монет')});
  const gems = amount => ({type:'gems', amount, label:amount+' '+({one:'гем',few:'гема'}[plural.select(amount)]||'гемов')});
  const days = [
    ['Первый снег', coins(100)],
    ['Фонарь у двери', gems(2)],
    ['Тёплые варежки', coins(100)],
    ['Вечер у камина', gems(2)],
    ['Письмо с севера', coins(125)],
    ['Имбирное печенье', coins(80)],
    ['Свет в окне', hearth, gems(2)],
    ['Следы у крыльца', coins(115)],
    ['Чай с корицей', coins(80)],
    ['Снежинка на ладони', gems(2)],
    ['Тихий снегопад', coins(100)],
    ['Огоньки на ёлке', coins(140)],
    ['В канун праздника', gems(3)],
    ['Сердце праздника', coins(220), gems(4), lantern]
  ].map(([label,...rewards],index) => ({day:index+1, label, rewards, opensAt:startsAt+dayMs*index}));

  const fail = message => ({ok:false,message});
  const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const saveKey = () => typeof gameSaveKey !== 'undefined' ? gameSaveKey : winterPreviewKey('vtd');
  const hasReceipt = (profile,day) => Object.hasOwn(record(profile?.[receiptField]),day) && profile[receiptField][day]===true;
  const sameAccount = (profile,stored) => Boolean(stored && stored.accountRevision===profile.accountRevision);
  const wallet = value => Number.isFinite(value) ? value : 0;
  const statusOf = (entry,now,claimed) => claimed ? 'claimed' :
    now>=endsAt ? 'ended' : now<entry.opensAt ? 'locked' : 'available';

  function readStored() {
    return JSON.parse(localStorage.getItem(saveKey()) || 'null');
  }

  function currentReceipts() {
    let stored;
    try {stored=readStored();} catch {}
    return days.filter(({day})=>hasReceipt(M,day)||sameAccount(M,stored)&&hasReceipt(stored,day));
  }

  function state(now=Date.now()) {
    const receiptDays = new Set(currentReceipts().map(entry=>entry.day));
    const phase = now<startsAt ? 'upcoming' : now>=endsAt ? 'ended' : 'active';
    return {days:days.map(entry=>({...entry,rewards:entry.rewards.map(({type,label})=>({type,label})),
      status:statusOf(entry,now,receiptDays.has(entry.day))})),phase,claimed:receiptDays.size,total:days.length};
  }

  function grant(profile,{day,rewards}) {
    for (const reward of rewards) {
      if (reward.type==='coins') profile.bank=wallet(profile.bank)+reward.amount;
      else if (reward.type==='gems') profile.gem=wallet(profile.gem)+reward.amount;
      else {
        profile.cos={...record(profile.cos),own:{...record(profile.cos?.own),[reward.category+reward.id]:1}};
      }
    }
    profile[receiptField]={...record(profile[receiptField]),[day]:true};
  }

  function mergeRewards(profile,stored) {
    if (!sameAccount(profile,stored)) return false;
    const pending=days.filter(({day})=>hasReceipt(stored,day)&&!hasReceipt(profile,day));
    for (const entry of pending) grant(profile,entry);
    return pending.length>0;
  }

  function matches(left,right) {
    if (left===right) return true;
    if (!left || !right || typeof left!=='object' || typeof right!=='object' || Array.isArray(left)!==Array.isArray(right)) return false;
    const fields=Object.keys(left);
    return fields.length===Object.keys(right).length&&fields.every(key=>Object.hasOwn(right,key)&&matches(left[key],right[key]));
  }

  function changedElsewhere(stored) {
    if (!stored || typeof savedGameText==='undefined') return false;
    const previous=JSON.parse(savedGameText || 'null') || M;
    const withAdvent={...previous};
    mergeRewards(withAdvent,stored);
    delete withAdvent.lastSeen;
    const latest={...stored};
    delete latest.lastSeen;
    return !matches(withAdvent,latest);
  }

  function notify() {
    for (const listener of listeners) {
      try {listener();} catch (error) {console.error('Не удалось обновить адвент-календарь.',error);}
    }
  }

  function refresh() {
    clearTimeout(dateTimer);
    notify();
    const now=Date.now();
    if (!listeners.size || now>=endsAt) return;
    const next=now<startsAt ? startsAt : startsAt+dayMs*(Math.floor((now-startsAt)/dayMs)+1);
    dateTimer=setTimeout(refresh,Math.min(next-now+15,2_147_483_647));
  }

  function subscribe(listener) {
    listeners.add(listener);
    if (listeners.size===1) refresh();
    return () => {
      listeners.delete(listener);
      if (!listeners.size) clearTimeout(dateTimer);
    };
  }

  function inLocalTransaction(run) {
    return new Promise((resolve,reject) => {
      const request=indexedDB.open('svtd-local-reward-lock',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('lock');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        const transaction=db.transaction('lock','readwrite');
        const acquire=transaction.objectStore('lock').get(rewardLock);
        let result;
        acquire.onsuccess=()=>{result=run();};
        transaction.oncomplete=()=>{db.close();resolve(result);};
        transaction.onabort=()=>{db.close();reject(transaction.error);};
      };
    });
  }

  async function claim(day) {
    if (!Number.isInteger(day) || day<1 || day>days.length) return fail('Такого подарка нет.');
    const entry=days[day-1];
    function run() {
      if (window.VerityTester?.isSimulating()) return fail('Вернись в игру, чтобы забрать подарок.');
      const stored=readStored();
      if (stored && !sameAccount(M,stored)) return fail('Аккаунт изменился в другой вкладке. Обнови страницу.');
      const status=statusOf(entry,Date.now(),hasReceipt(M,day)||hasReceipt(stored,day));
      if (status==='claimed') return fail('Подарок уже получен.');
      if (status==='locked') return fail('Это окошко ещё закрыто.');
      if (status==='ended') return fail('Время получения подарков закончилось.');
      if (changedElsewhere(stored)) return fail('Прогресс изменился в другой вкладке. Обнови страницу.');
      mergeRewards(M,stored);
      const previous=new Map(['bank','gem','cos',receiptField,'lastSeen'].map(key=>[key,{present:Object.hasOwn(M,key),value:M[key]}]));
      grant(M,entry);
      try {
        if (save()) return {ok:true,message:'Подарок получен · '+entry.rewards.map(reward=>reward.label).join(' · ')};
      } catch {}
      for (const [key,{present,value}] of previous) {
        if (present) M[key]=value;
        else delete M[key];
      }
      return fail('Подарок пока не сохранился. Попробуй ещё раз.');
    }
    try {
      const result=await (navigator.locks ? navigator.locks.request(rewardLock,run) : inLocalTransaction(run));
      if (result.ok) notify();
      return result;
    } catch {return fail('Не удалось открыть хранилище подарков. Попробуй ещё раз.');}
  }

  function registerCosmetics() {
    if (typeof COS==='undefined') return;
    for (const {category,id,name,color} of [hearth,lantern]) {
      if (!COS[category].some(item=>item[0]===id)) COS[category].push([id,name,null,color]);
    }
  }

  window.SVTDAdvent={openingAt,startsAt,endsAt,state,claim,subscribe,mergeRewards};
  window.addEventListener('storage',event=>{
    if (event.key===saveKey()) notify();
  });
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden) refresh();
  });
  document.addEventListener('DOMContentLoaded',registerCosmetics,{once:true});
})();

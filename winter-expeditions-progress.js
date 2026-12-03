(() => {
  'use strict';

  const preview = window.WINTER_PREVIEW === true;
  const validId = id => typeof id === 'string' && /^[a-z0-9_-]{1,24}$/.test(id);
  const profileId = preview ? (validId(window.WINTER_PREVIEW_PROFILE) ? window.WINTER_PREVIEW_PROFILE : 'pilot') : 'local';
  const saveField = 'iceExpedition2026';
  const ledgerKey = 'svtd-winter-expeditions-v1';
  const ledgerStore = 'expeditions';
  const rewardLock = 'sprunki-verity-rewards';
  const finalStage = '4-3';
  const mamont = 'ancientmamontity';
  const THAW_COST = 30;
  const THAW_DURATION = 10 * 60 * 60 * 1000;
  const asRecord = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const record = value => Object.assign(Object.create(null), asRecord(value));
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const fail = message => ({ok:false,message});
  const success = (message, extra = {}) => ({ok:true,message,...extra});
  const profileName = id => id === 'pilot' ? 'Исследователь' : id === 'friend' ? 'Друг' : id;
  const listeners = new Set();
  const channel = preview && typeof BroadcastChannel === 'function' ? new BroadcastChannel(ledgerKey + ':progress') : null;
  let thawTimer, database, currentData;

  const unitNotes = {
    frostity: {
      role:'Оттесняет группы',
      first:'Ледяная волна расходится по дороге от цели, замедляет Шумов и оттесняет обычных врагов назад.',
      second:'Волна проходит дальше по дороге, задевает больше врагов и сильнее оттесняет их.',
      tip:'Поставь Frostity рядом с длинным участком дороги, где Шумы успевают собраться в группу. Боссы сопротивляются отталкиванию.'
    },
    glacierity: {
      role:'Удерживает участок дороги',
      first:'Создаёт ледяное поле. Оно замедляет Шумов, а шипы под ними наносят урон, пока они остаются в поле.',
      second:'Поле покрывает больше дороги и тает медленнее.',
      tip:'Накрой полем поворот. Волна Frostity может оттеснить Шумов обратно к шипам.'
    },
    ancientfrostlord: {
      role:'Постепенно замораживает группу',
      first:'Ледяной взгляд наносит урон Шумам в видимом круге. На протяжении 7 секунд они всё сильнее замедляются. Уцелевшие цели взгляда затем замерзают на 4 секунды. На боссов мороз действует слабее.',
      second:'Взгляд охватывает больший круг, задевает больше Шумов и сильнее замедляет их.',
      tip:'Поставь Лорда у поворота, чтобы взгляд задел целую группу. Мороз продолжает накапливаться после выхода Шумов из круга.'
    }
  };
  const products = [
    {id:'frostity',name:'Frostity',amber:28,crystals:0,stage:'1-3',unit:'frostity',description:unitNotes.frostity.first},
    {id:'glacierity',name:'Glacierity',amber:48,crystals:0,stage:'2-3',unit:'glacierity',description:unitNotes.glacierity.first},
    {id:'ancientfrostlord',name:'Ancient Frost Lord',amber:0,crystals:3,stage:'3-3',unit:'ancientfrostlord',description:unitNotes.ancientfrostlord.first},
    {id:'winter_glow',name:'Северное сияние',amber:18,crystals:0,cosmetic:'winter_glow',type:'nc',description:'Голубой цвет ника.'},
    {id:'winter_star',name:'Звёздная рамка',amber:24,crystals:0,cosmetic:'winter_star',type:'fr',description:'Золотая рамка профиля.'},
    {id:'ice_lantern',name:'Ледяное свечение башен',amber:16,crystals:0,cosmetic:'ice_lantern',type:'tw',description:'Ледяной ореол вокруг твоих башен.'}
  ];
  const bossStages = ['1-3','2-3','3-3','4-3'];
  function normalizeLedger(stored) {
    return {revision:count(stored?.revision),profiles:record(stored?.profiles),pairs:record(stored?.pairs)};
  }

  function readMirror() {
    try { return normalizeLedger(JSON.parse(localStorage.getItem(ledgerKey) || 'null')); }
    catch { return normalizeLedger(); }
  }

  function ledgerSnapshot() {
    if (!preview) return normalizeLedger({profiles:{[profileId]:{...asRecord(M[saveField])}}});
    const mirror = readMirror();
    return currentData && currentData.revision >= mirror.revision ? structuredClone(currentData) : mirror;
  }

  function openLedger() {
    database ??= new Promise((resolve,reject) => {
      const request = indexedDB.open(ledgerKey,1);
      request.onupgradeneeded = () => request.result.createObjectStore(ledgerStore);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return database;
  }

  function remember(data) {
    if (currentData && currentData.revision >= data.revision) return false;
    currentData = normalizeLedger(data);
    return true;
  }

  function readSavedLedger() {
    return openLedger().then(db => new Promise((resolve,reject) => {
      const request = db.transaction(ledgerStore).objectStore(ledgerStore).get(ledgerKey);
      request.onsuccess = () => resolve(normalizeLedger(request.result));
      request.onerror = () => reject(request.error);
    }));
  }

  function commit(callback) {
    // Both wallets and their shared cavern advance in the same transaction.
    return openLedger().then(db => new Promise((resolve,reject) => {
      const transaction = db.transaction(ledgerStore,'readwrite');
      const store = transaction.objectStore(ledgerStore);
      const request = store.get(ledgerKey);
      let data, result;
      request.onsuccess = () => {
        try {
          data = request.result ? normalizeLedger(request.result) : readMirror();
          result = callback(data,player(data,profileId));
          if (result.ok) {
            data.revision++;
            store.put(data,ledgerKey);
          }
        } catch { transaction.abort(); }
      };
      transaction.oncomplete = () => resolve({data,result});
      transaction.onabort = () => reject(transaction.error);
    }));
  }

  function player(data, id) {
    if (!data.profiles[id]) data.profiles[id] = {};
    const row = data.profiles[id];
    row.amber = count(row.amber);
    row.crystals = count(row.crystals);
    row.completed = record(row.completed);
    row.runs = record(row.runs);
    row.purchased = record(row.purchased);
    return row;
  }

  function currentPair(data, id = profileId) {
    const key = data.profiles[id]?.pairId;
    const pair = key ? data.pairs[key] : undefined;
    if (!pair?.members?.includes(id)) return null;
    pair.found = record(pair.found);
    pair.funded = record(pair.funded);
    pair.claimed = record(pair.claimed);
    return pair;
  }

  function availableStages() {
    return window.IceExpeditionStages || [];
  }

  function stageFor(id) {
    return availableStages().find(stage => stage.id === id);
  }

  function locked(name, callback) {
    const run = () => {
      try { return callback(); }
      catch { return fail('Не удалось сохранить экспедицию. Попробуй снова.'); }
    };
    return navigator.locks ? navigator.locks.request(name, run).catch(() => fail('Сохранение экспедиции занято.')) : Promise.resolve(run());
  }

  function notify() {
    scheduleThaw();
    for (const listener of listeners) listener();
  }

  function conflicts(current,previous) {
    return !preview && JSON.stringify(current?.[saveField] ?? null)!==JSON.stringify(previous?.[saveField] ?? null);
  }

  function changeLive(callback) {
    return locked(rewardLock, () => {
      if (accountReloading || window.VerityTester?.isSimulating()) return fail('Сейчас нельзя сохранить экспедицию.');
      const data = ledgerSnapshot();
      const row = player(data,profileId);
      const result = callback(data,row);
      if (!result.ok) return result;
      const previous = {[saveField]:M[saveField], own:M.own, cos:M.cos, lastSeen:M.lastSeen};
      let committed = false;
      try {
        M[saveField] = row;
        const product = result.product;
        if (product?.unit) M.own = {...M.own,[product.unit]:M.own[product.unit] || 1};
        if (product?.cosmetic) {
          const own = asRecord(M.cos?.own);
          const key = product.type+product.cosmetic;
          M.cos = {...asRecord(M.cos),own:{...own,[key]:own[key] || 1}};
        }
        committed = save();
        return committed ? result : fail('Сохранение изменилось в другой вкладке. Обнови страницу.');
      } finally {
        if (!committed) for (const [key,value] of Object.entries(previous)) {
          if (value === undefined) delete M[key];
          else M[key] = value;
        }
      }
    }).then(result => {
      if (result.ok) notify();
      return result;
    });
  }

  function change(callback) {
    if (!preview) return changeLive(callback);
    return commit(callback).then(({data,result}) => {
      const changed = remember(data);
      if (result.ok) {
        try {
          if (data.revision >= readMirror().revision) localStorage.setItem(ledgerKey,JSON.stringify(data));
        } catch {}
        channel?.postMessage(data.revision);
      }
      if (changed || result.ok) notify();
      return result;
    }).catch(() => fail('Хранилище экспедиций недоступно. Разреши сохранение данных для этой страницы.'));
  }

  function owns(product) {
    if (typeof M === 'undefined') return false;
    return product.unit ? Boolean(M.own?.[product.unit]) : Boolean(M.cos?.own?.[product.type + product.cosmetic]);
  }

  function profileURL(id) {
    if (!preview || !validId(id)) return '';
    const url = new URL(location.href);
    url.searchParams.set('profile', id);
    return url.href;
  }

  function profiles() {
    if (!preview) return [];
    const data = ledgerSnapshot();
    return Object.entries(data.profiles).filter(([id]) => validId(id)).map(([id,row]) => {
      const pair = currentPair(data,id);
      return {id,name:profileName(id),soloFinal:Boolean(row.soloFinal),partnerId:pair?.members.find(member => member !== id) || null};
    });
  }

  function exhibitMapping(data,id) {
    const completed = asRecord(data.profiles[id]?.completed);
    const discoveries = Object.fromEntries(bossStages.filter(stage => completed[stage] === true).map(stage => [stage,true]));
    if (currentPair(data,id)?.found[id] === true) discoveries.cavern = true;
    return discoveries;
  }

  function exhibits(id = profileId) {
    return validId(id) && (preview || id===profileId) ? exhibitMapping(ledgerSnapshot(),id) : {};
  }

  function state() {
    const data = ledgerSnapshot();
    const row = player(data,profileId);
    const pair = currentPair(data);
    return {amber:row.amber,crystals:row.crystals,completed:row.completed,soloFinal:Boolean(row.soloFinal),
      duoFinal:Boolean(row.duoFinal),partnerId:pair?.members.find(id => id !== profileId) || null,pair,discoveries:exhibitMapping(data,profileId),
      owned:[...products.filter(owns).map(product=>product.id),...(typeof M !== 'undefined' && M.own?.[mamont] ? [mamont] : [])],
      purchased:row.purchased};
  }

  function registerProfile() {
    if (!preview) return Promise.resolve(success(''));
    if (Object.hasOwn(ledgerSnapshot().profiles,profileId)) return Promise.resolve(success(''));
    return change(() => success(''));
  }

  function canPlay(id, options = {}, data = ledgerSnapshot()) {
    const stage = stageFor(id);
    if (!stage) return fail('Этап экспедиции не найден.');
    const row = player(data,profileId);
    const {pairId,partnerId} = options;
    if (pairId || partnerId) {
      if (!preview) return fail('Совместный финал доступен в отдельном тесте.');
      const pair = currentPair(data);
      if (!pair || pair.status !== 'ready' || pair.id !== pairId || !partnerId || partnerId === profileId ||
          !pair.members.includes(partnerId) || id !== finalStage || !row.soloFinal || !data.profiles[partnerId]?.soloFinal) {
        return fail('Сначала оба победите тирана в одиночку и подтвердите совместный бой.');
      }
      return success('Совместная экспедиция готова.');
    }
    const previous = availableStages()[availableStages().indexOf(stage) - 1];
    return previous && !row.completed[previous.id] ? fail('Сначала пройди «'+previous.name+'».') : success('Этап открыт.');
  }

  function stagePayout(row,stage,runId,paired) {
    const first = !row.completed[stage.id];
    const amber = first ? stage.amber : stage.repeatAmber;
    const crystals = first ? count(stage.crystal) : 0;
    row.amber += count(amber);
    row.crystals += crystals;
    row.completed[stage.id] = true;
    row.runs[runId] = stage.id;
    if (stage.id === finalStage) {
      if (paired) row.duoFinal = true;
      else row.soloFinal = true;
    }
    const result = {id:stage.id,runId,amber:count(amber),crystals,first,paired};
    row.lastResult = result;
    return result;
  }

  function recordWin({id,runId,pairId,partnerId} = {}) {
    if (typeof runId !== 'string' || !/^[a-z0-9_-]{8,80}$/i.test(runId)) return Promise.resolve(fail('Результат боя неизвестен.'));
    return change((data,row) => {
      if (Object.hasOwn(row.runs,runId)) return fail('Награда за этот бой уже зачислена.');
      const available = canPlay(id,{pairId,partnerId},data);
      if (!available.ok) return available;
      const stage = stageFor(id);
      const paired = Boolean(pairId);
      if (paired) {
        const pair = currentPair(data);
        const other = player(data,partnerId);
        if (Object.hasOwn(other.runs,runId)) return fail('Награда за этот бой уже зачислена.');
        stagePayout(other,stage,runId,true);
        pair.status = 'won';
        pair.wonAt = Date.now();
      }
      const result = stagePayout(row,stage,runId,paired);
      const message = 'Победа · +' + result.amber + ' янтаря' + (result.crystals ? ' · +' + result.crystals + ' кристалл' : '');
      return success(message,{...result,award:result,openCave:paired});
    });
  }

  function pendingResult() {
    return ledgerSnapshot().profiles[profileId]?.lastResult || null;
  }

  function canBuy(id, row = state()) {
    const product = products.find(item => item.id === id);
    if (!product) return fail('Награда не найдена.');
    if (row.purchased[id] || owns(product)) return fail('Уже в коллекции.');
    if (product.stage && !row.completed[product.stage]) {
      const stage = stageFor(product.stage);
      return fail('Победи в финале зоны «'+(stage?.zoneName || product.stage)+'».');
    }
    if (row.amber < product.amber) return fail('Не хватает '+(product.amber-row.amber)+' янтаря.');
    if (row.crystals < product.crystals) return fail('Не хватает кристаллов: '+(product.crystals-row.crystals)+'.');
    return success('Можно разблокировать.');
  }

  function buy(id) {
    return change((data,row) => {
      const available = canBuy(id,row);
      if (!available.ok) return available;
      const product = products.find(item => item.id === id);
      if (product.unit && (typeof TY === 'undefined' || !TY[product.unit])) return fail('Верити ещё загружается.');
      row.amber -= product.amber;
      row.crystals -= product.crystals;
      row.purchased[id] = true;
      return success('Получено: '+product.name+'.',{product});
    }).then(applyAfterSuccess);
  }

  function invite(invitee) {
    if (!preview) return Promise.resolve(fail('Совместный финал доступен в отдельном тесте.'));
    return change((data,row) => {
      const other = validId(invitee) && invitee !== profileId ? data.profiles[invitee] : null;
      if (!row.soloFinal || !other?.soloFinal) return fail('Сначала оба победите Первобытного тирекса в одиночку.');
      if (row.duoFinal || other.duoFinal) return fail('Совместный финал и пещера уже открыты.');
      if (currentPair(data) || currentPair(data,invitee)) return fail('Сначала закончи текущее приглашение.');
      const id = globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const pair = {id,members:[profileId,invitee],status:'invited',found:record(),funded:record(),claimed:record(),readyAt:null};
      data.pairs[id] = pair;
      row.pairId = id;
      other.pairId = id;
      return success('Приглашение отправлено.',{pair});
    });
  }

  function respondInvite(accepted) {
    return change((data) => {
      const pair = currentPair(data);
      const pending = pair?.status === 'invited';
      if (!pair || !(pending || pair.status === 'ready' && !accepted)) return fail('Приглашение больше не действует.');
      if (accepted && pair.members[1] !== profileId) return fail('Подтвердить приглашение должен второй игрок.');
      if (accepted) {
        pair.status = 'ready';
        return success('Пара готова. Откройте совместный финал.',{pair});
      }
      for (const member of pair.members) delete data.profiles[member].pairId;
      delete data.pairs[pair.id];
      return success('Приглашение отменено.');
    });
  }

  function discover() {
    return change(data => {
      const pair = currentPair(data);
      if (!pair || !['won','thawing'].includes(pair.status)) return fail('Пещера откроется после совместной победы.');
      if (pair.found[profileId]) return fail('Мамонт уже найден.');
      pair.found[profileId] = true;
      return success('Ты нашёл древнего мамонта!');
    });
  }

  function startThaw() {
    return change((data,row) => {
      const pair = currentPair(data);
      if (!pair?.found?.[profileId]) return fail('Сначала найди мамонта в пещере.');
      if (pair.funded[profileId]) return fail('Твоя доля уже внесена.');
      if (row.amber < THAW_COST) return fail('Не хватает '+(THAW_COST-row.amber)+' янтаря для твоей доли.');
      row.amber -= THAW_COST;
      pair.funded[profileId] = true;
      if (pair.members.every(id => pair.funded[id])) {
        pair.status = 'thawing';
        pair.readyAt = Date.now() + THAW_DURATION;
        return success('Янтарь объединён. Разморозка началась и займёт 10 часов.',{readyAt:pair.readyAt});
      }
      return success('Твоя доля внесена. Осталось дождаться вклада напарника.');
    });
  }

  function cancelFunding() {
    return change((data,row) => {
      const pair = currentPair(data);
      if (!pair?.funded?.[profileId] || pair.readyAt) return fail('Возврат доли сейчас недоступен.');
      delete pair.funded[profileId];
      row.amber += THAW_COST;
      return success('Твои '+THAW_COST+' янтаря возвращены.');
    });
  }

  function claim() {
    return change(data => {
      const pair = currentPair(data);
      if (!pair?.readyAt || Date.now() < pair.readyAt) return fail('Мамонт ещё размораживается.');
      if (pair.claimed[profileId]) return fail('Ancient Mamontity уже получен.');
      if (typeof TY === 'undefined' || !TY[mamont]) return fail('Ancient Mamontity ещё загружается.');
      pair.claimed[profileId] = true;
      return success('Ancient Mamontity · Relic в коллекции!',{unit:mamont});
    }).then(applyAfterSuccess);
  }

  function scheduleThaw() {
    clearTimeout(thawTimer);
    const pair = currentPair(ledgerSnapshot());
    if (pair?.readyAt && !pair.claimed[profileId] && pair.readyAt > Date.now()) {
      thawTimer = setTimeout(notify,pair.readyAt-Date.now()+30);
    }
  }

  function mergeRewards(profile,stored) {
    if (!preview || !stored || stored.accountRevision !== profile.accountRevision) return false;
    const storedReceipts = asRecord(stored.iceExpeditionApplied);
    const receipts = record(profile.iceExpeditionApplied);
    const knownRewards = [...products,{id:mamont,unit:mamont}];
    const pending = knownRewards.filter(product => storedReceipts[product.id] === true && !receipts[product.id]);
    if (!pending.length) return false;
    profile.own = {...profile.own};
    profile.cos = {...asRecord(profile.cos),own:{...asRecord(profile.cos?.own)}};
    for (const product of pending) {
      receipts[product.id] = true;
      if (product.unit) {
        if (stored.own?.[product.unit]) profile.own[product.unit] ||= stored.own[product.unit];
      } else {
        const key = product.type + product.cosmetic;
        if (stored.cos?.own?.[key]) profile.cos.own[key] ||= stored.cos.own[key];
      }
    }
    profile.iceExpeditionApplied = receipts;
    return true;
  }

  function syncRewards() {
    return locked(rewardLock, () => {
      if (!preview || typeof M === 'undefined' || typeof save !== 'function' || window.VerityTester?.isSimulating()) return success('');
      const data = ledgerSnapshot();
      const row = player(data,profileId);
      const toApply = products.filter(product => row.purchased[product.id] && (!product.unit || TY[product.unit]));
      if (currentPair(data)?.claimed?.[profileId]) toApply.push({id:mamont,unit:mamont});
      const stored = JSON.parse(localStorage.getItem(winterPreviewKey('vtd')) || 'null');
      mergeRewards(M,stored);
      const receipts = record(M.iceExpeditionApplied);
      const pending = toApply.filter(product => !receipts[product.id]);
      if (!pending.length) return success('');
      const restore = {own:M.own,cos:M.cos,iceExpeditionApplied:M.iceExpeditionApplied};
      M.own = {...M.own};
      M.cos = {...asRecord(M.cos),own:{...asRecord(M.cos?.own)}};
      for (const product of pending) {
        if (product.unit && !TY[product.unit]) continue;
        if (product.unit) M.own[product.unit] ||= 1;
        else M.cos.own[product.type + product.cosmetic] ||= 1;
        receipts[product.id] = true;
      }
      M.iceExpeditionApplied = receipts;
      if (save()) return success('');
      for (const [key,value] of Object.entries(restore)) {
        if (value === undefined) delete M[key];
        else M[key] = value;
      }
      return fail('Награда сохранена в экспедиции. Обнови страницу для синхронизации коллекции.');
    });
  }

  async function applyAfterSuccess(result) {
    if (!preview || !result.ok) return result;
    const applied = await syncRewards();
    if (applied.ok) notify();
    return applied.ok ? result : {...result,message:applied.message,pending:true};
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  window.IceExpeditionsProgress = {profileId,profileURL,products,unitNotes,THAW_COST,THAW_DURATION,state,canPlay,recordWin,canBuy,buy,
    registerProfile,profiles,exhibits,pendingResult,invite,respondInvite,discover,startThaw,cancelFunding,claim,syncRewards,subscribe,mergeRewards,conflicts};
  function refreshFromStorage() {
    void readSavedLedger().then(data => {
      if (!remember(data)) return;
      notify();
      return syncRewards().then(result => { if (result.ok) notify(); });
    },() => {});
  }

  if (preview) {
    channel?.addEventListener('message',refreshFromStorage);
    window.addEventListener('focus',refreshFromStorage);
    window.addEventListener('storage',event => {
      if (event.key === winterPreviewKey('vtd') && event.newValue) {
        try {
          if (mergeRewards(M,JSON.parse(event.newValue))) notify();
        } catch {}
        return;
      }
      if (event.key === ledgerKey) refreshFromStorage();
    });
  }
  document.addEventListener('DOMContentLoaded',() => {
    if (typeof COS !== 'undefined' && !COS.tw.some(item => item[0] === 'ice_lantern')) {
      COS.tw.push(['ice_lantern','Ледяное свечение башен',null,'#97e6ff']);
    }
    if (preview) void registerProfile().then(readSavedLedger).then(data => {
      remember(data);
      return syncRewards();
    },() => {}).then(() => notify());
  },{once:true});
})();

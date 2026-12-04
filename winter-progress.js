(() => {
  'use strict';

  const preview = window.WINTER_PREVIEW === true;
  const profileId = /^[a-z0-9_-]{1,24}$/.test(window.WINTER_PREVIEW_PROFILE || '') ?
    window.WINTER_PREVIEW_PROFILE : 'pilot';
  const chapterKey = 'svtd-winter-2026-preview-chapter';
  const communityKey = 'svtd-winter-2026-preview-community';
  const rewardLock = 'sprunki-verity-rewards';
  const schedule = {
    winter: Date.parse('2026-12-01T00:00:00+03:00'),
    holiday: Date.parse('2026-12-14T00:00:00+03:00'),
    end: Date.parse('2027-01-11T00:00:00+03:00')
  };
  const dates = {winter: '1–13 декабря', holiday: '14 декабря — 10 января'};
  // Minutes from the last half-hour of the ice chapter. The whole programme uses the same deadline as the holiday.
  const openingCues = [
    {minute: 0, id: 'welcome'},
    {minute: 3, id: 'gifts'},
    {minute: 12, id: 'cave'},
    {minute: 25, id: 'finale'}
  ];

  function opening(now = Date.now()) {
    const endsAt = schedule.holiday;
    const startsAt = endsAt - 30 * 60000;
    if (now < startsAt) return {phase:'before', cue:null, startsAt, endsAt, nextAt:startsAt};
    if (now >= schedule.end) return {phase:'closed', cue:null, startsAt, endsAt, nextAt:null};
    if (now >= endsAt) return {phase:'replay', cue:null, startsAt, endsAt, nextAt:schedule.end};
    const elapsed = (now - startsAt) / 60000;
    const next = openingCues.findIndex(cue => cue.minute > elapsed);
    const current = next === -1 ? openingCues.length - 1 : next - 1;
    const nextAt = next === -1 ? endsAt : startsAt + openingCues[next].minute * 60000;
    return {phase:'live', cue:openingCues[current].id, startsAt, endsAt, nextAt};
  }
  const campaign = {
    winter: {easy: 6, medium: 10, hard: 15, insane: 30},
    holiday: {easy: 4, medium: 6, hard: 9, insane: 18}
  };
  const giftLimit = 3;
  const snowBonus = .25;
  const stations = [
    {name: 'Палатка исследователя', description: 'Первая экспедиция к замёрзшему озеру.'},
    {name: 'Ледяная мастерская', description: 'Здесь восстанавливают находки из древнего льда.'},
    {name: 'Лаборатория', description: 'Отпечатки внутри льда впервые подают признаки жизни.'},
    {name: 'Криогенный центр', description: 'Защищённый зал для аномального льда.'},
    {name: 'Центр экспедиций', description: 'Последний спуск к первобытному кристаллу.'}
  ];
  const artifacts = [
    {id: 'coin', name: 'Замороженная монета', rarity: 'Common', kind: 'Обычный лёд', level: 1,
      cost: 6, reward: '80 монет', label: '80 🪙', description: 'На монете выбит силуэт старой Веритии.', coins: 80},
    {id: 'crown', name: 'Древняя корона', rarity: 'Rare', kind: 'Древний лёд', level: 2,
      cost: 7, reward: 'Титул «Археолог Веритии»', label: 'Титул', description: 'Корону носил хранитель подземного города.',
      title: ['archaeologist', 'Археолог Веритии']},
    {id: 'staff', name: 'Осколок ледяного посоха', rarity: 'Epic', kind: 'Древний лёд', level: 3,
      cost: 9, reward: 'Frostity', label: 'Frostity · Epic', description: 'Тонкое эхо зовёт первого ледяного Верити.',
      unit: 'frostity'},
    {id: 'machine', name: 'Неизвестный механизм', rarity: 'Legendary', kind: 'Аномальный лёд', level: 4,
      cost: 12, reward: 'Цвет ника «Северное сияние»', label: 'Цвет ника', description: 'Механизм отвечает на свет от станции.',
      cosmetic: 'winter_glow'},
    {id: 'heart', name: 'Сердце зимы', rarity: 'Mythic', kind: 'Аномальный лёд', level: 4,
      cost: 16, reward: 'Glacierity', label: 'Glacierity · Legendary', description: 'Внутренний свет пробуждает стража ледяного поля.',
      unit: 'glacierity'},
    {id: 'crystal', name: 'Первый кристалл Веритии', rarity: 'Secret', kind: 'Первобытный лёд', level: 5,
      cost: 20, reward: 'Ancient Frost Lord', label: 'Ancient Frost Lord · Mythic',
      description: 'Под слоем льда прячется золотая звезда. Её свет пробуждает древнего хранителя.',
      unit: 'ancientfrostlord'}
  ];
  const gifts = [
    {id: 'coin-pouch', name: 'Мешочек монет', cost: 4, reward: '160 монет', label: '160 🪙', coins: 160,
      description: 'Содержимое видно до покупки.'},
    {id: 'star-frame', name: 'Звёздная рамка', cost: 8, reward: 'Новогодняя рамка профиля', label: 'Рамка',
      cosmetic: 'winter_star', description: 'Оформление доступно в разделе «Магазин → Косметика».'},
    {id: 'ice-parcel', name: 'Ледяная посылка', cost: 12, reward: '6 ледяных осколков и 2 гема', label: '6 ❄ · 2 💎',
      shards: 6, gems: 2, description: 'Осколки можно потратить в архиве экспедиций.'},
    {id: 'frost-parcel', name: 'Подарок хранителя', cost: 16, reward: 'Frostity и титул «Хранитель звезды»', label: 'Frostity · Титул',
      unit: 'frostity', title: ['star-keeper', 'Хранитель звезды'],
      description: 'Если Frostity уже в коллекции, ты получишь титул.'}
  ];
  const treeLevels = [
    {name: 'Праздничная площадь', threshold: 0},
    {name: 'Гирлянды', threshold: 8},
    {name: 'Огоньки мастерской', threshold: 20},
    {name: 'Сияние звезды', threshold: 36},
    {name: 'Великий праздник', threshold: 60}
  ];
  const milestones = [
    {id: 'spark', name: 'Первый огонёк', threshold: 5, label: 'Титул «Друг праздника»',
      title: ['holiday-friend', 'Друг праздника']},
    {id: 'lanterns', name: 'Тёплый свет', threshold: 14, label: '2 💎', gems: 2},
    {id: 'promise', name: 'Обещание звезды', threshold: 28, label: 'Титул «Чудо Веритии»',
      title: ['verity-miracle', 'Чудо Веритии']}
  ];
  const cosmetics = {
    winter_glow: {type: 'nc', name: 'Северное сияние', color: '#9ee9ff'},
    winter_star: {type: 'fr', name: 'Звёздная рамка', color: '#f2bf60'}
  };
  const fail = message => ({ok: false, message});
  const success = (message, award) => ({ok: true, message, award});
  const keyOk = id => typeof id === 'string' && /^[a-z0-9_-]{1,24}$/.test(id);
  const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const asRecord = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const copyKeys = value => Object.assign(Object.create(null), asRecord(value));

  function calendarChapter(now = Date.now()) {
    if (now >= schedule.winter && now < schedule.holiday) return 'winter';
    if (now >= schedule.holiday && now < schedule.end) return 'holiday';
    return 'closed';
  }

  function chapter() {
    if (!preview) return calendarChapter();
    let selected;
    try { selected = sessionStorage.getItem(chapterKey); } catch {}
    if (selected === 'calendar') return calendarChapter();
    return selected === 'holiday' ? 'holiday' : 'winter';
  }

  function announce() {
    window.dispatchEvent(new CustomEvent('winterchange'));
  }

  function setPreviewChapter(selected) {
    if (!preview || !['winter', 'holiday', 'calendar'].includes(selected)) return false;
    try { sessionStorage.setItem(chapterKey, selected); }
    catch { return false; }
    announce();
    void collectGifts();
    return true;
  }

  function readState(profile = M) {
    const raw = asRecord(profile.winter);
    return {
      shards: integer(raw.shards), totalShards: integer(raw.totalShards),
      energy: integer(raw.energy), totalEnergy: integer(raw.totalEnergy),
      artifacts: {...asRecord(raw.artifacts)}, crafted: {...asRecord(raw.crafted)},
      titles: {...asRecord(raw.titles)}, cosmetics: {...asRecord(raw.cosmetics)},
      victories: copyKeys(raw.victories), claimedGifts: copyKeys(raw.claimedGifts),
      personal: {...asRecord(raw.personal)}, intro: {...asRecord(raw.intro)},
      ...(raw.lantern ? {lantern: {...asRecord(raw.lantern)}} : {})
    };
  }

  function stationLevel(state) {
    const found = artifacts.filter(item => state.artifacts?.[item.id]).length;
    if (found >= 5) return 5;
    if (found >= 3) return 4;
    return found + 1;
  }

  function readCommunity() {
    let raw;
    try { raw = JSON.parse(localStorage.getItem(communityKey)); } catch {}
    return {
      profiles: copyKeys(raw?.profiles),
      deliveries: Array.isArray(raw?.deliveries) ? raw.deliveries : []
    };
  }

  function changeCommunity(change) {
    const update = () => {
      const data = readCommunity();
      const result = change(data);
      if (result.ok) localStorage.setItem(communityKey, JSON.stringify(data));
      return result;
    };
    return runLocked(communityKey, update);
  }

  function runLocked(name, update) {
    const guarded = () => {
      try { return update(); }
      catch { return fail('Не удалось сохранить. Попробуй ещё раз.'); }
    };
    return navigator.locks ? navigator.locks.request(name, guarded).catch(() => fail('Сохранение занято.')) :
      Promise.resolve(guarded());
  }

  function profileName(id) {
    if (id === 'pilot') return 'Исследователь';
    if (id === 'friend') return 'Друг';
    return id;
  }

  function profileURL(id) {
    if (!preview || !keyOk(id)) return '';
    const url = new URL(location.href);
    url.searchParams.set('profile', id);
    return url.href;
  }

  function listProfiles() {
    if (!preview) return [];
    const data = readCommunity();
    for (const id of [profileId, 'friend', 'pilot']) data.profiles[id] ||= {};
    return Object.entries(data.profiles).filter(([id]) => keyOk(id)).map(([id, row]) => {
      const progress = asRecord(row);
      return {id, name: profileName(id), level: stationLevel(progress), energy: integer(progress.energy),
        artifacts: Object.fromEntries(artifacts.filter(item => progress.artifacts?.[item.id] === true).map(item => [item.id, true]))};
    });
  }

  function publishMuseum() {
    if (!preview) return Promise.resolve();
    const local = readState();
    return changeCommunity(data => {
      const current = asRecord(data.profiles[profileId]);
      const next = {energy: Math.max(integer(current.energy), local.totalEnergy),
        artifacts: {...asRecord(current.artifacts), ...local.artifacts}};
      if (JSON.stringify(current) === JSON.stringify(next)) return fail('');
      data.profiles[profileId] = next;
      return success('');
    });
  }

  function getState() {
    const state = readState();
    const currentChapter = chapter();
    const community = preview ? readCommunity() : {profiles: {}, deliveries: []};
    const shared = Object.entries(community.profiles).reduce((total, [id, row]) =>
      total + (id !== profileId && keyOk(id) ? integer(row?.energy) : 0), state.totalEnergy);
    const treeLevel = treeLevels.filter(level => shared >= level.threshold).length;
    const next = treeLevels[Math.min(treeLevel, treeLevels.length - 1)];
    return {...state, level: stationLevel(state), treeLevel, treeTotal: shared, treeTarget: next.threshold,
      sent: community.deliveries.filter(gift => gift?.from === profileId).length,
      received: Object.keys(state.claimedGifts).length, giftLimit, dates, snowBonus,
      earnedByMode: {...campaign[currentChapter]},
      snowEarnedByMode: Object.fromEntries(Object.keys(campaign[currentChapter] || {}).map(mode =>
        [mode, awardFor(mode, 'snow', currentChapter)]))};
  }

  function conflicts(current, previous) {
    return JSON.stringify(current?.winter ?? null) !== JSON.stringify(previous?.winter ?? null);
  }

  function changeSeason(change) {
    return runLocked(rewardLock, () => {
      const previous = {winter: M.winter, bank: M.bank, gem: M.gem, own: M.own, cos: M.cos};
      const state = readState();
      M.own = {...M.own};
      M.cos = {...asRecord(M.cos), own: {...asRecord(M.cos?.own)}};
      let committed = false;
      try {
        const result = change(state);
        if (result.ok) {
          M.winter = state;
          committed = save();
          if (committed) return result;
          return fail('Другая вкладка или сохранение обновились. Обнови страницу и попробуй ещё раз.');
        }
        return result;
      } finally {
        if (!committed) restore(previous);
      }
    }).then(async result => {
      if (result.ok) {
        await publishMuseum();
        announce();
      }
      return result;
    });
  }

  function restore(previous) {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete M[key];
      else M[key] = value;
    }
  }

  // Use the same lock, save conflict checks and rollback for the purchase and its collectible.
  function changeLantern(update) {
    return changeSeason(state => {
      const event = {...asRecord(state.lantern)};
      const result = update(event, M.own);
      if (result.ok) state.lantern = event;
      return result;
    });
  }

  function grant(state, reward) {
    if (reward.coins) M.bank = integer(M.bank) + reward.coins;
    if (reward.gems) M.gem = integer(M.gem) + reward.gems;
    if (reward.shards) {
      state.shards += reward.shards;
      state.totalShards += reward.shards;
    }
    if (reward.unit && TY[reward.unit]) M.own[reward.unit] ||= 1;
    if (reward.title) state.titles[reward.title[0]] = reward.title[1];
    if (reward.cosmetic) {
      state.cosmetics[reward.cosmetic] = true;
      const {type} = cosmetics[reward.cosmetic];
      M.cos.own[type + reward.cosmetic] = 1;
    }
  }

  function awardFor(mode, map, stage = chapter()) {
    const base = campaign[stage]?.[mode] || 0;
    return map === 'snow' ? Math.floor(base * (1 + snowBonus) + .5) : base;
  }

  function recordVictory({id, mode, map, chapter: started = chapter()}) {
    const award = awardFor(mode, map, started);
    if (typeof id !== 'string' || !/^[a-z0-9_-]{8,80}$/i.test(id) || !award || (!preview && Date.now() >= schedule.end)) {
      return Promise.resolve(fail(''));
    }
    return changeSeason(state => {
      if (Object.hasOwn(state.victories, id)) return fail('');
      state.victories[id] = true;
      if (started === 'winter') {
        state.shards += award;
        state.totalShards += award;
        return success('Экспедиция · +' + award + ' ❄', award);
      }
      state.energy += award;
      state.totalEnergy += award;
      for (const reward of milestones) {
        if (state.totalEnergy < reward.threshold || state.personal[reward.id]) continue;
        grant(state, reward);
        state.personal[reward.id] = true;
      }
      return success('Праздник · +' + award + ' ✨', award);
    });
  }

  function research(id) {
    return changeSeason(state => {
      if (chapter() === 'closed' && Date.now() < schedule.winter) return fail('Экспедиции ещё не открыты.');
      const item = artifacts.find(entry => entry.id === id);
      if (!item) return fail('Находка неизвестна.');
      if (state.artifacts[id]) return fail('Артефакт уже в музее.');
      if (stationLevel(state) < item.level) return fail('Сначала собери находки предыдущего уровня.');
      if (state.shards < item.cost) return fail('Не хватает ' + (item.cost - state.shards) + ' осколков.');
      state.shards -= item.cost;
      state.artifacts[id] = true;
      grant(state, item);
      return success(item.name + ' в музее. Награда · ' + item.reward, item);
    });
  }

  function craft(id) {
    return changeSeason(state => {
      if (chapter() !== 'holiday') return fail('Мастерская сейчас закрыта.');
      const item = gifts.find(entry => entry.id === id);
      if (!item) return fail('Рецепт неизвестен.');
      if (state.crafted[id]) return fail('Подарок уже создан.');
      if (state.energy < item.cost) return fail('Не хватает ' + (item.cost - state.energy) + ' энергии.');
      state.energy -= item.cost;
      state.crafted[id] = true;
      grant(state, item);
      return success('Подарок готов · ' + item.reward, item);
    });
  }

  function giftAvailability(recipient, data = readCommunity()) {
    if (!preview || chapter() !== 'holiday') return fail('Подарки открыты в праздничной главе теста.');
    if (!keyOk(recipient) || recipient === profileId) return fail('Выбери профиль друга.');
    if (recipient !== 'pilot' && recipient !== 'friend' && !Object.hasOwn(data.profiles, recipient)) return fail('Профиль не найден.');
    const sent = data.deliveries.filter(delivery => delivery?.from === profileId);
    if (sent.some(delivery => delivery.to === recipient)) return fail('Ты уже отправил подарок этому другу.');
    if (sent.length >= giftLimit) return fail('Лимит отправки на эту главу исчерпан.');
    if (data.deliveries.filter(delivery => delivery?.to === recipient).length >= giftLimit) {
      return fail('Друг уже получил максимум подарков на эту главу.');
    }
    return {ok: true, message: ''};
  }

  function sendGift(recipient) {
    return changeCommunity(data => {
      const available = giftAvailability(recipient, data);
      if (!available.ok) return available;
      data.deliveries.push({from: profileId, to: recipient});
      return success('Подарок отправлен · 2 праздничной энергии');
    }).then(result => {
      if (result.ok) announce();
      return result;
    });
  }

  function collectGifts() {
    if (!preview || chapter() !== 'holiday') return Promise.resolve(fail(''));
    const incoming = readCommunity().deliveries.filter(gift => gift?.to === profileId && keyOk(gift.from));
    const claim = readState().claimedGifts;
    if (!incoming.some(gift => !Object.hasOwn(claim, gift.from))) return Promise.resolve(fail(''));
    return changeSeason(state => {
      let received = 0;
      for (const gift of incoming.slice(0, giftLimit)) {
        if (Object.hasOwn(state.claimedGifts, gift.from)) continue;
        state.claimedGifts[gift.from] = true;
        received++;
      }
      if (!received) return fail('');
      state.energy += 2 * received;
      return success('Подарки друзей · +' + (2 * received) + ' ✨', received);
    });
  }

  function partyOpen() {
    return chapter() === 'holiday' || opening().phase === 'live';
  }

  function qualifyParty() {
    return changeSeason(state => {
      if (!partyOpen()) return fail('Вечеринка сейчас закрыта.');
      if (state.titles['party-spark']) return fail('Титул «Искра праздника» уже открыт.');
      state.personal['party-spark-ready'] = true;
      return success('Огонёк сохранён. Забери титул у ёлки.');
    });
  }

  function partyReward() {
    return changeSeason(state => {
      if (!partyOpen()) return fail('Вечеринка сейчас закрыта.');
      if (state.titles['party-spark']) return fail('Титул «Искра праздника» уже открыт.');
      if (!state.personal['party-spark-ready']) return fail('Поймай пять подарков за раунд или зажги руны в пещере.');
      grant(state, {title: ['party-spark', 'Искра праздника']});
      delete state.personal['party-spark-ready'];
      return success('Получен титул «Искра праздника».');
    });
  }

  function markIntro(stage) {
    if (stage !== 'winter' && stage !== 'holiday') return Promise.resolve(fail(''));
    return changeSeason(state => {
      if (state.intro[stage]) return fail('');
      state.intro[stage] = true;
      return success('');
    });
  }

  const portal = window.WinterProgress = {chapter, calendarChapter, opening, preview, setPreviewChapter, getState, recordVictory, awardFor,
    research, craft, sendGift, giftAvailability, collectGifts, qualifyParty, partyReward, markIntro, changeLantern, conflicts, artifacts, stations, gifts,
    treeLevels, milestones, schedule, dates, profileId, profileURL, listProfiles};

  window.addEventListener('storage', event => {
    if (event.key === communityKey) {
      announce();
      void portal.collectGifts();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    for (const [id, cosmetic] of Object.entries(cosmetics)) {
      if (typeof COS !== 'undefined' && !COS[cosmetic.type].some(row => row[0] === id)) {
        COS[cosmetic.type].push([id, cosmetic.name, null, cosmetic.color]);
      }
    }
    void publishMuseum();
    void portal.collectGifts();
    let active = chapter();
    window.setInterval(() => {
      const current = chapter();
      if (active === current) return;
      active = current;
      announce();
      void collectGifts();
    }, 30000);
  }, {once: true});
})();

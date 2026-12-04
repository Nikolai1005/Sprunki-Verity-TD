(() => {
  'use strict';

  const HOUSES = ['Дом пекаря', 'Лесной дом', 'Дом часовщика'];
  const RECRUITS = {
    verity: 'Частые выстрелы',
    lovity: 'Замедляет и ускоряет напарника',
    cruelity: 'Сильный четвёртый удар',
    pumpkinity: 'Поджигает цель',
    simonity: 'Сигнал задевает соседей'
  };
  const COOKIE = '🍪';
  const score = {
    sleigh:{data:'lantern-sleigh.mp3', volume:.48},
    house:{data:'lantern-house.mp3', volume:.49},
    boss:{data:'lantern-boss.mp3', volume:.50}
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let dialog, canvas, stage, header, wallet, clock, body, notice, host, rainButton, standings, rows, shopLink;
  let session, rehearsal, view, squad = [], offers = [], house = 0, lastPhase, lastFocus;
  let battle, combatHud, healButton, healthLow, joystick, joystickTip, pointer = null, attackTimer = 0;
  let clockTimer = 0, artFrame = 0, artStart = 0, scene = 'sleigh', sceneOptions = {};
  let activeRain, rainTimer = 0, hostTimer = 0, busy = false, writing = false, serial = 0, expiryPending = false;
  let lastBoardRead = 0, boardQuery = 0, boardStatus, trainingRain;
  let musicButton, musicEnabled = true;

  function music() {
    if (!dialog?.open || !musicEnabled || view === 'end') return null;
    if (house === 3 && (view === 'squad' || view === 'battle')) return score.boss;
    if (view === 'battle' || view === 'flight') return score.house;
    return score.sleigh;
  }

  function refreshMusicButton() {
    const available = !!(SND && M.set?.mus && VOL > 0);
    musicButton.disabled = !available;
    const enabled = available && musicEnabled;
    musicButton.setAttribute('aria-pressed', String(enabled));
    musicButton.textContent = enabled ? '♫ Музыка вкл.' : '♫ Музыка выкл.';
    musicButton.title = available ? 'Музыка Базы Фонаря' : 'Звук и музыку можно включить в настройках игры';
  }

  function playCue(cue) {
    if (!dialog?.open || document.hidden || !SND || VOL <= 0) return;
    if (cue === 'danger') {
      tone(880,.13,'sine',.14,550);
      tone(660,.17,'triangle',.11,440,.17);
    } else if (cue === 'wave' || cue === 'reinforcements') {
      const pitch = cue === 'wave' ? 392 : 196;
      tone(pitch,.09,'triangle',.1);
      tone(pitch*1.5,.15,'triangle',.1,0,.1);
    } else if (cue === 'gift' || cue === 'victory') {
      const notes = cue === 'gift' ? [587.33,739.99,880] : [392,493.88,587.33,783.99];
      notes.forEach((pitch,i) => tone(pitch,.2,'sine',.085,0,i*.08));
    }
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(action, text, cls = '') {
    const control = el('button', cls, text);
    control.type = 'button';
    control.dataset.lantern = action;
    return control;
  }

  function labels(title, description) {
    const heading = el('h2', '', title);
    heading.id = 'lantern-heading';
    heading.tabIndex = -1;
    body.append(heading);
    if (description) body.append(el('p', 'ln-copy', description));
  }

  function actions(...buttons) {
    const row = el('div', 'ln-actions');
    row.append(...buttons);
    body.append(row);
  }

  function resetInput() {
    if (pointer !== null && joystick?.hasPointerCapture(pointer)) joystick.releasePointerCapture(pointer);
    pointer = null;
    battle?.input(0, 0);
    if (joystickTip) joystickTip.style.transform = '';
    clearInterval(attackTimer);
    attackTimer = 0;
  }

  function stopBattle() {
    resetInput();
    battle?.stop();
    battle = null;
    joystick = null;
    joystickTip = null;
    combatHud = null; healButton = null; healthLow = false;
  }

  function art(stamp) {
    if (!dialog.open || view === 'battle' || document.hidden) { artFrame = 0; return; }
    window.LanternArt?.draw(canvas, scene, reduced.matches ? 1 : (stamp - artStart) / 1000, sceneOptions);
    artFrame = reduced.matches ? 0 : requestAnimationFrame(art);
  }

  function setScene(name, options = {}) {
    cancelAnimationFrame(artFrame);
    scene = name;
    sceneOptions = options;
    artStart = performance.now();
    artFrame = 0;
    if (dialog.open && view !== 'battle') art(artStart);
  }

  function availableTeam() {
    const keys = Object.keys(RECRUITS).filter(key => TY[key]);
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    return keys.slice(0, 3);
  }

  function renderSquad() {
    const cards = el('div', 'ln-team');
    for (const key of offers) {
      const choice = button('unit-' + key, '', 'ln-unit');
      choice.setAttribute('aria-pressed', String(squad.includes(key)));
      if (typeof pic === 'function') {
        const portrait = el('span', 'ln-portrait');
        portrait.innerHTML = pic(key, 1, 38);
        choice.append(portrait);
      }
      choice.append(el('b', '', TY[key].n), el('small', '', RECRUITS[key]));
      cards.append(choice);
    }
    body.append(cards);
    const start = button('fight', 'В бой · ' + squad.length + '/2', 'ln-primary');
    start.disabled = squad.length !== 2;
    actions(start, button('map', 'К саням'));
  }

  function shopItem(item, state) {
    const card = el('div', 'ln-merch');
    const words = el('div');
    if (typeof pic === 'function' && TY[item.key]) {
      const portrait = el('span', 'ln-portrait');
      portrait.innerHTML = pic(item.key, 1, 44);
      card.append(portrait);
    }
    words.append(el('b', '', item.name), el('small', '', item.description));
    card.append(words);
    const owned = state.owned.includes(item.key);
    const buy = button('buy-' + item.key, owned ? 'В коллекции' : item.price + ' ' + COOKIE, 'ln-buy');
    buy.disabled = owned || state.balance < item.price;
    buy.setAttribute('aria-label', owned ? item.name + ' в коллекции' : 'Купить ' + item.name + ' за ' + item.price + ' пряников');
    card.append(buy);
    return card;
  }

  function navigate(next, focus = true) {
    if (view === 'battle' && next !== 'battle') stopBattle();
    score.boss.volume = .50;
    view = next;
    lmTick();
    render();
    if (focus) {
      const title = body.querySelector('h2');
      title?.focus({preventScroll:true});
      dialog.scrollTop = 0;
    }
  }

  function render() {
    if (!dialog?.open || !session) return;
    const state = session.state();
    const timing = session.window();
    body.replaceChildren();
    stage.classList.toggle('ln-in-battle', view === 'battle');
    shopLink.hidden = timing.phase !== 'shop' || view === 'shop' || view === 'battle';
    wallet.textContent = COOKIE + ' ' + state.balance + ' · 🔥 ' + state.lights;
    wallet.title = 'Пряники для лавки и огни саней для лечения. Всего заработано пряников ' + state.earned;
    trainingRain.hidden = !rehearsal || timing.phase !== 'mission';
    switch (view) {
      case 'intro':
        setScene('sleigh');
        labels('Сани Админити', '«Хранители, подарки готовы! Но огни в трёх домах погасли. Выберите двух Верити, освободите дома и оставьте подарки под ёлками».');
        actions(button('map', 'Отправиться с подарками', 'ln-primary'));
        break;
      case 'map': {
        setScene('houses', {delivered:state.delivered, house:Math.min(2, state.delivered)});
        if (state.baseWon) {
          labels('База освобождена', 'Фонари снова горят. Все три дома получили подарки.');
          const controls = [];
          if (timing.phase === 'shop') controls.push(button('shop', 'В новогоднюю лавку', 'ln-primary'));
          else if (rehearsal) controls.push(button('practice-shop', 'Проверить лавку', 'ln-primary'));
          else body.append(el('p','ln-copy','Лавка откроется по отсчёту вверху.'));
          controls.push(button('board', 'Таблица игроков'));
          actions(...controls);
        } else if (state.delivered >= 3) {
          labels('Курс на Базу Фонаря', 'Все подарки на месте. Сани готовы лететь к крепости Санто-Фонаря.');
          actions(button('flight', 'Взлететь на санях', 'ln-primary'));
        } else {
          labels('Маршрут саней', 'Подарков под ёлками ' + state.delivered + ' из 3. В каждом доме три волны приспешников.');
          const map = el('ol', 'ln-route');
          HOUSES.forEach((name, i) => {
            const row = el('li');
            const control = button('house-' + i, '', 'ln-house');
            control.disabled = i !== state.delivered;
            const symbol = el('span','ln-route-order',i < state.delivered ? '✓' : String(i+1));
            const status = i < state.delivered ? 'Подарок доставлен' : i > state.delivered ? 'Дальше по маршруту' :
              state.cleared > i ? 'Положить подарок' : 'Выбрать отряд';
            control.append(symbol, el('b','',name), el('small','',status));
            row.append(control); map.append(row);
          });
          body.append(map);
        }
        break;
      }
      case 'squad':
        setScene(house === 3 ? 'base' : 'houses', {delivered:state.delivered, house});
        labels(house === 3 ? 'Отряд против Санто-Фонаря' : HOUSES[house] + ' · отряд',
          'Выбери двух Верити. На эту вылазку Админити даёт всех троих на выбор.');
        renderSquad();
        break;
      case 'battle':
        labels(house === 3 ? 'Санто-Фонарь' : HOUSES[house]);
        prepareControls();
        break;
      case 'defeat':
        setScene(house === 3 ? 'base' : 'houses', {delivered:state.delivered, house});
        labels('Отряд вернулся к саням', 'Можно выбрать другую пару Верити и повторить бой. Доставленные подарки сохранены.');
        actions(button('retry', 'Собрать отряд', 'ln-primary'), button('map', 'К саням'));
        break;
      case 'victory':
        setScene(house === 3 ? 'base' : 'gift', {house});
        labels('Волна отбита', 'Осталось подтвердить результат боя.');
        actions(button('save-win', 'Сохранить победу', 'ln-primary'));
        break;
      case 'gift':
        setScene('gift', {house, lit:false});
        labels('Подарок для дома', 'В доме тихо. Положи подарок под ёлку, чтобы зажечь огни и получить пряники.');
        actions(button('deliver', 'Положить подарок под ёлку', 'ln-primary'));
        break;
      case 'delivered':
        setScene('gift', {house, lit:true});
        labels('Ёлка зажглась', 'Огонь саней можно использовать в следующем бою для лечения. Подарков под ёлками ' + state.delivered + ' из 3.');
        actions(state.delivered === 3 ? button('flight', 'Лететь на базу', 'ln-primary') : button('map', 'К следующему дому', 'ln-primary'));
        break;
      case 'flight':
        setScene('flight', {delivered:3});
        labels('Полёт над Веритией', 'Внизу горят три окна. За снежным перевалом сани разворачиваются к крепости. «Вижу Санто-Фонаря! — кричит Админити. — Держитесь!»');
        actions(button('base', 'Высадиться у базы', 'ln-primary'));
        break;
      case 'shop':
        setScene('shop');
        labels('Новогодняя лавка', rehearsal ? 'В репетиции покупки пробные. В основную коллекцию Верити попадают за покупки в эфире.' :
          'Выбери Верити за заработанные пряники. Купленный персонаж останется в коллекции после праздника.');
        for (const item of session.shop) body.append(shopItem(item, state));
        actions(button('map', state.baseWon ? 'К саням' : 'Продолжить зачистку'));
        break;
      case 'end':
        setScene('shop');
        labels('Лавка закрылась', 'Эфир завершён. Спасибо, хранители!');
        actions(button('close', 'Закрыть'));
        break;
    }
  }

  function prepareControls() {
    combatHud = el('p', 'ln-combat-hud');
    combatHud.setAttribute('aria-live','off');
    body.append(combatHud);
    const pads = el('div','ln-pads');
    joystick = el('div','ln-stick'); joystick.setAttribute('aria-hidden','true');
    joystickTip = el('span');
    joystick.append(joystickTip);
    const hit = button('strike', 'Ударить', 'ln-strike');
    healButton = button('heal', 'Лечиться · 1 огонь', 'ln-heal');
    healthLow = false;
    healButton.disabled = true;
    pads.append(joystick, el('small','ln-keys','WASD или стрелки · пробел для удара'), hit);
    body.append(pads,healButton);
    const steer = event => {
      if (event.pointerId !== pointer) return;
      const rect = joystick.getBoundingClientRect();
      let x = (event.clientX - rect.left - rect.width / 2) / (rect.width * .42);
      let y = (event.clientY - rect.top - rect.height / 2) / (rect.height * .42);
      const length = Math.max(1, Math.hypot(x, y));
      x /= length; y /= length;
      joystickTip.style.transform = 'translate(' + x * 17 + 'px,' + y * 17 + 'px)';
      battle?.input(x, y);
    };
    joystick.addEventListener('pointerdown', event => {
      if (pointer !== null) return;
      event.preventDefault();
      pointer = event.pointerId;
      joystick.setPointerCapture(pointer);
      steer(event);
    });
    joystick.addEventListener('pointermove', steer);
    joystick.addEventListener('lostpointercapture', event => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      joystickTip.style.transform = '';
      battle?.input(0, 0);
    });
    const release = event => {
      if (event.pointerId === pointer && joystick.hasPointerCapture(pointer)) joystick.releasePointerCapture(pointer);
    };
    joystick.addEventListener('pointerup', release);
    joystick.addEventListener('pointercancel', release);
    hit.addEventListener('pointerdown', event => {
      event.preventDefault();
      hit.setPointerCapture(event.pointerId);
      battle?.attack();
      clearInterval(attackTimer);
      attackTimer = setInterval(() => battle?.attack(), 140);
    });
    hit.addEventListener('lostpointercapture', () => { clearInterval(attackTimer); attackTimer = 0; });
  }

  function updateHud(state) {
    if (view !== 'battle' || !combatHud) return;
    if (house === 3) {
      const level = state.danger ? .20 : .50;
      if (level !== score.boss.volume) {
        score.boss.volume = level;
        lmTick();
      }
    }
    const low = state.hp > 0 && state.hp < state.maxHp;
    if (healthLow !== low) {
      healthLow = low;
      healButton.disabled = !low || session.state().lights < 1;
    }
    const stats = ['Волна ' + state.wave + '/' + state.waves, '♥ ' + Math.ceil(state.hp) + '/' + state.maxHp, 'Врагов ' + state.remaining];
    if (state.bossMax > 0) stats.push('Фонарь ' + Math.ceil(state.bossHp) + '/' + state.bossMax);
    if (state.warning) stats.push(state.warning);
    const text = stats.join('  ·  ');
    if (combatHud.textContent !== text) combatHud.textContent = text;
  }

  async function operation(action, after) {
    if (busy || !session || !dialog.open) return;
    busy = true;
    writing = true;
    const current = serial;
    const currentSession = session;
    try {
      const result = await action();
      if (current !== serial || !dialog.open) return;
      notice.textContent = result?.message || '';
      if (result?.ok) {
        after?.();
        if (!rehearsal && window.LanternOnline) {
          Promise.resolve(window.LanternOnline.publish(currentSession)).then(() => readBoard()).catch(() => {});
        }
      }
    } catch {
      if (current === serial) notice.textContent = 'Не удалось сохранить результат. Попробуй ещё раз.';
    } finally {
      if (current === serial) {
        busy = false;
        writing = false;
        if (expiryPending) { expiryPending = false; tick(); }
      }
    }
  }

  function prepareSquad(id) {
    offers = availableTeam(); squad = []; house = id;
    navigate('squad');
  }

  function startBattle() {
    if (view !== 'squad' || squad.length !== 2 || !window.LanternBattle) return;
    cancelAnimationFrame(artFrame);
    navigate('battle');
    const current = serial;
    battle = window.LanternBattle.start({canvas, house, team:squad.slice(), onUpdate:updateHud, onCue:playCue,
      onWin() {
        if (current !== serial || view !== 'battle') return;
        navigate('victory');
        void saveWin();
      },
      onLose() { if (current === serial && view === 'battle') navigate('defeat'); }
    });
  }

  function saveWin() {
    return operation(() => session.win(house), () => {
      navigate(house === 3 ? 'map' : 'gift');
      if (house === 3) playCue('victory');
    });
  }

  async function readBoard() {
    if (!dialog?.open || !standings.open || !session) return;
    const identity = ++boardQuery;
    const current = serial;
    lastBoardRead = Date.now();
    try {
      const entries = rehearsal || !window.LanternOnline ?
        [{name: rehearsal ? 'Ты · репетиция' : 'Ты', score:session.state().earned}] :
        await window.LanternOnline.board(session);
      if (current !== serial || identity !== boardQuery || !dialog.open) return;
      rows.replaceChildren();
      boardStatus.textContent = rehearsal ? 'В репетиции виден только твой результат.' : (window.LanternOnline?.status(session) || '');
      for (const entry of (Array.isArray(entries) ? entries : []).slice(0, 20)) {
        const row = el('li');
        row.append(el('span','',String(entry.name)), el('b','',String(entry.score) + ' ' + COOKIE));
        rows.append(row);
      }
      if (!rows.children.length && !boardStatus.textContent) rows.append(el('li','','Пока нет доставок.'));
    } catch {
      if (current === serial && identity === boardQuery) rows.replaceChildren(el('li','','Таблица временно недоступна.'));
    }
  }

  function tick() {
    clearTimeout(clockTimer);
    if (!dialog?.open || !session) return;
    refreshMusicButton();
    const timing = session.window();
    const {phase, now, shopAt, endsAt} = timing;
    const remaining = Math.max(0, Math.ceil(((phase === 'mission' ? shopAt : endsAt) - now) / 1000));
    trainingRain.hidden = !rehearsal || phase !== 'mission';
    if (phase !== 'mission' && activeRain) clearRain();
    clock.textContent = phase === 'closed' ? 'Эфир завершён' :
      (phase === 'mission' ? 'До лавки ' : 'Лавка открыта ещё ') +
      Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    if (phase === 'closed' && view !== 'end') {
      if (writing) expiryPending = true;
      else navigate('end');
    } else if (phase === 'shop' && lastPhase !== phase) {
      shopLink.hidden = view === 'battle' || view === 'shop';
      if (view !== 'battle' && session.state().baseWon) navigate('shop');
      else notice.textContent = 'Новогодняя лавка открыта на 10 минут. Можно закончить бой и потратить пряники.';
    }
    lastPhase = phase;
    if (standings.open && !document.hidden && Date.now() - lastBoardRead >= 15000) void readBoard();
    if (phase !== 'closed' && !document.hidden) clockTimer = setTimeout(tick, 1000);
  }

  function clearRain() {
    clearTimeout(rainTimer);
    activeRain = null;
    if (rainButton) rainButton.hidden = true;
    stage?.classList.remove('ln-raining');
  }

  function announce(text, effect, metadata = {}) {
    if (!dialog?.open || !session || (rehearsal && !metadata.practice)) return false;
    const phase = session.window().phase;
    if (phase !== 'mission' && phase !== 'shop') return false;
    host.textContent = String(text || '').slice(0, 160);
    clearTimeout(hostTimer);
    hostTimer = setTimeout(() => { host.textContent = ''; }, 15000);
    if (effect === 'gingerbread') {
      const id = typeof metadata === 'string' ? metadata : metadata?.id;
      if (typeof id !== 'string' || !id || activeRain === id) return false;
      const expiresAt = metadata.expiresAt || metadata.endsAt;
      const remaining = expiresAt - session.window().now;
      const state = session.state();
      if (!Number.isFinite(remaining) || remaining <= 0 ||
          state.catches.includes(id) || state.catches.length >= window.LanternLedger.rainLimit) return false;
      activeRain = id;
      stage.classList.add('ln-raining');
      rainButton.hidden = false;
      clearTimeout(rainTimer);
      rainTimer = setTimeout(clearRain, Math.min(60_000, remaining));
    }
    return true;
  }

  function afterDelivery() { navigate('delivered'); playCue('gift'); }

  function act(key) {
    if (!session) return;
    if (key === 'close') return dialog.close();
    if (key === 'music') {
      musicEnabled = !musicEnabled;
      refreshMusicButton();
      lmTick();
      return;
    }
    if (busy) return;
    const state = session.state();
    if (key === 'strike') return battle?.attack();
    if (key === 'heal' && view === 'battle' && battle && healthLow && state.lights > 0) {
      const currentBattle = battle;
      healButton.disabled = true;
      return operation(() => session.useLight(() => dialog.open && view === 'battle' && battle === currentBattle && healthLow), () => {
        if (battle !== currentBattle) return;
        battle.heal();
        const latest = session.state();
        wallet.textContent = COOKIE + ' ' + latest.balance + ' · 🔥 ' + latest.lights;
        healButton.disabled = !healthLow || latest.lights < 1;
      }).finally(() => { if (battle === currentBattle) healButton.disabled = !healthLow || session.state().lights < 1; });
    }
    if (key === 'practice-rain' && rehearsal) {
      const drop = window.LanternOnline?.practiceRain(session);
      if (drop) announce('Админити устроил дождь из пряников! Попробуй поймать один.', 'gingerbread', {...drop, practice:true});
      return;
    }
    if (key === 'map') return navigate('map');
    if (key === 'board') { standings.open = true; standings.scrollIntoView({block:'nearest'}); return; }
    if (key === 'rain' && activeRain) {
      const id = activeRain;
      return operation(() => session.rain(id), () => {
        clearRain(); const latest = session.state(); wallet.textContent = COOKIE + ' ' + latest.balance + ' · 🔥 ' + latest.lights;
        if (view === 'shop') render();
      });
    }
    if (key === 'shop' && session.window().phase === 'shop') return navigate('shop');
    if (key === 'practice-shop' && rehearsal && state.baseWon) { session.nextShop(); tick(); return; }
    if (key.startsWith('buy-') && view === 'shop') {
      const id = key.slice(4);
      if (session.shop.some(row => row.key === id)) return operation(() => session.buy(id), render);
    }
    if (key.startsWith('house-') && view === 'map') {
      const id = Number(key.slice(6));
      if (id !== state.delivered || !Number.isInteger(id) || id < 0 || id >= 3) return;
      house = id;
      return state.cleared > id ? navigate('gift') : prepareSquad(id);
    }
    if (key.startsWith('unit-') && view === 'squad') {
      const id = key.slice(5);
      if (!offers.includes(id)) return;
      if (squad.includes(id)) squad = squad.filter(key => key !== id);
      else if (squad.length < 2) squad.push(id);
      else { notice.textContent = 'Сначала сними одного из двух выбранных Верити.'; return; }
      render();
      body.querySelector('[data-lantern="unit-' + id + '"]')?.focus({preventScroll:true});
      return;
    }
    if (key === 'fight') return startBattle();
    if (key === 'retry') return prepareSquad(house);
    if (key === 'save-win' && view === 'victory') return saveWin();
    if (key === 'deliver' && view === 'gift') return operation(() => session.deliver(house), afterDelivery);
    if (key === 'flight' && state.delivered === 3) return navigate('flight');
    if (key === 'base' && view === 'flight' && state.delivered === 3) return prepareSquad(3);
  }

  function setup() {
    dialog = el('dialog');
    dialog.id = 'lantern-event';
    dialog.setAttribute('aria-labelledby','lantern-title');
    header = el('header', 'ln-head');
    const brand = el('div','ln-brand');
    brand.append(el('span','ln-emblem','✦'));
    const title = el('h1','','Зачистка Базы Фонаря'); title.id = 'lantern-title'; brand.append(title);
    header.append(brand, button('close','Закрыть','ln-close'));
    const strip = el('div','ln-strip');
    clock = el('span','ln-clock'); clock.setAttribute('role','timer');
    wallet = el('b','ln-wallet');
    shopLink = button('shop','В лавку','ln-open-shop');
    trainingRain = button('practice-rain','Пробный дождь');
    musicButton = button('music','♫ Музыка','ln-music');
    musicButton.setAttribute('aria-label','Музыка Базы Фонаря');
    strip.append(clock, wallet, musicButton, shopLink, trainingRain);
    stage = el('div','ln-stage');
    canvas = el('canvas'); canvas.width = 900; canvas.height = 440;
    canvas.setAttribute('aria-hidden','true');
    rainButton = button('rain', '🍪 Поймать пряник', 'ln-rain-button');
    rainButton.hidden = true;
    const drops = el('div', 'ln-drops'); drops.setAttribute('aria-hidden','true');
    for (let i = 0; i < 9; i++) {
      const drop = el('i','','🍪');
      drop.style.setProperty('--drop-index',i); drops.append(drop);
    }
    stage.append(canvas, drops, rainButton);
    host = el('p','ln-host'); host.setAttribute('role','status');
    body = el('section','ln-body');
    notice = el('p','ln-notice'); notice.setAttribute('role','status');
    standings = el('details','ln-standings');
    const summary = el('summary','','Лидерборд по пряникам · топ-20');
    rows = el('ol');
    boardStatus = el('p','ln-board-status');
    standings.append(summary,rows,boardStatus);
    standings.addEventListener('toggle', () => { if (standings.open) void readBoard(); });
    dialog.append(header, strip, stage, host, body, notice, standings);
    document.body.append(dialog);
    dialog.addEventListener('click', event => {
      const target = event.target.closest('[data-lantern]');
      if (target && !target.disabled) act(target.dataset.lantern);
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') event.stopPropagation();
    });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      serial++; busy = false; writing = false; expiryPending = false;
      stopBattle(); clearRain(); clearTimeout(clockTimer); clearTimeout(hostTimer); cancelAnimationFrame(artFrame);
      session = null;
      lmTick();
      const top = [...document.querySelectorAll('dialog[open]')].pop();
      if (lastFocus?.isConnected && (!top || top.contains(lastFocus))) lastFocus.focus({preventScroll:true});
    });
    document.addEventListener('visibilitychange', () => {
      if (!dialog.open) return;
      if (document.hidden) { resetInput(); cancelAnimationFrame(artFrame); clearTimeout(clockTimer); }
      else { tick(); if (view !== 'battle') { cancelAnimationFrame(artFrame); art(performance.now()); } }
    });
    window.addEventListener('blur', resetInput);
  }

  function open({rehearse = false, startAtShop = false} = {}) {
    if (!window.LanternLedger) return false;
    if (rehearse && !window.ADM) return false;
    if (startAtShop && !(rehearse && window.ADM)) return false;
    if (!dialog) setup();
    if (dialog.open) return true;
    const selected = window.LanternLedger.session(rehearse, startAtShop);
    const timing = selected?.window();
    if (!timing || !['mission','shop'].includes(timing.phase)) return false;
    serial++; busy = false; writing = false; expiryPending = false;
    session = selected; rehearsal = rehearse;
    lastFocus = document.activeElement;
    header.querySelector('h1').textContent = rehearse ? 'База Фонаря · репетиция' : 'Зачистка Базы Фонаря';
    host.textContent = ''; notice.textContent = ''; standings.open = false; rows.replaceChildren();
    lastPhase = timing.phase;
    const state = session.state();
    view = timing.phase === 'shop' ? 'shop' : state.delivered || state.cleared || state.baseWon ? 'map' : 'intro';
    dialog.showModal();
    score.boss.volume = .50;
    lmTick();
    render(); tick(); dialog.scrollTop = 0;
    if (!rehearsal) {
      const drop = window.LanternOnline?.rainCurrent();
      if (drop) announce('На площади идёт пряничный дождь!', 'gingerbread', drop);
    }
    body.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    return true;
  }

  window.LanternEvent = Object.freeze({open, announce, music, get active() { return !!dialog?.open; }});
})();

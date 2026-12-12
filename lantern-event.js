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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let dialog, canvas, stage, header, wallet, clock, body, notice, host, rainButton, standings, rows, shopLink;
  let session, rehearsal, view, squad = [], offers = [], house = 0, lastPhase, lastFocus;
  let battle, combatHud, healButton, healthLow, joystick, joystickTip, pointer = null, attackTimer = 0;
  let clockTimer = 0, artFrame = 0, artStart = 0, scene = 'sleigh', sceneOptions = {};
  let room, finalResult, joinCode = '', pendingWin = false;
  let activeRain, rainTimer = 0, hostTimer = 0, busy = false, writing = false, serial = 0, expiryPending = false;
  let lastBoardRead = 0, boardQuery = 0, boardStatus, trainingRain;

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
    battle?.reset?.();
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
    const start = button('fight', (house === 3 ? 'К штурму' : 'Отправить в дом') + ' · ' + squad.length + '/2', 'ln-primary');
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
    if (battle && next !== 'battle' && next !== 'waiting') stopBattle();
    if (next !== 'waiting') room = null;
    if (next !== 'victory') finalResult = null;
    view = next;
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
    LanternHouseMap.clear(stage);
    stage.classList.toggle('ln-in-battle', view === 'battle');
    shopLink.hidden = timing.phase !== 'shop' || ['shop','battle','waiting','victory'].includes(view);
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
        if (state.assaultWon) {
          setScene('sleigh');
          labels('Санто-Фонарь побеждён!',rehearsal ? 'Тренировка завершена. Титул и пряники действуют в репетиции.' :
            'Титул «Санта-Босс» теперь можно выбрать в профиле. Все три дома получили подарки.');
          body.append(el('div','ln-title-prize','✦ Санта-Босс ✦'));
          const controls = [];
          if (timing.phase === 'shop') controls.push(button('shop', 'В новогоднюю лавку', 'ln-primary'));
          else if (rehearsal) controls.push(button('practice-shop', 'Проверить лавку', 'ln-primary'));
          else body.append(el('p','ln-copy','Лавка откроется по отсчёту вверху.'));
          controls.push(button('flight',rehearsal || window.WINTER_PREVIEW ? 'Повторить штурм' : 'Помочь напарнику'),button('board', 'Таблица игроков'));
          actions(...controls);
        } else if (state.delivered >= 3) {
          labels('Курс на Базу Фонаря', 'Все подарки на месте. Сани готовы лететь к крепости Санто-Фонаря.');
          actions(button('flight', 'Взлететь на санях', 'ln-primary'));
        } else {
          const next = HOUSES[state.delivered];
          labels('Маршрут саней · ' + state.delivered + '/3', state.cleared > state.delivered ?
            'Нажми на «' + next + '» и положи подарок под ёлку.' :
            'Нажми на «' + next + '» на карте, отправь туда двух Верити и отбей три волны.');
          LanternHouseMap.mount(stage,HOUSES,state);
        }
        break;
      }
      case 'squad':
        setScene(house === 3 ? 'base' : 'houses', {delivered:state.delivered, house});
        labels(house === 3 ? 'Отряд против Санто-Фонаря' : HOUSES[house] + ' · отряд',
          'Выбери двух Верити. На эту вылазку Админити даёт всех троих на выбор.');
        renderSquad();
        break;
      case 'assault':
        setScene('base');
        renderAssaultLobby();
        break;
      case 'waiting':
        setScene('base');
        renderWaiting();
        break;
      case 'battle':
        cancelAnimationFrame(artFrame);
        labels(house === 3 ? 'Ворота базы' : HOUSES[house]);
        prepareControls();
        break;
      case 'defeat':
        setScene(house === 3 ? 'base' : 'houses', {delivered:state.delivered, house});
        labels(house === 3 ? 'Огонь саней погас' : 'Отряд вернулся к саням',
          'Можно выбрать другую пару Верити и повторить бой. Доставленные подарки сохранены.');
        actions(button('retry', 'Собрать отряд', 'ln-primary'), button('map', 'К саням'));
        break;
      case 'victory':
        setScene(house === 3 ? 'sleigh' : 'gift', {house});
        labels(house === 3 ? 'База освобождена!' : 'Дом освобождён!', 'Сохраняем результат боя…');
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
        actions(button('map', 'К следующему дому', 'ln-primary'));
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
        actions(button('map', state.assaultWon ? 'К саням' : 'Продолжить зачистку'));
        break;
      case 'end':
        setScene('shop');
        labels('Лавка закрылась', 'Эфир завершён. Спасибо, хранители!');
        actions(button('close', 'Закрыть'));
        break;
    }
  }

  function renderAssaultLobby() {
    labels('Штурм Базы Фонаря', 'Защищай сани вместе с отрядом. В последней волне выйдет Санто-Фонарь. Выходи из золотого круга до вспышки!');
    const route = el('div','ln-assault-route');
    for (const [name,text] of [['Ворота базы','5 волн'],['Зал Фонаря','5 волн · босс']]) {
      const stop = el('div');
      stop.append(el('b','',name),el('small','',text));
      route.append(stop);
    }
    body.append(route);
    const solo = button('assault-solo', rehearsal ? 'Начать репетицию' : 'Играть одному', rehearsal ? 'ln-primary' : '');
    if (rehearsal || window.WINTER_PREVIEW) {
      body.append(el('p','ln-copy','В репетиции штурм проходит на этом устройстве. В эфире можно пригласить напарника.'));
    } else {
      const create = button('assault-host','Создать комнату на двоих','ln-primary');
      const code = el('input','ln-room-code');
      code.id = 'lantern-join-code';
      code.placeholder = 'VT-…';
      code.autocomplete = 'off';
      code.maxLength = 16;
      code.spellcheck = false;
      code.value = joinCode;
      const label = el('label','ln-join-label','Код комнаты напарника');
      label.htmlFor = code.id;
      const join = button('assault-join','Войти по коду');
      code.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault();join.click(); }
      });
      const row = el('div','ln-join-row');
      row.append(code,join);
      body.append(create,label,row);
    }
    actions(solo,button('map','К саням'));
  }

  function renderWaiting() {
    if (!room) {
      labels('Собираем отряд…','Проверяем соединение с базой.');
      actions(button('assault-back','Отмена'));
      return;
    }
    const ready = room.members.length === 2;
    labels(ready ? 'Отряд в сборе' : 'Ждём напарника',room.isHost ?
      'Поделись кодом с игроком, который доставил все три подарка.' : 'Хозяин комнаты начнёт штурм, когда отряд будет готов.');
    body.append(el('strong','ln-room-badge',room.code));
    const list = el('div','ln-party');
    for (const member of room.members) {
      const row = el('div');
      row.append(el('b','',member.name + (member.id === room.id ? ' · ты' : '')));
      row.append(el('small','',member.team.map(k=>TY[k]?.n || 'Верити').join(' + ')));
      list.append(row);
    }
    body.append(list);
    const controls = [];
    if (room.isHost) {
      const start = button('assault-start','Начать штурм','ln-primary');
      start.disabled = !ready;
      controls.push(start);
    }
    controls.push(button('assault-back','Покинуть комнату'));
    actions(...controls);
  }

  function updateAssaultHud(snapshot,id) {
    if (!combatHud) return;
    const player = snapshot.players.find(member=>member.id === id);
    const heading = body.querySelector('h2');
    const label = snapshot.stageName + ' · этап ' + snapshot.stage + '/2';
    if (heading.textContent !== label) heading.textContent = label;
    const stats = ['Волна ' + snapshot.wave + '/5', 'Огонь ' + Math.ceil(snapshot.coreHp) + '/' + snapshot.maxCoreHp];
    if (player) stats.push(player.revive ? 'Возврат через ' + player.revive + ' с' : '♥ ' + Math.ceil(player.hp));
    if (snapshot.bossHp > 0) stats.push('Фонарь ' + Math.ceil(snapshot.bossHp) + '/' + snapshot.bossMax);
    else if (snapshot.pause > 0) stats.push((snapshot.totalWave === 5 ? 'В зал через ' : 'Волна через ') + Math.ceil(snapshot.pause) + ' с');
    else stats.push('Врагов ' + snapshot.remaining);
    const text = stats.join(' · ');
    if (combatHud.textContent !== text) combatHud.textContent = text;
  }

  function enterAssault(kind) {
    if (squad.length !== 2 || session.state().delivered !== 3 || (kind !== 'solo' && (rehearsal || window.WINTER_PREVIEW))) return;
    if (kind === 'join') {
      const field = body.querySelector('#lantern-join-code');
      joinCode = field.value.trim().toUpperCase();
      if (!joinCode) {
        field.focus();
        notice.textContent = 'Введи код комнаты напарника.';
        return;
      }
    }
    notice.textContent = '';
    navigate('waiting');
    const active = () => dialog.open && battle === run;
    const run = LanternAssaultRun.create({
      canvas, session, team:squad.slice(),
      onView(next, state, error) {
        if (!active()) return;
        if (next === 'active') return navigate('battle');
        if (room?.members.length !== state.members.length || room.code !== state.code ||
            room.members.some((p,i)=>p.id!==state.members[i]?.id)) {
          room = state;
          render();
        }
        if (error) notice.textContent = error;
      },
      onFrame:updateAssaultHud,
      onResult(snapshot,id) {
        if (!active()) return;
        if (snapshot.result !== 'win') return navigate('defeat');
        finalResult = {snapshot,id};
        navigate('victory');
        void saveWin();
      },
      onError(message) {
        if (!active()) return;
        navigate('assault');
        notice.textContent = message;
      }
    });
    battle = run;
    void run.connect(kind,joinCode);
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
    body.append(pads);
    if (house !== 3) body.append(healButton);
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
        if (!rehearsal && window.LanternOnline && !result.alreadyClaimed) {
          Promise.resolve(window.LanternOnline.publish(currentSession)).then(() => readBoard()).catch(() => {});
        }
      }
    } catch {
      if (current === serial) notice.textContent = 'Не удалось сохранить результат. Попробуй ещё раз.';
    } finally {
      if (current === serial) {
        busy = false;
        writing = false;
        if (pendingWin && view === 'victory') {
          pendingWin = false;
          void saveWin();
        } else if (expiryPending) { expiryPending = false; tick(); }
      }
    }
  }

  function prepareSquad(id) {
    offers = availableTeam(); squad = []; house = id;
    navigate('squad');
  }

  function startBattle() {
    if (view !== 'squad' || squad.length !== 2 || !window.LanternBattle) return;
    if (house === 3) return navigate('assault');
    cancelAnimationFrame(artFrame);
    navigate('battle');
    const current = serial;
    battle = window.LanternBattle.start({canvas, house, team:squad.slice(), onUpdate:updateHud,
      onWin() {
        if (current !== serial || view !== 'battle') return;
        navigate('victory');
        void saveWin();
      },
      onLose() { if (current === serial && view === 'battle') navigate('defeat'); }
    });
  }

  async function saveWin() {
    if (view !== 'victory' || (house === 3 && !finalResult)) return;
    // A catch or heal may still be saving when the last enemy falls.
    if (busy) { pendingWin = true; return; }
    const result = finalResult, current = serial, wonHouse = house;
    const retry = body.querySelector('[data-lantern="save-win"]');
    retry.disabled = true;
    await operation(() => result ? session.winAssault(result.snapshot,result.id) : session.win(wonHouse),
      () => navigate(result ? 'map' : 'gift'));
    if (current === serial && view === 'victory' && retry.isConnected) {
      body.querySelector('.ln-copy').textContent = 'Победу пока не удалось сохранить.';
      retry.textContent = 'Повторить сохранение';
      retry.disabled = false;
    }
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
      shopLink.hidden = ['battle','waiting','victory','shop'].includes(view);
      if (view === 'map' && session.state().assaultWon) navigate('shop');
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

  function afterDelivery() { navigate(session.state().delivered === 3 ? 'flight' : 'delivered'); }

  function act(key) {
    if (!session) return;
    if (key === 'close') return dialog.close();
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
    if (key === 'assault-start' && view === 'waiting') return battle?.start();
    if (key === 'assault-back' && view === 'waiting') return navigate('assault');
    if (view === 'assault' && ['assault-solo','assault-host','assault-join'].includes(key)) {
      return enterAssault(key.slice('assault-'.length));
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
    strip.append(clock, wallet, shopLink, trainingRain);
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
      serial++; busy = false; writing = false; expiryPending = pendingWin = false;
      stopBattle(); LanternHouseMap.clear(stage); room = finalResult = null; clearRain(); clearTimeout(clockTimer); clearTimeout(hostTimer); cancelAnimationFrame(artFrame);
      session = null;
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
    serial++; busy = false; writing = false; expiryPending = pendingWin = false;
    session = selected; rehearsal = rehearse; joinCode = '';
    lastFocus = document.activeElement;
    header.querySelector('h1').textContent = rehearse ? 'База Фонаря · репетиция' : 'Зачистка Базы Фонаря';
    host.textContent = ''; notice.textContent = ''; standings.open = false; rows.replaceChildren();
    lastPhase = timing.phase;
    const state = session.state();
    view = timing.phase === 'shop' ? 'shop' : state.delivered || state.cleared || state.baseWon ? 'map' : 'intro';
    dialog.showModal();
    render(); tick(); dialog.scrollTop = 0;
    if (!rehearsal) {
      const drop = window.LanternOnline?.rainCurrent();
      if (drop) announce('На площади идёт пряничный дождь!', 'gingerbread', drop);
    }
    body.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    return true;
  }

  window.LanternEvent = Object.freeze({open, announce});
})();

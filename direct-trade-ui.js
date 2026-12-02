(() => {
  'use strict';

  const service = window.DirectTrade;
  if (!service || !window.SVTD_DIRECT_TRADE?.endpoint) return;
  const maxOffer = 8;
  const liveStatuses = new Set(['pending', 'open', 'countdown']);
  const countSelector = '[data-direct-trade-count]';
  const counts = new Map();
  const numberFormat = new Intl.NumberFormat('ru-RU');
  const unavailable = 'Счётчик недоступен';
  const connectionError = 'Не удалось связаться с обменом. Попробуй ещё раз.';
  const dialog = Object.assign(document.createElement('dialog'), { id: 'direct-trade-dialog' });
  dialog.setAttribute('aria-labelledby', 'dt-heading');
  dialog.innerHTML = `
    <div class="dt-shell">
      <header class="dt-head">
        <div><h2 id="dt-heading">Обмен Верити</h2><p></p></div>
        <button type="button" class="dt-close sm" aria-label="Свернуть обмен" autofocus>×</button>
      </header>
      <div class="dt-content"></div>
      <p class="dt-status" role="status"></p>
    </div>`;
  const notice = Object.assign(document.createElement('button'), { id: 'direct-trade-notice', type: 'button', hidden: true });
  document.body.append(dialog, notice);

  const subtitle = dialog.querySelector('.dt-head p');
  const content = dialog.querySelector('.dt-content');
  const statusLine = dialog.querySelector('.dt-status');
  let state = null;
  let selected = '';
  let inviteName = '';
  let opener = null;
  let renderKey = '';
  let pending = false;
  let polling = false;
  let nextPoll = 0;
  let serverTime = 0;
  let receivedAt = 0;
  let lastFinishAttempt = 0;
  let noticeId = '';
  let latestResult = '';
  let actionSerial = 0;

  function button(label, className = 'sm', action, unit = '') {
    const node = Object.assign(document.createElement('button'), { type: 'button', textContent: label, className });
    if (action) {
      node.dataset.dtAction = action;
      node.dataset.dtUnit = unit;
    }
    return node;
  }

  function setStatus(message = '', error = false) {
    statusLine.textContent = message;
    statusLine.dataset.error = String(error);
  }

  function available() {
    return !!service?.available();
  }

  function selectedTrade() {
    return state?.trades?.find(trade => trade.id === selected);
  }

  function other(trade) {
    return trade.from === state.uid ? trade.to : trade.from;
  }

  function name(trade, uid) {
    return trade.names?.[uid] || 'Игрок';
  }

  function isInBattle() {
    return typeof cur !== 'undefined' && cur === 'game';
  }

  function displayNotice() {
    const trades = state?.trades ?? [];
    const item = trades.find(trade => trade.status === 'open' || trade.status === 'countdown') ||
      trades.find(trade => trade.to === state.uid && trade.status === 'pending') ||
      trades.find(trade => trade.status === 'pending') || trades.find(trade => trade.id === latestResult);
    notice.hidden = !item || !available() || dialog.open || isInBattle();
    if (!item) return;
    noticeId = item.id;
    const label = item.status === 'completed' ? 'Обмен завершён' :
      item.status === 'pending' && item.to === state.uid ? `Обмен от ${name(item, item.from)}` : 'Открыть обмен';
    if (notice.textContent !== label) notice.textContent = label;
  }

  function acceptState(response) {
    if (!Array.isArray(response?.trades)) return;
    if (state?.uid === response.uid && Number.isFinite(response.revision) && response.revision < state.revision) return;
    for (const trade of response.trades) {
      if (trade.status !== 'completed' || !state?.trades?.some(previous => previous.id === trade.id && liveStatuses.has(previous.status))) continue;
      counts.clear();
      if (!(dialog.open && trade.id === selected)) latestResult = trade.id;
    }
    if (Number.isFinite(response.serverNow)) {
      serverTime = response.serverNow;
      receivedAt = performance.now();
    }
    state = response;
    render();
  }

  function show(trigger) {
    if (dialog.open) return;
    opener = trigger;
    dialog.showModal();
    displayNotice();
  }

  notice.addEventListener('click', () => {
    selected = noticeId;
    if (selected === latestResult) latestResult = '';
    renderKey = '';
    show(notice);
    setStatus();
    render();
  });
  dialog.querySelector('.dt-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    displayNotice();
    if (opener?.isConnected && !opener.hidden) opener.focus();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dialog.close();
  });

  function copyCountMarkup(unit) {
    if (typeof unit !== 'string' || !Object.hasOwn(TY, unit)) return '';
    return `<p class="dt-copy-count" data-direct-trade-count="${esc(unit)}">В коллекциях онлайн‑обмена <b>—</b></p>`;
  }

  function countValue(node, value) {
    if (node.isConnected) node.querySelector('b').textContent = value;
  }

  async function loadCount(node) {
    if (!available()) {
      countValue(node, unavailable);
      return;
    }
    const unit = node.dataset.directTradeCount;
    const cached = counts.get(unit);
    const time = Date.now();
    const request = cached?.until > time ? cached.request : service.request('count', { unit })
      .then(result => Number.isSafeInteger(result.count) && result.count >= 0 ? numberFormat.format(result.count) : unavailable)
      .catch(() => unavailable);
    if (request !== cached?.request) counts.set(unit, { request, until: time + 30000 });
    countValue(node, 'Загрузка…');
    const result = await request;
    if (result === unavailable && counts.get(unit)?.request === request) counts.delete(unit);
    countValue(node, result);
  }

  const countObserver = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(countSelector)) loadCount(node);
        else node.querySelectorAll(countSelector).forEach(loadCount);
      }
    }
  });
  countObserver.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(countSelector).forEach(loadCount);

  function playerButton(uid, nick) {
    if (!available() || !uid || uid === (typeof ON !== 'undefined' && ON.uid)) return '';
    return `<button type="button" class="sm dt-invite" data-direct-trade="${esc(uid)}" data-direct-trade-name="${esc(nick || 'Игрок')}">Обмен</button>`;
  }

  async function renderTradeEntry() {
    const root = document.getElementById('trade-direct-entry');
    if (!root || !available()) return;
    root.replaceChildren(paragraph('Онлайн-обмен · проверяем подключение…'));
    root.hidden = false;
    try {
      const { enrolled } = await service.request('status');
      const text = enrolled ? 'Открой список онлайн или друзей и нажми «Обмен» рядом с игроком.' :
        'В онлайн-обмен можно выставлять Верити, которые подтверждены в реестре.';
      const status = paragraph(text);
      if (!enrolled) {
        const apply = button('Подать заявку на обмен');
        apply.addEventListener('click', () => window.TradeEnrollmentUI?.open());
        root.replaceChildren(status, apply);
        return;
      }
      const friends = button('Открыть список друзей');
      friends.addEventListener('click', () => scr('friends'));
      root.replaceChildren(status, friends);
    } catch (error) {
      root.replaceChildren(paragraph(error?.message || connectionError));
    }
  }

  function paragraph(text, className = 'dt-note') {
    return Object.assign(document.createElement('p'), { textContent: text, className });
  }

  function card(unit, action = '', count) {
    const row = Object.assign(document.createElement('div'), { className: 'dt-card' });
    const info = Object.assign(document.createElement('div'), { className: 'dt-unit' });
    const valid = Object.hasOwn(TY, unit);
    const title = valid ? TY[unit].n : unit;
    if (valid) {
      const art = Object.assign(document.createElement('span'), { className: 'dt-unit-art', innerHTML: pic(unit, 1, 32) });
      if (RC[RA[unit]]) art.style.setProperty('--dt-rarity', RC[RA[unit]]);
      info.append(art);
    }
    const labels = document.createElement('span');
    labels.append(Object.assign(document.createElement('b'), { textContent: title }));
    const detail = [valid ? RA[unit] : '', count ? `${numberFormat.format(count)} в коллекции` : ''].filter(Boolean).join(' · ');
    if (detail) labels.append(Object.assign(document.createElement('small'), { textContent: detail }));
    info.append(labels);
    row.append(info);
    if (action) {
      const edit = button(action === 'add' ? 'Добавить' : 'Убрать', 'sm', action, unit);
      edit.setAttribute('aria-label', `${edit.textContent} ${title}`);
      edit.disabled = pending;
      row.append(edit);
    }
    return row;
  }

  function offerSide(title, units, ready, editable) {
    const side = Object.assign(document.createElement('section'), { className: 'dt-side' });
    const head = Object.assign(document.createElement('header'), { className: 'dt-side-title' });
    const flag = Object.assign(document.createElement('span'), { textContent: ready ? 'Готов' : 'Выбирает' });
    flag.dataset.ready = String(ready);
    head.append(Object.assign(document.createElement('h3'), { textContent: title }), flag);
    const cards = Object.assign(document.createElement('div'), { className: 'dt-list' });
    if (units.length) for (const unit of units) cards.append(card(unit, editable ? 'remove' : ''));
    else cards.append(paragraph('Пока пусто'));
    side.append(head, cards);
    return side;
  }

  function actions(...items) {
    const row = Object.assign(document.createElement('div'), { className: 'dt-actions' });
    row.append(...items);
    return row;
  }

  function countdownText() {
    const trade = selectedTrade();
    const marker = content.querySelector('.dt-counter b');
    if (!trade || trade.status !== 'countdown' || !marker) return;
    const seconds = Math.max(0, Math.ceil((trade.finishAt - (serverTime + performance.now() - receivedAt)) / 1000));
    const message = Number.isFinite(seconds) ? String(seconds) : '…';
    if (marker.textContent !== message) marker.textContent = message;
  }

  function activeTrade(trade) {
    const local = trade.offers?.[state.uid] ?? [];
    const partner = other(trade);
    const remote = trade.offers?.[partner] ?? [];
    const ready = !!trade.ready?.[state.uid];
    const editable = trade.status === 'open' && !ready;
    const rows = Object.assign(document.createElement('div'), { className: 'dt-rows' });
    rows.append(offerSide('Ты отдаёшь', local, ready, editable), offerSide('Ты получаешь', remote, !!trade.ready?.[partner], false));
    content.append(rows);

    if (trade.status === 'countdown') {
      const counter = paragraph('Обмен через', 'dt-counter');
      counter.append(Object.assign(document.createElement('b'), { textContent: '3' }), 'с');
      content.append(counter, actions(button('Снять готовность', 'sm', 'unready'), button('Отменить обмен', 'sm', 'cancel')));
      countdownText();
      return;
    }

    if (editable) {
      const pool = Object.assign(document.createElement('section'), { className: 'dt-pool' });
      const availableUnits = Object.keys(state.inventory || {}).filter(unit => state.inventory[unit] > 0 &&
        Object.hasOwn(TY, unit) && !local.includes(unit) && !(state.blocked ?? []).includes(unit));
      availableUnits.sort((left, right) => TY[left].n.localeCompare(TY[right].n, 'ru'));
      pool.append(Object.assign(document.createElement('h3'), { textContent: 'Твоя коллекция' }));
      const cards = Object.assign(document.createElement('div'), { className: 'dt-list' });
      if (local.length >= maxOffer) cards.append(paragraph(`В предложение можно добавить до ${maxOffer} Верити.`));
      else if (!availableUnits.length) cards.append(paragraph('Нет доступных Верити для обмена.'));
      else for (const unit of availableUnits) cards.append(card(unit, 'add', state.inventory[unit]));
      pool.append(cards);
      content.append(pool);
    }
    if (ready) content.append(paragraph('Ждём подтверждения второго игрока.'));
    else if (!local.length || !remote.length) content.append(paragraph('Обмен доступен, когда оба игрока добавят Верити.'));
    const confirm = button(ready ? 'Снять готовность' : 'Готово', 'go2', ready ? 'unready' : 'ready');
    confirm.disabled = pending || (!ready && !(local.length && remote.length));
    content.append(actions(confirm, button('Отменить обмен', 'sm', 'cancel')));
  }

  function render() {
    displayNotice();
    if (!dialog.open) return;
    const trade = selectedTrade();
    const signature = JSON.stringify([trade, pending, inviteName, state?.inventory, state?.blocked]);
    if (signature === renderKey) return;
    renderKey = signature;
    const focused = document.activeElement?.dataset;
    const poolScroll = content.querySelector('.dt-pool .dt-list')?.scrollTop;
    subtitle.textContent = trade ? `С игроком ${name(trade, other(trade))}` : inviteName;
    content.replaceChildren();
    if (!trade) {
      content.append(paragraph(pending ? 'Отправляем приглашение…' : 'Выбери игрока в списке онлайн или среди друзей.'));
      return;
    }
    if (trade.status === 'pending') {
      const outgoing = trade.from === state.uid;
      content.append(paragraph(outgoing ? 'Приглашение отправлено. Ждём ответа.' : 'Тебя приглашают обменяться Верити.'));
      content.append(actions(...(outgoing ? [] : [button('Принять приглашение', 'go2', 'accept')]),
        button(outgoing ? 'Отменить приглашение' : 'Отклонить', 'sm', 'cancel')));
    } else if (trade.status === 'open' || trade.status === 'countdown') {
      activeTrade(trade);
    } else {
      const messages = {
        completed: 'Обмен завершён. Загляни в свою коллекцию.',
        cancelled: 'Обмен отменён.',
        expired: 'Время обмена истекло.'
      };
      content.append(paragraph(trade.reason || messages[trade.status] || 'Обмен закрыт.'), actions(button('Закрыть', 'go2', 'close')));
    }
    if (pending) for (const control of content.querySelectorAll('button')) control.disabled = true;
    const poolList = content.querySelector('.dt-pool .dt-list');
    if (poolList && poolScroll) poolList.scrollTop = poolScroll;
    if (focused?.dtAction) {
      const match = Array.from(content.querySelectorAll('[data-dt-action]')).find(node =>
        node.dataset.dtAction === focused.dtAction && node.dataset.dtUnit === focused.dtUnit && !node.disabled);
      (match || dialog.querySelector('.dt-close')).focus({ preventScroll: true });
    }
  }

  async function sendOffer(data, previousUnits) {
    try {
      return await service.request('offer', data);
    } catch (error) {
      if (error?.status !== 409) throw error;
      const current = await service.request('state');
      acceptState(current);
      const updated = current.trades?.find(trade => trade.id === data.id);
      const local = updated?.offers?.[current.uid] ?? [];
      const ownSideUnchanged = local.length === previousUnits.length && local.every((unit, index) => unit === previousUnits[index]);
      if (updated?.status !== 'open' || updated.version === data.version || updated.ready?.[current.uid] || !ownSideUnchanged) throw error;
      return service.request('offer', { ...data, version: updated.version });
    }
  }

  async function submit(action, data = {}) {
    if (pending || !available()) return;
    pending = true;
    actionSerial++;
    setStatus();
    render();
    try {
      const result = action === 'offer' ? await sendOffer(data, selectedTrade().offers?.[state.uid] ?? []) :
        await service.request(action, data);
      if (action === 'invite' && result.ok !== false) {
        selected = result.id || result.trades?.find(trade => liveStatuses.has(trade.status) &&
          (trade.from === result.uid && trade.to === data.target || trade.from === data.target && trade.to === result.uid))?.id || '';
      }
      acceptState(result);
      if (result.ok === false) setStatus(result.message || connectionError, true);
      else if (result.trades?.some(trade => trade.id === selected && trade.status === 'completed')) counts.clear();
    } catch (error) {
      if (error?.status === 403) nextPoll = performance.now() + 60_000;
      setStatus(error?.message || connectionError, true);
    } finally {
      pending = false;
      if (nextPoll < performance.now() + 3500) nextPoll = 0;
      render();
    }
  }

  document.addEventListener('click', event => {
    const invite = event.target.closest('[data-direct-trade]');
    if (!invite || !available()) return;
    selected = '';
    inviteName = invite.dataset.directTradeName;
    renderKey = '';
    show(invite);
    submit('invite', { target: invite.dataset.directTrade });
  });

  content.addEventListener('click', event => {
    const control = event.target.closest('[data-dt-action]');
    if (!control || control.disabled) return;
    const trade = selectedTrade();
    if (!trade) return;
    const { id, version } = trade;
    const { dtAction: action, dtUnit: unit } = control.dataset;
    if (action === 'close') dialog.close();
    if (action === 'accept' || action === 'cancel') submit(action, { id });
    if (action === 'ready' || action === 'unready') submit('ready', { id, version, ready: action === 'ready' });
    if (action === 'add' || action === 'remove') {
      const list = [...(trade.offers?.[state.uid] ?? [])];
      if (action === 'add') list.push(unit);
      else list.splice(list.indexOf(unit), 1);
      submit('offer', { id, version, units: list });
    }
  });

  async function poll() {
    displayNotice();
    countdownText();
    if (document.hidden || polling || pending || !available() || performance.now() < nextPoll) return;
    const active = state?.trades?.find(trade => trade.status === 'open' || trade.status === 'countdown') ||
      state?.trades?.find(trade => trade.status === 'pending');
    const time = performance.now();
    nextPoll = time + (active ? 850 : 5000);
    if (isInBattle() && !active) return;
    polling = true;
    const serial = actionSerial;
    try {
      const due = active?.status === 'countdown' && active.finishAt <= serverTime + time - receivedAt;
      let result;
      if (due && time - lastFinishAttempt > 1500) {
        lastFinishAttempt = time;
        result = await service.request('complete', { id: active.id });
      } else result = await service.request('state');
      if (serial === actionSerial) acceptState(result);
    } catch (error) {
      // Reconnecting must preserve the last confirmed offers and countdown state.
      if (error?.status === 403) nextPoll = performance.now() + 60_000;
    } finally {
      polling = false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) nextPoll = 0;
  });
  setInterval(poll, 250);

  window.DirectTradeUI = { button: playerButton, countMarkup: copyCountMarkup, renderTradeEntry, refresh: () => { nextPoll = 0; poll(); } };
})();

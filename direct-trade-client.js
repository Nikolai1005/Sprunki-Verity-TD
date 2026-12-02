(function () {
  'use strict';

  const config = window.SVTD_DIRECT_TRADE;
  const test = config?.test;
  const endpoint = config?.endpoint && new URL(config.endpoint, location.href);

  function available() {
    return Boolean(endpoint && !window.VerityTester?.isSimulating() &&
      (test || (onOk() && M.fb?.nick && !ON.ban)));
  }

  function manages(unit) {
    return Boolean(endpoint && M.directTrade?.uid === (test?.uid || M.fb?.uid) &&
      M.directTrade?.managed?.includes(unit));
  }

  function syncCollection(state) {
    if (cur === 'game' && G && !G.over) return;
    if (state.uid !== (test?.uid || ON.uid)) return;

    const storedText = localStorage.getItem(gameSaveKey);
    if (storedText && storedText !== savedGameText) {
      const stored = JSON.parse(storedText);
      if (stored?.accountRevision !== M.accountRevision || !stored?.own) return;
      M = stored;
      savedGameText = storedText;
    }

    const previous = M.directTrade;
    const from = previous?.uid === state.uid ? previous.revision : 0;
    if (from > state.revision) return;

    const owned = { ...M.own };
    for (const change of state.changes) {
      if (change.revision <= from) continue;
      for (const unit of change.removed) delete owned[unit];
    }
    const managed = Object.keys(state.inventory).filter(unit => TY[unit] && state.inventory[unit]);
    for (const unit of managed) owned[unit] = 1;

    if (previous?.uid === state.uid && previous.revision === state.revision &&
        JSON.stringify(previous.managed) === JSON.stringify(managed) &&
        managed.every(unit => M.own[unit])) return;

    const before = M.own;
    const loadout = M.lo;
    M.own = owned;
    M.directTrade = { uid:state.uid, revision:state.revision, managed };
    if (M.lo) M.lo = M.lo.filter(unit => owned[unit]);
    if (!save()) {
      M.own = before;
      M.lo = loadout;
      M.directTrade = previous;
      return;
    }
    if (cur === 'lobby') lobby();
    if (cur === 'lo') loOpen(LOK);
  }

  async function request(action, data = {}, { reconcile = true } = {}) {
    if (!available()) throw Error('Онлайн-обмен сейчас недоступен.');
    if (endpoint.origin !== location.origin && endpoint.protocol !== 'https:') {
      throw Error('Сервису обмена требуется защищённое соединение.');
    }

    const token = test?.token || await onAuth();
    const response = await fetch(endpoint, {
      method:'POST',
      headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
      body:JSON.stringify({ ...data, action }),
      credentials:'omit',
      redirect:'error',
      signal:AbortSignal.timeout(10000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const error = Error(result?.error || 'Сервис обмена временно недоступен.');
      error.status = response.status;
      throw error;
    }
    if (result.inventory && reconcile) {
      try { syncCollection(result); } catch { /* The next successful poll can apply the receipt. */ }
    }
    return result;
  }

  function mountDemo() {
    if (!test) return;
    const section = document.createElement('section');
    section.className = 'direct-trade-demo';
    const title = document.createElement('h2');
    title.textContent = 'Онлайн-обмен · тестовая копия';
    const profile = document.createElement('p');
    profile.textContent = `Тестовый профиль — ${test.name}`;
    const peers = document.createElement('div');
    peers.className = 'direct-trade-demo-players';
    for (const player of test.players) {
      if (player.uid === test.uid) continue;
      const row = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = player.name;
      row.append(name);
      row.insertAdjacentHTML('beforeend', DirectTradeUI.button(player.uid, player.name));
      peers.append(row);
    }
    section.append(title, profile, peers);
    document.getElementById('diffs').before(section);
  }

  window.DirectTrade = { available, manages, request, mountDemo };
})();

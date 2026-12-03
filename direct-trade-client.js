(function () {
  'use strict';

  const config = window.SVTD_DIRECT_TRADE;
  const test = config?.test;
  const endpoint = config?.endpoint && new URL(config.endpoint, location.href);

  function available() {
    return Boolean(endpoint && !window.VerityTester?.isSimulating() &&
      (test || (onOk() && M.fb?.nick && !ON.ban)));
  }

  async function reviewProof(action, data) {
    if (test || !ADM || !ON.uid || (action !== 'enrollmentQueue' && action !== 'enrollmentDecide')) return null;
    const expiresAt = Date.now() + 60_000;
    const signed = ['svtd:trade-enrollment:1', ON.uid, action];
    if (action === 'enrollmentDecide') {
      signed.push(data.id, data.version, data.decision, data.decision === 'approve' ? [...data.units].sort() : []);
    }
    signed.push(expiresAt);
    const signature = await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, ADM, u8(JSON.stringify(signed)));
    return { expiresAt, signature:b64u(signature) };
  }

  function manages(unit) {
    return Boolean(endpoint && M.directTrade?.uid === (test?.uid || M.fb?.uid) &&
      M.directTrade?.managed?.includes(unit));
  }

  function localOwnership(profile) {
    const active = new Set(profile.directTrade?.managed || []);
    const retained = new Set(profile.directTrade?.legacy || []);
    return Object.fromEntries(Object.entries(profile.own).filter(([unit, owned]) =>
      owned && (!active.has(unit) || retained.has(unit))));
  }

  function project(profile, state) {
    const legacy = localOwnership(profile);
    const registered = state.registered || [];
    for (const unit of registered) {
      if (unit !== 'verity' && unit !== 'lovity') delete legacy[unit];
    }
    const managed = Object.keys(state.inventory).filter(unit => Object.hasOwn(TY, unit) && state.inventory[unit]).sort();
    const owns = { ...legacy };
    for (const unit of managed) owns[unit] = 1;
    return {
      own:owns,
      directTrade:{
        uid:state.uid, revision:state.revision, managed, registered,
        legacy:managed.filter(unit => Object.hasOwn(legacy, unit))
      }
    };
  }

  function cachedState(profile) {
    const local = profile.directTrade;
    if (!local?.uid) return null;
    return {
      uid:local.uid, revision:local.revision, registered:local.registered,
      inventory:Object.fromEntries(local.managed.filter(unit => profile.own[unit]).map(unit => [unit, 1]))
    };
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
    if (previous?.uid === state.uid && previous.revision > state.revision) return;
    const { own, directTrade } = project(M, state);
    if (JSON.stringify(previous) === JSON.stringify(directTrade) &&
        JSON.stringify(M.own) === JSON.stringify(own)) return;

    const before = M.own;
    const loadout = M.lo;
    M.own = own;
    M.directTrade = directTrade;
    if (M.lo) M.lo = M.lo.filter(unit => own[unit]);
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
    const adminProof = await reviewProof(action, data);
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method:'POST',
        headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
        body:JSON.stringify({ ...data, action, ...(adminProof ? {adminProof} : {}) }),
        credentials:'omit',
        redirect:'error',
        signal:controller.signal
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
    } finally { clearTimeout(deadline); }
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
    const application = document.createElement('button');
    application.type = 'button';
    application.textContent = 'Подать заявку на обмен';
    application.addEventListener('click', () => window.TradeEnrollmentUI?.open());
    section.append(application);
    if (test.admin) {
      const review = document.createElement('button');
      review.type = 'button';
      review.textContent = 'Заявки на обмен';
      review.addEventListener('click', () => window.TradeEnrollmentUI?.review());
      section.append(review);
    }
    document.getElementById('diffs').before(section);
  }

  window.DirectTrade = { configured:Boolean(endpoint), available, manages, request, mountDemo, localOwnership, project, cachedState };
})();

(() => {
  'use strict';

  const configured = window.SVTD_CLOUD_PROGRESS?.endpoint;
  if (!configured || !crypto.subtle) return;
  let endpoint;
  try { endpoint = new URL(configured, location.href); } catch { return; }
  if (endpoint.origin !== location.origin && endpoint.protocol !== 'https:') return;

  const test = window.SVTD_DIRECT_TRADE?.test;
  const importKey = gameSaveKey + '-cloud-sign-in';
  const excluded = new Set(['accountRevision', 'lastSeen', 'lastExport', 'seenVer', 'cloudProgress', 'directTrade']);
  let busy = false;
  let timer;
  let status = '';
  let conflict = null;

  function canUse() {
    return !window.VerityTester?.isSimulating() && !accountReloading && Boolean(test || onOk());
  }

  function uid() { return test?.uid || M.fb?.uid; }
  function marker() { return M.cloudProgress?.uid === uid() ? M.cloudProgress : null; }
  function inBattle() { return cur === 'game' && G && !G.over; }
  function fromCode() { try { return sessionStorage.getItem(importKey) === '1'; } catch { return false; } }
  function clearImport() { try { sessionStorage.removeItem(importKey); } catch {} }

  function sorted(value) {
    if (Array.isArray(value)) return value.map(sorted);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
  }

  function snapshot() {
    const data = Object.fromEntries(Object.entries(M).filter(([field]) => !excluded.has(field) && field !== 'fb'));
    const { nick, fav } = M.fb || {};
    if (nick || fav) data.fb = { ...(nick ? {nick} : {}), ...(fav ? {fav} : {}) };
    if (M.directTrade?.uid === uid()) {
      const managed = new Set(M.directTrade.managed || []);
      data.own = Object.fromEntries(Object.entries(data.own).filter(([unit]) => !managed.has(unit)));
    }
    return JSON.stringify(sorted(data));
  }

  async function digest(text) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function exchange(action, revision, data) {
    const token = test?.token || await onAuth();
    const body = action === 'read' ? { action } : { action, revision, data };
    const response = await fetch(endpoint, {
      method:'POST', headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
      body:JSON.stringify(body), credentials:'omit', redirect:'error', signal:AbortSignal.timeout(10000)
    });
    const result = await response.json();
    if (!response.ok && response.status !== 409) throw Error(result.error || 'Облако временно недоступно.');
    if (!Number.isSafeInteger(result.revision)) throw Error('Облако вернуло неполный ответ.');
    return { ...result, stale:response.status === 409 };
  }

  function mark(remote, hash) {
    const previous = M.cloudProgress;
    M.cloudProgress = { uid:uid(), revision:remote.revision, hash, savedAt:remote.savedAt };
    if (!save()) {
      M.cloudProgress = previous;
      throw Error('Не удалось записать состояние синхронизации в этом браузере.');
    }
    conflict = null;
    clearImport();
  }

  async function load(remote, expectedText) {
    let trade = null;
    if (window.DirectTrade?.available()) {
      // Fetch fresh holdings after the cloud read. The backup never grants a server trade unit.
      try { trade = await DirectTrade.request('state', {}, { reconcile:false }); } catch {}
    }
    const data = { ...remote.data, own:{ ...remote.data.own } };
    if (trade?.uid === uid()) {
      for (const change of trade.changes) for (const unit of change.removed) delete data.own[unit];
      const managed = Object.keys(trade.inventory).filter(unit => Object.hasOwn(TY, unit));
      for (const unit of managed) data.own[unit] = 1;
      data.directTrade = { uid:trade.uid, revision:trade.revision, managed };
    } else if (M.directTrade?.uid === uid()) {
      data.directTrade = M.directTrade;
      for (const unit of M.directTrade.managed || []) if (M.own[unit]) data.own[unit] = 1;
    }
    const identity = M.fb;
    if (identity || data.fb) data.fb = { ...identity, ...data.fb };
    const hash = await digest(JSON.stringify(sorted(remote.data)));
    if (inBattle() || snapshot() !== expectedText) {
      conflict = remote;
      status = 'Прогресс на этом устройстве изменился. Выбери копию в меню аккаунта.';
      return;
    }
    data.cloudProgress = { uid:uid(), revision:remote.revision, hash, savedAt:remote.savedAt };
    if (accountRestore(data, 'cloud')) clearImport();
    else status = 'Не удалось сохранить облачную копию на устройстве.';
  }

  async function sync(mode = 'auto', reviewedRevision = null) {
    if (busy || !canUse() || inBattle()) return;
    if (mode === 'auto' && !marker() && !fromCode()) return;
    busy = true;
    try {
      const remote = await exchange('read');
      if (!canUse() || inBattle()) return;
      const local = snapshot();
      const hash = await digest(local);
      const known = marker();
      const dirty = known?.hash !== hash;
      const imported = fromCode();
      if (reviewedRevision !== null && reviewedRevision !== remote.revision) {
        conflict = remote;
        status = 'Облачная копия успела обновиться. Проверь её перед выбором.';
        return;
      }
      if (remote.data && imported && mode === 'auto') {
        const cloudHash = await digest(JSON.stringify(sorted(remote.data)));
        if (snapshot() === local && cloudHash === hash) {
          mark(remote, hash);
          status = 'Прогресс синхронизирован.';
        } else {
          clearImport();
          conflict = remote;
          status = 'Код и облако содержат разные версии. Проверь их перед выбором.';
          render();
        }
        return;
      }
      if (remote.data && (mode === 'load' || (known && !dirty && remote.revision > known.revision))) {
        return await load(remote, local);
      }
      if (!remote.data && mode === 'load') {
        status = 'В облаке пока нет сохранения.';
        return;
      }
      if (remote.data && mode !== 'overwrite' && (!known || remote.revision !== known.revision)) {
        conflict = remote;
        status = 'Есть две версии прогресса. Выбери, какую оставить.';
        return;
      }
      if (mode === 'inspect' || (!known && mode === 'auto')) {
        clearImport();
        status = 'Облачная копия пока не создана.';
        return;
      }
      if (mode !== 'overwrite' && known && !dirty && remote.revision) {
        status = 'Прогресс синхронизирован.';
        return;
      }
      const written = await exchange('write', remote.revision, JSON.parse(local));
      if (written.stale) {
        conflict = written;
        status = 'Другой браузер уже сохранил прогресс. Выбери, какую копию оставить.';
        return;
      }
      mark(written, await digest(JSON.stringify(sorted(written.data))));
      status = 'Прогресс синхронизирован.';
    } catch (error) {
      status = error?.message || 'Нет связи с облаком. Прогресс остался в браузере.';
    } finally {
      busy = false;
      if (document.getElementById('cloud-progress-status')) render();
    }
  }

  function changed() {
    if (!canUse() || !marker() || conflict) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 1500);
  }

  function render() {
    if (inBattle()) {
      mOpen('Облачный прогресс', '<p>Закончи бой, чтобы синхронизировать прогресс.</p>', [['Назад', accountMenu], ['Закрыть', mClose]]);
      return;
    }
    const current = marker();
    const updated = current?.savedAt ? new Date(current.savedAt).toLocaleString('ru-RU') : '';
    const copy = conflict?.data ? '<p>В этом браузере</p>'+accountProfile(M)+'<p>В облаке</p>'+accountProfile(conflict.data) : '';
    const detail = '<p>В другом браузере открой ту же ссылку и выбери «Аккаунт → Войти по коду». Подойдёт личный код этого аккаунта.</p>' +
      (updated ? '<p class="mu">Облачная копия от '+esc(updated)+'</p>' : '') + copy +
      '<p id="cloud-progress-status" role="status">'+esc(status)+'</p>';
    const actions = conflict ? [['Взять облачную копию', () => confirmChoice('load')], ['Сохранить эту копию', () => confirmChoice('overwrite')]] :
      current ? [['Синхронизировать', () => sync('auto')], ['Загрузить из облака', () => confirmChoice('load')]] :
      [['Включить и сохранить', () => sync('enable')], ['Проверить облачную копию', () => sync('inspect')]];
    mOpen('Облачный прогресс', detail, [...actions, ['Назад', accountMenu], ['Закрыть', mClose]]);
  }

  function confirmChoice(mode) {
    const reviewed = conflict?.revision ?? null;
    const description = mode === 'load' ? 'Облачная копия заменит прогресс в этом браузере.' : 'Локальная копия станет общей для этого аккаунта.';
    mOpen('Подтверди выбор', '<p>'+description+' Если хочешь сохранить текущую локальную версию отдельно, сначала скопируй её личный код.</p>', [
      ['Подтвердить', () => { render(); sync(mode, reviewed); }], ['Сохранить код', accountExport], ['Назад', render]
    ]);
  }

  window.CloudProgress = { changed, open:render };
  setTimeout(() => sync(), 700);
  setInterval(() => { if (!document.hidden && !conflict) sync(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !conflict) sync(); });
})();

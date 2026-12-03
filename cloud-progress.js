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
  const credentials = new Set(['rt','token','idtoken','refreshtoken','accesstoken','devicetoken','authtoken',
    'authorization','cookie','password','passphrase','apikey','credential','credentials','session','sessionid']);
  let busy = false;
  let timer;
  let status = '';
  let conflict = null;
  let stamping = false;
  let retryPending = false;
  let acknowledgedText = null;

  function canUse() {
    return !window.VerityTester?.isSimulating() && !accountReloading && Boolean(test || onOk());
  }

  function uid() { return test?.uid || M.fb?.uid; }
  function marker() { return M.cloudProgress?.uid === uid() ? M.cloudProgress : null; }
  function localIsCurrent() {
    try { return localStorage.getItem(gameSaveKey) === savedGameText; }
    catch { return false; }
  }
  function inBattle() { return cur === 'game' && G && !G.over; }
  function fromCode() { try { return sessionStorage.getItem(importKey) === '1'; } catch { return false; } }
  function clearImport() { try { sessionStorage.removeItem(importKey); } catch {} }

  function sorted(value, redact = false) {
    if (Array.isArray(value)) return value.map(item => sorted(item, redact));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort()
      .filter(key => !redact || !credentials.has(key.toLowerCase()))
      .map(key => [key, sorted(value[key], redact)]));
  }

  function snapshot() {
    const data = Object.fromEntries(Object.entries(M).filter(([field]) => !excluded.has(field) && field !== 'fb'));
    const nick = typeof M.fb?.nick === 'string' && M.fb.nick.length <= 64 && M.fb.nick;
    const fav = typeof M.fb?.fav === 'string' && M.fb.fav.length <= 64 && M.fb.fav;
    if (nick || fav) data.fb = { ...(nick ? {nick} : {}), ...(fav ? {fav} : {}) };
    if (M.directTrade && M.directTrade.uid === uid()) data.own = DirectTrade.localOwnership(M);
    return JSON.stringify(sorted(data, true));
  }

  async function digest(text) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function exchange(action, revision, data, keepalive = false) {
    const token = test?.token || (keepalive ? ON.tok : await onAuth());
    const body = JSON.stringify(action === 'read' ? { action } : { action, revision, data });
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method:'POST', headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
        body, credentials:'omit', redirect:'error', signal:controller.signal,
        keepalive:keepalive && new TextEncoder().encode(body).byteLength <= 60 * 1024
      });
      const result = await response.json().catch(() => null);
      if (!response.ok && response.status !== 409) throw Error(result?.error || 'Облако временно недоступно.');
      if (!Number.isSafeInteger(result?.revision) || result.revision < 0) throw Error('Облако вернуло неполный ответ.');
      return { ...result, stale:response.status === 409 };
    } finally { clearTimeout(deadline); }
  }

  function mark(remote, hash, text) {
    if (!localIsCurrent()) throw Error('Сохранение на устройстве обновилось в другой вкладке.');
    const previous = M.cloudProgress;
    M.cloudProgress = { uid:uid(), revision:remote.revision, hash, savedAt:remote.savedAt };
    stamping = true;
    try {
      if (!save()) {
        M.cloudProgress = previous;
        throw Error('Не удалось записать состояние синхронизации в этом браузере.');
      }
    } finally { stamping = false; }
    conflict = null;
    acknowledgedText = text;
    clearImport();
  }

  async function load(remote, expectedText) {
    let trade = null, tradeUnavailable = false;
    if (window.DirectTrade?.available()) {
      // Fetch fresh holdings after the cloud read. The backup never grants a server trade unit.
      try { trade = await DirectTrade.request('state', {}, { reconcile:false }); }
      catch (error) { tradeUnavailable = error.status !== 403; }
    }
    const data = { ...remote.data, own:{ ...remote.data.own } };
    if (!trade && M.directTrade && M.directTrade.uid === uid()) trade = DirectTrade.cachedState(M);
    if (tradeUnavailable && !trade) {
      status = 'Сервис обменов временно недоступен. Повтори загрузку, чтобы сохранить состав коллекции.';
      return;
    }
    if (trade?.uid === uid()) Object.assign(data, DirectTrade.project(data, trade));
    const identity = M.fb;
    if (identity || data.fb) data.fb = { ...identity, ...data.fb };
    data.seenVer = M.seenVer;
    data.lastExport = M.lastExport;
    const hash = await digest(JSON.stringify(sorted(remote.data)));
    if (!localIsCurrent()) {
      status = 'Сохранение обновилось в другой вкладке. Эта вкладка его не заменит.';
      return;
    }
    if (inBattle() || snapshot() !== expectedText) {
      conflict = remote;
      status = 'Прогресс на этом устройстве изменился. Выбери копию в меню аккаунта.';
      return;
    }
    data.cloudProgress = { uid:uid(), revision:remote.revision, hash, savedAt:remote.savedAt };
    if (accountRestore(data, 'cloud', savedGameText)) clearImport();
    else status = 'Не удалось сохранить облачную копию на устройстве.';
  }

  async function sync(mode = 'auto', reviewedRevision = null) {
    if (busy || !canUse() || inBattle()) return;
    if (mode === 'auto' && !marker() && !fromCode()) return;
    if (mode === 'auto' && conflict) return;
    busy = true;
    try {
      if (!localIsCurrent()) throw Error('Сохранение обновилось в другой вкладке. Открой её для синхронизации.');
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
      if (remote.data && mode !== 'overwrite' && (imported || !known || remote.revision !== known.revision)) {
        const cloudText = JSON.stringify(sorted(remote.data));
        const cloudHash = await digest(cloudText);
        if (snapshot() === local && cloudHash === hash) {
          mark(remote, hash, cloudText);
          status = 'Прогресс синхронизирован.';
          return;
        }
        if (imported && mode === 'auto') {
          conflict = remote;
          status = 'Код и облако содержат разные версии. Проверь их перед выбором.';
          if (!$('modal') || $('modal').classList.contains('hide')) render();
          return;
        }
      }
      if (mode === 'inspect') {
        conflict = remote.data && (dirty || remote.revision !== known?.revision) ? remote : null;
        status = conflict ? 'Облачная копия отличается. Проверь обе версии перед выбором.' :
          remote.data ? 'Прогресс синхронизирован.' : 'Облачная копия пока не создана.';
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
      if (!known && mode === 'auto') {
        clearImport();
        status = 'Облачная копия пока не создана.';
        return;
      }
      if (mode !== 'overwrite' && known && !dirty && remote.revision) {
        acknowledgedText = local;
        status = 'Прогресс синхронизирован.';
        return;
      }
      if (inBattle() || !localIsCurrent()) return;
      await upload(remote.revision, local);
    } catch (error) {
      connectionStatus(error);
    } finally {
      finish();
    }
  }

  async function upload(revision, local, keepalive = false) {
    const written = await exchange('write', revision, JSON.parse(local), keepalive);
    const storedText = written.data && JSON.stringify(sorted(written.data));
    if (written.stale && storedText !== local) {
      conflict = written;
      status = 'Другой браузер уже сохранил прогресс. Выбери, какую копию оставить.';
      return;
    }
    mark(written, await digest(storedText), storedText);
    retryPending = snapshot() !== local;
    status = retryPending ? 'Есть новые изменения для синхронизации.' : 'Прогресс синхронизирован.';
  }

  function connectionStatus(error) {
    status = error?.name === 'TypeError' || error?.name === 'AbortError' || !navigator.onLine
      ? 'Нет связи с облаком. Прогресс остался на этом устройстве.' : error?.message || 'Облако временно недоступно.';
  }

  function finish() {
    busy = false;
    if (retryPending && !conflict) {
      retryPending = false;
      changed();
    }
    if (document.getElementById('cloud-progress-status')) render();
  }

  async function flush() {
    const known = marker();
    if (!known || !canUse() || conflict || !localIsCurrent() || !navigator.onLine) return;
    if (busy) {
      retryPending = true;
      return;
    }
    if (!test && (!ON.tok || Date.now() >= ON.exp - 60_000)) return;
    clearTimeout(timer);
    busy = true;
    try {
      const local = snapshot();
      const dirty = acknowledgedText === null ? await digest(local) !== known.hash : local !== acknowledgedText;
      if (dirty && localIsCurrent()) await upload(known.revision, local, true);
    } catch (error) {
      connectionStatus(error);
    } finally { finish(); }
  }

  function changed() {
    if (stamping || !canUse() || !marker() || conflict) return;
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
    const copy = conflict?.data ? '<p>На этом устройстве</p>'+accountProfile(M)+'<p>В облаке · '+esc(new Date(conflict.savedAt).toLocaleString('ru-RU'))+'</p>'+accountProfile(conflict.data) : '';
    const detail = '<p>В другом браузере открой ту же ссылку и выбери «Аккаунт → Войти по коду». Подойдёт личный код этого аккаунта.</p>' +
      (updated ? '<p class="mu">Облачная копия от '+esc(updated)+'</p>' : '') + copy +
      '<p id="cloud-progress-status" role="status">'+esc(status || (current ? 'Облачное сохранение включено.' : 'Облачное сохранение пока выключено.'))+'</p>';
    const actions = conflict ? [['Взять облачную копию', () => confirmChoice('load')], ['Сохранить эту копию', () => confirmChoice('overwrite')]] :
      current ? [['Синхронизировать', () => sync('auto')], ['Проверить облачную копию', () => sync('inspect')]] :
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

  window.CloudProgress = { changed, flush, open:render };
  setTimeout(() => sync(), 700);
  setInterval(() => { if (!document.hidden && !conflict) sync(); }, 45000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else sync(); });
  window.addEventListener('pagehide', flush);
  window.addEventListener('online', () => sync());
})();

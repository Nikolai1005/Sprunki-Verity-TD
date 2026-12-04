/* The seasonal board uses the game's existing per-player, monotonic leaderboard. */
(() => {
  'use strict';

  const boardPath = 'lb/lantern-2026';
  const scoreLimit = 144;
  const rainText = 'Хранители, над базой Фонаря пряничный дождь! Успейте поймать пряник!';
  const rainDuration = 60000;
  const offline = 'Для общего рейтинга подключись к онлайну с игровым ником.';
  let feedback = '';
  let lastPublished = {uid:null, score:0};
  let activeRain = null;
  let trainingRain = 0;

  function isolated(session) {
    return session.rehearse === true || window.WINTER_PREVIEW === true;
  }

  function connected() {
    return typeof onOk === 'function' && onOk() && !!M.fb?.nick && !ON.ban;
  }

  function status(session) {
    if (isolated(session)) return 'В репетиции виден только твой результат.';
    return connected() ? feedback : offline;
  }

  function liveWindow() {
    if (window.WINTER_PREVIEW) return null;
    return window.LanternLedger?.windowAt();
  }

  function allowRain() {
    return liveWindow()?.phase === 'mission';
  }

  function rainCurrent() {
    return activeRain && Date.now() < activeRain.expiresAt && allowRain() ? activeRain : null;
  }

  // Firebase push keys survive polling, page reloads and delivery to different devices.
  function readRain(id, command) {
    if (command?.ty !== 'msg' || command.x !== rainText || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,70}$/.test(id)) return null;
    const slot = liveWindow();
    if (slot?.phase !== 'mission') return null;
    const now = slot.now;
    const at = command.t;
    if (!Number.isFinite(at) || at < slot.startsAt || at >= slot.shopAt || at > now + 5000) return null;
    const expiresAt = Math.min(at + rainDuration, slot.shopAt);
    if (now >= expiresAt) return null;
    if (activeRain && (activeRain.at > at || activeRain.at === at && activeRain.id > 'rain-' + id)) return null;
    activeRain = {id:'rain-' + id, at, expiresAt, endsAt:expiresAt};
    return activeRain;
  }

  function restoreRain(id, command) {
    if (command?.x !== rainText || activeRain?.id === 'rain-' + id) return;
    const rain = readRain(id, command);
    if (rain) window.LanternEvent?.announce(command.x, 'gingerbread', rain);
  }

  function receive(text, metadata) {
    const slot = liveWindow();
    if (!slot || (slot.phase !== 'mission' && slot.phase !== 'shop')) return;
    if (text === rainText) {
      const rain = readRain(metadata?.id, {ty:'msg', x:text, t:metadata?.at});
      if (rain) window.LanternEvent?.announce(text, 'gingerbread', rain);
    } else {
      window.LanternEvent?.announce(text, 'message', metadata);
    }
  }

  function practiceRain(session) {
    const slot = session.window();
    if (session.rehearse !== true || slot.phase !== 'mission') return null;
    const expiresAt = Math.min(slot.now + rainDuration, slot.shopAt);
    return {id:'practice-rain-' + (++trainingRain), expiresAt, endsAt:expiresAt};
  }

  async function publish(session) {
    if (isolated(session) || !connected()) return false;
    const score = session.state().earned;
    if (!Number.isSafeInteger(score) || score <= 0 || score > scoreLimit) return false;
    try {
      await onAuth();
      const uid = ON.uid;
      if (!uid || !connected()) return false;
      if (lastPublished.uid === uid && lastPublished.score >= score) return true;
      const path = boardPath + '/' + uid;
      for (let attempt = 0; attempt < 3; attempt++) {
        const old = await db(path, {etag:true});
        if (!old.ok || !old.etag || ON.uid !== uid) break;
        if (Number.isSafeInteger(old.j?.w) && old.j.w >= score) {
          lastPublished = {uid, score:old.j.w};
          return true;
        }
        const body = {n:M.fb.nick, c:onCode(uid), w:score, k:0, t:{'.sv':'timestamp'}};
        const saved = await db(path, {m:'PUT', b:body, ifMatch:old.etag});
        if (saved.ok) {
          lastPublished = {uid, score};
          return true;
        }
        if (saved.st !== 412) break;
      }
    } catch { /* The local event save remains authoritative for purchases. */ }
    feedback = 'Результат сохранён у тебя. Обнови рейтинг, чтобы повторить отправку.';
    return false;
  }

  async function board(session) {
    if (isolated(session)) {
      const score = session.state().earned;
      return score > 0 ? [{name:'Ты', score}] : [];
    }
    if (!connected()) return [];
    const earned = session.state().earned;
    const synced = !earned || await publish(session);
    try {
      const result = await db(boardPath, {q:qs('orderBy','w') + '&' + qs('limitToLast',50)});
      if (result.ok) {
        if (synced) feedback = '';
        return Object.values(result.j || {})
          .filter(row => typeof row?.n === 'string' && row.n.trim() && Number.isSafeInteger(row.w) && row.w > 0 && row.w <= scoreLimit)
          .map(row => ({name:row.n.trim().slice(0,32), score:row.w}))
          .sort((a,b) => b.score - a.score || a.name.localeCompare(b.name, 'ru'));
      }
    } catch { /* An empty board must not be presented as a successful response. */ }
    feedback = 'Не удалось загрузить общий рейтинг. Можно обновить его позже.';
    return [];
  }

  window.LanternOnline = {board, publish, status, rainText, rainCurrent, restoreRain, receive, practiceRain, allowRain};
})();

(() => {
  'use strict';

  const options = Object.freeze([
    Object.freeze({id: 'legacy-verity', label: 'Переработка старых Верити'}),
    Object.freeze({id: 'new-modes', label: 'Новые режимы'}),
    Object.freeze({id: 'winter-event', label: 'Зимний ивент'}),
    Object.freeze({id: 'trading', label: 'Улучшение торговли'}),
    Object.freeze({id: 'new-bosses', label: 'Новые боссы'})
  ]);
  const poll = Object.freeze({
    title: 'Голосование недели',
    question: 'Какое обновление вы хотите увидеть следующим?',
    options
  });
  const limits = Object.freeze({title: 72, body: 600, submissions: 30});
  const types = Object.freeze({idea: 'Идея', bug: 'Ошибка'});
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const moscowOffset = 3 * hour;
  const preview = window.WINTER_PREVIEW === true;
  const profile = preview
    ? (/^[a-z0-9_-]{1,24}$/.test(window.WINTER_PREVIEW_PROFILE || '') ? window.WINTER_PREVIEW_PROFILE : null)
    : 'local';
  const votePrefix = (preview ? 'svtd-winter-preview' : 'svtd') + '-community-center-v1:vote:';
  const voteKey = votePrefix + profile;
  const outboxKey = preview
    ? (profile ? window.winterPreviewKey('community-center-outbox-v1') : null)
    : 'svtd-community-center-v1:outbox';
  const endpoint = serviceOrigin(window.SVTD_COMMUNITY_ENDPOINT);
  const changes = new EventTarget();
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', dateStyle: 'medium', timeStyle: 'short'
  });
  let remotePoll = null;
  let pollError = '';
  let pendingPoll;
  let pollRevision = 0;

  function serviceOrigin(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password ||
          url.pathname !== '/' || url.search || url.hash) return null;
      return url.origin;
    } catch { return null; }
  }

  function week(now = Date.now()) {
    const moscow = new Date(now + moscowOffset);
    const daysSinceMonday = (moscow.getUTCDay() + 6) % 7;
    moscow.setUTCHours(0, 0, 0, 0);
    moscow.setUTCDate(moscow.getUTCDate() - daysSinceMonday);
    return {weekId: moscow.toISOString().slice(0, 10), endsAt: moscow.getTime() + 7 * day - moscowOffset};
  }

  function validOption(id) {
    return options.some(option => option.id === id);
  }

  function validType(type) {
    return type === 'idea' || type === 'bug';
  }

  function parse(value) {
    try { return JSON.parse(value); }
    catch { return null; }
  }

  function validSubmission(entry) {
    return /^[a-f0-9-]{32,36}$/.test(entry?.id || '') && validType(entry.type) &&
      typeof entry.title === 'string' && entry.title.length > 0 && entry.title.length <= limits.title &&
      typeof entry.body === 'string' && entry.body.length > 0 && entry.body.length <= limits.body &&
      Number.isFinite(entry.createdAt) && entry.createdAt >= 0 && entry.createdAt <= 8640000000000000;
  }

  function loadSubmissions() {
    if (!outboxKey) return [];
    const parsed = parse(localStorage.getItem(outboxKey));
    return Array.isArray(parsed) ? parsed.filter(validSubmission).slice(0, limits.submissions) : [];
  }

  function getState() {
    const state = {
      ...week(),
      vote: null,
      totals: Object.fromEntries(options.map(({id}) => [id, 0])),
      total: 0,
      submissions: [],
      storageAvailable: false,
      votingAvailable: false,
      pollError
    };
    if (!profile) return state;
    try {
      state.submissions = loadSubmissions();
      if (!endpoint) {
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);
          if (!key?.startsWith(votePrefix)) continue;
          const participant = key.slice(votePrefix.length);
          if (!/^[a-z0-9_-]{1,24}$/.test(participant)) continue;
          const row = parse(localStorage.getItem(key));
          if (row?.weekId !== state.weekId || !validOption(row.optionId)) continue;
          state.totals[row.optionId]++;
          state.total++;
          if (key === voteKey) state.vote = row.optionId;
        }
      }
      state.storageAvailable = true;
    } catch { /* Online polling can still work with browser storage blocked. */ }
    if (!endpoint) state.votingAvailable = state.storageAvailable;
    else if (remotePoll && remotePoll.uid === window.ON?.uid && !pollError) {
      Object.assign(state, remotePoll.snapshot, {votingAvailable: true});
    }
    return state;
  }

  function announce() {
    changes.dispatchEvent(new Event('change'));
  }

  function fail(message, status = 0) {
    return {ok: false, message, status};
  }

  async function request(path, method = 'GET', body) {
    if (typeof window.onOk !== 'function' || !window.onOk() || typeof window.onAuth !== 'function') {
      return fail('Подключение игрового профиля недоступно.');
    }
    let token;
    try { token = await window.onAuth(); }
    catch { return fail('Не удалось подключить игровой профиль. Попробуй ещё раз.'); }
    const uid = window.ON?.uid;
    if (!uid || !token) return fail('Подключение игрового профиля недоступно.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const headers = {Authorization: 'Bearer ' + token};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const result = await fetch(endpoint + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
      });
      const data = await result.json().catch(() => null);
      if (result.ok) return {ok: true, data, uid};
      return fail(typeof data?.message === 'string' && data.message.length <= 240
        ? data.message : 'Сервис сообщества временно недоступен. Попробуй ещё раз.', result.status);
    } catch {
      return fail('Сервис сообщества временно недоступен. Попробуй ещё раз.');
    } finally { clearTimeout(timeout); }
  }

  function pollSnapshot(data) {
    const {weekId,endsAt,vote,total,totals} = data || {};
    if (typeof weekId !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekId) ||
        !Number.isSafeInteger(endsAt) || endsAt < 0 || endsAt > 8640000000000000 ||
        (vote !== null && !validOption(vote)) || !Number.isSafeInteger(total) || total < 0 ||
        !options.every(option => Number.isSafeInteger(totals?.[option.id]) && totals[option.id] >= 0)) return null;
    return {weekId,endsAt,vote,total,totals: Object.fromEntries(options.map(({id}) => [id, totals[id]]))};
  }

  function updatePoll(result, revision) {
    const snapshot = result.ok ? pollSnapshot(result.data) : null;
    const updated = snapshot ? result : result.ok ? fail('Ответ голосования повреждён. Попробуй ещё раз.') : result;
    if (revision !== pollRevision) return updated;
    pollError = updated.ok ? '' : updated.message;
    if (snapshot) remotePoll = {snapshot, uid: result.uid};
    announce();
    return updated;
  }

  function refresh() {
    if (!endpoint) return Promise.resolve({ok: true});
    if (pendingPoll) return pendingPoll;
    const revision = ++pollRevision;
    pendingPoll = request('/v1/poll').then(result => updatePoll(result, revision)).finally(() => { pendingPoll = null; });
    return pendingPoll;
  }

  function readInbox(before) {
    if (!endpoint) return Promise.resolve(fail('Почта сообщества недоступна.'));
    const query = Number.isSafeInteger(before) && before > 0 ? '?before=' + before : '';
    return request('/v1/inbox' + query);
  }

  async function change(key, update) {
    if (!profile) return fail('Для сохранения нужен действующий тестовый профиль.');
    try {
      const result = await (navigator.locks ? navigator.locks.request(key, update) : update());
      if (result.ok) announce();
      return result;
    } catch {
      return fail('Браузер не смог сохранить изменения. Проверь доступ к локальному хранилищу.');
    }
  }

  async function vote(optionId, weekId) {
    if (!validOption(optionId)) return fail('Выбери один из вариантов голосования.');
    if (endpoint) {
      const result = await request('/v1/vote', 'PUT', {weekId, optionId});
      if (result.status === 409) {
        if (pendingPoll) await pendingPoll;
        await refresh();
        return result;
      }
      if (!result.ok) return result;
      return updatePoll(result, ++pollRevision);
    }
    return change(voteKey, () => {
      const current = week();
      if (typeof weekId === 'string' && current.weekId !== weekId) {
        return fail('Началось новое голосование. Выбери вариант ещё раз.');
      }
      localStorage.setItem(voteKey, JSON.stringify({weekId: current.weekId, optionId}));
      return {ok: true};
    });
  }

  function clean(value, keepLines) {
    if (typeof value !== 'string') return '';
    const text = value.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    return (keepLines ? text : text.replace(/\s+/g, ' ')).trim();
  }

  function feedbackId(id) {
    // Older browsers saved draft IDs as 32 hex digits.
    return id.replace(/^([a-f0-9]{8})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{12})$/, '$1-$2-$3-$4-$5');
  }

  function submit({type, title, body} = {}) {
    return change(outboxKey, () => {
      if (!validType(type)) return fail('Выбери, что ты хочешь сохранить.');
      const cleanTitle = clean(title, false);
      const cleanBody = clean(body, true);
      if (!cleanTitle || !cleanBody) return fail('Заполни заголовок и описание.');
      if (cleanTitle.length > limits.title || cleanBody.length > limits.body) {
        return fail(`Максимум ${limits.title} символа в заголовке и ${limits.body} в описании.`);
      }
      const entries = loadSubmissions();
      const previous = entries.find(entry => entry.type === type && entry.title === cleanTitle && entry.body === cleanBody);
      if (previous) return {ok: true, submission: previous, alreadySaved: true};
      if (entries.length >= limits.submissions) return fail('Черновики заполнены. Скачай или удали старые записи.');
      const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() :
        feedbackId(Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join(''));
      const submission = {id, type, title: cleanTitle, body: cleanBody, createdAt: Date.now()};
      localStorage.setItem(outboxKey, JSON.stringify([submission, ...entries]));
      return {ok: true, submission};
    });
  }

  function remove(id) {
    return change(outboxKey, () => {
      const entries = loadSubmissions();
      const remaining = entries.filter(entry => entry.id !== id);
      if (remaining.length === entries.length) return fail('Эта запись уже удалена.');
      if (remaining.length) localStorage.setItem(outboxKey, JSON.stringify(remaining));
      else localStorage.removeItem(outboxKey);
      return {ok: true};
    });
  }

  async function send(id) {
    if (!endpoint) return fail('Отправка недоступна в этой версии.');
    let submission;
    try { submission = loadSubmissions().find(entry => entry.id === id); }
    catch { return fail('Браузер не смог открыть черновик.'); }
    if (!submission) return fail('Черновик уже удалён.');
    if (['received', 'queued'].includes(submission.delivery)) return {ok: true, received: true};
    const {type,title,body} = submission;
    const requestId = feedbackId(id);
    const response = await request('/v1/feedback', 'POST', {id:requestId,type,title,body});
    if (!response.ok) return response;
    if (response.data?.ok !== true || response.data.id !== requestId || response.data.status !== 'received') {
      return fail('Ответ об отправке повреждён. Попробуй ещё раз.');
    }
    const local = await change(outboxKey, () => {
      const entries = loadSubmissions().map(entry => entry.id === id ? {...entry, delivery: 'received'} : entry);
      if (entries.length) localStorage.setItem(outboxKey, JSON.stringify(entries));
      return {ok: true};
    });
    return {ok: true, received: true, local: local.ok};
  }

  function exportSubmissions(id) {
    const entries = getState().submissions.filter(entry => id == null || entry.id === id);
    if (!entries.length) return null;
    const sections = entries.map(({type, title, body, createdAt}) =>
      `${types[type]} · ${dateFormat.format(createdAt)} (МСК)\n${title}\n\n${body}`
    );
    return {filename: 'svtd-community-feedback.txt', text: `Sprunki Verity TD — Центр сообщества\n\n${sections.join('\n\n──────────\n\n')}\n`};
  }

  function subscribe(listener) {
    const notify = () => listener(getState());
    changes.addEventListener('change', notify);
    return () => changes.removeEventListener('change', notify);
  }

  window.addEventListener('storage', event => {
    if (event.key === null || event.key === outboxKey || event.key?.startsWith(votePrefix)) announce();
  });

  window.CommunityCenterStore = Object.freeze({
    poll, limits, online: Boolean(endpoint), getState, refresh, vote, submit, send, remove, exportSubmissions, subscribe, readInbox
  });
})();

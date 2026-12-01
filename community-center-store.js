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
  const changes = new EventTarget();
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', dateStyle: 'medium', timeStyle: 'short'
  });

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
      storageAvailable: false
    };
    if (!profile) return state;
    try {
      state.submissions = loadSubmissions();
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
      state.storageAvailable = true;
    } catch { /* The same read-only interface stays available with blocked browser storage. */ }
    return state;
  }

  function announce() {
    changes.dispatchEvent(new Event('change'));
  }

  function fail(message) {
    return {ok: false, message};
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

  function vote(optionId, weekId) {
    return change(voteKey, () => {
      const current = week();
      if (typeof weekId === 'string' && current.weekId !== weekId) {
        return fail('Началось новое голосование. Выбери вариант ещё раз.');
      }
      if (!validOption(optionId)) return fail('Выбери один из вариантов голосования.');
      localStorage.setItem(voteKey, JSON.stringify({weekId: current.weekId, optionId}));
      return {ok: true};
    });
  }

  function clean(value, keepLines) {
    if (typeof value !== 'string') return '';
    const text = value.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    return (keepLines ? text : text.replace(/\s+/g, ' ')).trim();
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
        Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join('');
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

  window.CommunityCenterStore = Object.freeze({poll, limits, getState, vote, submit, remove, exportSubmissions, subscribe});
})();

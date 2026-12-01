(() => {
  'use strict';

  const store = window.CommunityCenterStore;
  const panel = document.getElementById('community-inbox');
  if (!store?.online || !panel) return;

  const date = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', year: 'numeric'
  });
  const localeNumber = new Intl.NumberFormat('ru-RU');
  const feedbackTypes = {bug: 'Жалоба', idea: 'Идея'};
  panel.innerHTML = `
    <details class="mls ci-pane">
      <summary id="community-inbox-title">Жалобы и голосования</summary>
      <p class="ci-status" role="status"></p>
      <div class="ci-messages"></div>
      <div class="row ci-controls">
        <button type="button" class="mkbtn ci-refresh">Обновить</button>
        <button type="button" class="mkbtn ci-more" hidden>Загрузить ещё</button>
      </div>
    </details>`;
  const pane = panel.querySelector('details');
  const status = panel.querySelector('.ci-status');
  const messages = panel.querySelector('.ci-messages');
  const refresh = panel.querySelector('.ci-refresh');
  const more = panel.querySelector('.ci-more');
  const received = new Set();
  let activeUser;
  let nextBefore = null;
  let requestId = 0;
  let busy = false;
  let denied = false;

  function adminUser() {
    const session = window.ON;
    return session?.adm && !session.ban && typeof session.uid === 'string' ? session.uid : null;
  }

  function node(tag, value, className = '') {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  function positiveDate(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
  }

  function feedbackContent(payload) {
    if (!Object.hasOwn(feedbackTypes, payload?.type) ||
        typeof payload.title !== 'string' || typeof payload.body !== 'string') return null;
    return {
      heading: payload.title,
      label: feedbackTypes[payload.type],
      contents: node('p', payload.body, 'ci-feedback')
    };
  }

  function weeklyContent(payload) {
    if (typeof payload?.weekId !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(payload.weekId) ||
        !positiveDate(payload.endsAt) || !Number.isSafeInteger(payload.total) || payload.total < 0 ||
        !payload.totals || typeof payload.totals !== 'object') return null;
    const start = Date.parse(payload.weekId + 'T00:00:00+03:00');
    if (!Number.isFinite(start)) return null;
    const counts = document.createElement('dl');
    counts.className = 'ci-counts';
    for (const {id,label} of store.poll.options) {
      const count = payload.totals[id];
      if (!Number.isSafeInteger(count) || count < 0) return null;
      counts.append(node('dt', label), node('dd', localeNumber.format(count)));
    }
    const contents = document.createElement('div');
    contents.append(node('p', 'Всего голосов: ' + localeNumber.format(payload.total)), counts);
    return {
      heading: 'Итоги голосования',
      label: date.format(start) + ' — ' + date.format(payload.endsAt - 1),
      contents
    };
  }

  function addEntry(entry) {
    if (!entry || !['string','number'].includes(typeof entry.id) || !positiveDate(entry.createdAt)) return;
    const key = String(entry.id);
    if (received.has(key)) return;
    const detail = entry.kind === 'feedback' ? feedbackContent(entry.payload)
      : entry.kind === 'weekly' ? weeklyContent(entry.payload) : null;
    if (!detail) return;
    received.add(key);
    const card = document.createElement('article');
    card.className = 'ci-message';
    card.append(node('p', detail.label + ' · ' + date.format(entry.createdAt), 'ci-meta'),
      node('h3', detail.heading), detail.contents);
    messages.append(card);
  }

  function updateButtons() {
    pane.setAttribute('aria-busy', String(busy));
    refresh.disabled = busy;
    more.hidden = nextBefore === null;
    more.disabled = busy;
  }

  function clearEntries() {
    received.clear();
    nextBefore = null;
    messages.replaceChildren();
  }

  function render() {
    const viewer = adminUser();
    if (viewer !== activeUser) {
      activeUser = viewer;
      denied = false;
      busy = false;
      requestId++;
      pane.open = false;
      status.textContent = '';
      clearEntries();
      updateButtons();
    }
    panel.hidden = !viewer || denied;
  }

  async function load(append = false) {
    render();
    if (panel.hidden || busy || (append && nextBefore === null)) return;
    const currentRequest = ++requestId;
    const before = append ? nextBefore : undefined;
    busy = true;
    status.textContent = 'Загрузка почты…';
    updateButtons();
    const response = await store.readInbox(before);
    render();
    if (currentRequest !== requestId) return;
    busy = false;
    updateButtons();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        denied = true;
        clearEntries();
        render();
        return;
      }
      status.textContent = response.message || 'Не удалось загрузить почту сообщества. Попробуй ещё раз.';
      return;
    }
    if (response.uid !== activeUser || !Array.isArray(response.data?.entries)) {
      status.textContent = 'Не удалось проверить ответ почты сообщества.';
      return;
    }
    if (!append) clearEntries();
    response.data.entries.forEach(addEntry);
    const cursor = response.data.nextBefore;
    nextBefore = Number.isSafeInteger(cursor) && cursor > 0 && (before === undefined || cursor < before)
      ? cursor : null;
    status.textContent = received.size ? '' : 'Пока нет жалоб, идей и итогов голосования.';
    updateButtons();
  }

  pane.addEventListener('toggle', () => { if (pane.open) load(); });
  refresh.addEventListener('click', () => load());
  more.addEventListener('click', () => load(true));
  window.CommunityInbox = Object.freeze({render});
  render();
})();

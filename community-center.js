(() => {
  'use strict';

  const store = window.CommunityCenterStore;
  if (!store) return;

  const types = {
    idea: { action: 'Предложить свою идею', label: 'Идея', title: 'Коротко назови идею', body: 'Что стоит добавить или улучшить?', hint: 'Расскажи, как это будет работать и почему это понравится игрокам.' },
    bug: { action: 'Сообщить об ошибке', label: 'Ошибка', title: 'Что сломалось?', body: 'Как повторить ошибку?', hint: 'Опиши экран или режим, действия и то, что произошло.' }
  };
  const date = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', year: 'numeric' });
  const button = (label, className = '') => Object.assign(document.createElement('button'), { type: 'button', textContent: label, className });
  const dialog = Object.assign(document.createElement('dialog'), { id: 'community-center' });
  dialog.setAttribute('aria-labelledby', 'community-title');
  dialog.innerHTML = `
    <div class="cc-shell">
      <div class="cc-hero">
        <div class="cc-heading">
          <div class="cc-emblem" aria-hidden="true"><i></i><i></i><i></i></div>
          <div><p class="cc-brand">SVTD COMMUNITY CENTER</p><h2 id="community-title">Центр сообщества</h2></div>
        </div>
        <button type="button" class="cc-close" aria-label="Закрыть Центр сообщества" autofocus>×</button>
      </div>
      <div class="cc-layout">
        <section class="cc-card cc-poll" aria-labelledby="cc-poll-title">
          <h3 id="cc-poll-title"></h3>
          <p class="cc-date"></p>
          <form id="cc-vote-form">
            <fieldset>
              <legend></legend>
              <div class="cc-options"></div>
            </fieldset>
            <div class="cc-vote-footer">
              <button type="submit" class="cc-primary">Сохранить голос</button>
              <p class="cc-vote-status" role="status"></p>
            </div>
          </form>
          <details class="cc-results" hidden>
            <summary>Итоги в этом браузере</summary>
            <ul></ul>
          </details>
        </section>
        <section class="cc-card cc-community" aria-labelledby="cc-community-title">
          <h3 id="cc-community-title">Связь с разработкой</h3>
          <p class="cc-local">В закрытом тесте голос и сообщения сохраняются в браузере. Сообщения можно скачать файлом.</p>
          <div class="cc-actions">
            <button type="button" class="cc-action cc-idea" data-cc-form="idea" aria-controls="cc-feedback" aria-expanded="false"><span aria-hidden="true"></span>${types.idea.action}</button>
            <button type="button" class="cc-action cc-bug" data-cc-form="bug" aria-controls="cc-feedback" aria-expanded="false"><span aria-hidden="true"></span>${types.bug.action}</button>
          </div>
          <form id="cc-feedback" class="cc-feedback" hidden>
            <label for="cc-subject"></label><input id="cc-subject" name="title" type="text" required>
            <label for="cc-message"></label><textarea id="cc-message" name="body" rows="4" required aria-describedby="cc-feedback-hint"></textarea>
            <p id="cc-feedback-hint" class="cc-hint"></p>
            <div class="cc-form-controls"><button type="submit" class="cc-primary">Сохранить</button><button type="button" class="cc-cancel">Отмена</button></div>
          </form>
          <p class="cc-feedback-status" role="status"></p>
          <details class="cc-roadmap">
            <summary>Планы разработки</summary>
            <ol>
              <li><small>Сейчас · Закрытый тест</small><strong>Старые Верити и первый бой</strong><span>Проверим обе фазы после ребаланса, обучение новичков и загрузку старых сохранений.</span></li>
              <li><small>Следующий этап · Запланировано</small><strong>Ледяные экспедиции</strong><span>Проверим все 12 этапов, темп получения янтаря и совместный финал на двух устройствах.</span></li>
              <li><small>После экспедиций · Запланировано</small><strong>Сердце праздника</strong><span>Отдельно проверим переход к новогодней главе, общую ёлку и мастерскую подарков.</span></li>
              <li><small>После зимних глав · На обсуждении</small><strong>Одно улучшение по отзывам игроков</strong><span>Выберем тему для следующего обновления по отзывам. Общее голосование и сбор идей между устройствами требуют отдельного согласования.</span></li>
            </ol>
            <p class="cc-hint">Даты релиза появятся после проверок и согласования. Максимум одно крупное обновление в неделю.</p>
          </details>
          <details class="cc-saved" hidden>
            <summary>Мои сообщения <span></span></summary>
            <div class="cc-submissions"></div>
            <button type="button" class="cc-download">Скачать сообщения</button>
          </details>
        </section>
      </div>
    </div>`;
  document.body.append(dialog);

  const find = (selector) => dialog.querySelector(selector);
  const poll = find('#cc-vote-form');
  const voteButton = poll.querySelector('button');
  const voteStatus = find('.cc-vote-status');
  const results = find('.cc-results');
  const feedback = find('#cc-feedback');
  const feedbackStatus = find('.cc-feedback-status');
  const subject = find('#cc-subject');
  const message = find('#cc-message');
  const saved = find('.cc-saved');
  const formSubmits = {};
  const drafts = new Map();
  let currentWeek;
  let savedVote;
  let activeForm;
  let opener;
  let weekTimer;
  let voting = false;
  let sending = false;
  const submitButton = feedback.querySelector('[type=submit]');

  find('#cc-poll-title').textContent = store.poll.title;
  poll.querySelector('legend').textContent = store.poll.question;
  subject.maxLength = store.limits.title;
  message.maxLength = store.limits.body;
  const labels = new Map(store.poll.options.map(option => [option.id, option.label]));
  const voteInputs = new Map();
  const options = find('.cc-options');
  for (const [id, label] of labels) {
    const row = document.createElement('label');
    row.className = 'cc-option';
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'option', value: id });
    const text = Object.assign(document.createElement('span'), { textContent: label });
    row.append(input, text);
    options.append(row);
    voteInputs.set(id, input);
  }

  function updateVoteButton(state) {
    const selected = poll.elements.option.value;
    voteButton.textContent = state.vote ? 'Изменить голос' : 'Сохранить голос';
    voteButton.disabled = voting || !state.storageAvailable || !selected || selected === state.vote;
  }

  function setStatus(node, text, error = false) {
    node.textContent = text;
    node.classList.toggle('cc-error', error);
  }

  function showSubmissions(submissions) {
    saved.hidden = !submissions.length;
    saved.querySelector('summary span').textContent = submissions.length ? '· ' + submissions.length : '';
    const list = saved.querySelector('.cc-submissions');
    list.replaceChildren();
    for (const entry of submissions) {
      const row = document.createElement('article');
      const heading = Object.assign(document.createElement('h4'), { textContent: entry.title });
      const meta = Object.assign(document.createElement('p'), { textContent: types[entry.type].label + ' · ' + date.format(entry.createdAt), className: 'cc-hint' });
      const body = Object.assign(document.createElement('p'), { textContent: entry.body, className: 'cc-saved-body' });
      const remove = button('Удалить', 'cc-remove');
      remove.setAttribute('aria-label', 'Удалить сообщение «' + entry.title + '»');
      remove.addEventListener('click', async () => {
        if (!window.confirm('Удалить это сообщение из тестового профиля?')) return;
        const response = await store.remove(entry.id);
        render();
        setStatus(feedbackStatus, response.ok ? 'Сообщение удалено.' : response.message, !response.ok);
        if (!dialog.open) return;
        if (saved.hidden) formSubmits[entry.type].focus();
        else saved.querySelector('summary').focus();
      });
      row.append(heading, meta, body, remove);
      list.append(row);
    }
  }

  function render() {
    const state = store.getState();
    if (currentWeek !== state.weekId || savedVote !== state.vote) {
      currentWeek = state.weekId;
      savedVote = state.vote;
      for (const [id, input] of voteInputs) input.checked = state.vote === id;
    }
    const ends = date.format(state.endsAt);
    find('.cc-date').textContent = 'До ' + ends + ', 00:00 МСК';
    poll.querySelector('fieldset').disabled = voting || !state.storageAvailable;
    updateVoteButton(state);
    submitButton.disabled = sending || !state.storageAvailable;
    setStatus(voteStatus, state.storageAvailable
      ? (state.vote ? 'Твой голос: ' + labels.get(state.vote) : '')
      : 'Хранилище браузера недоступно.', !state.storageAvailable);
    const list = results.querySelector('ul');
    list.replaceChildren();
    results.hidden = !state.total;
    if (state.total) {
      for (const [id, label] of labels) {
        const row = document.createElement('li');
        row.append(Object.assign(document.createElement('span'), { textContent: label }),
          Object.assign(document.createElement('strong'), { textContent: String(state.totals[id] || 0) }));
        list.append(row);
      }
    }
    showSubmissions(state.submissions);
  }

  poll.addEventListener('change', () => updateVoteButton(store.getState()));
  poll.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = poll.elements.option.value;
    if (voting || !labels.has(id)) return;
    voting = true;
    poll.querySelector('fieldset').disabled = true;
    updateVoteButton(store.getState());
    const response = await store.vote(id, currentWeek);
    voting = false;
    render();
    if (!response.ok) setStatus(voteStatus, response.message, true);
  });

  function selectForm(type) {
    if (activeForm) drafts.set(activeForm, { subject: subject.value, message: message.value });
    activeForm = type;
    for (const [key, toggle] of Object.entries(formSubmits)) toggle.setAttribute('aria-expanded', String(key === type));
    feedback.hidden = !type;
    if (!type) return;
    const { title, body, hint } = types[type];
    const draft = drafts.get(type);
    subject.value = draft?.subject || '';
    message.value = draft?.message || '';
    feedback.querySelector('label[for="cc-subject"]').textContent = title;
    feedback.querySelector('label[for="cc-message"]').textContent = body;
    find('#cc-feedback-hint').textContent = hint;
    submitButton.textContent = type === 'idea' ? 'Сохранить идею' : 'Сохранить баг-репорт';
    setStatus(feedbackStatus, '');
    subject.focus();
  }

  for (const toggle of dialog.querySelectorAll('[data-cc-form]')) {
    const type = toggle.dataset.ccForm;
    formSubmits[type] = toggle;
    toggle.addEventListener('click', () => {
      if (sending) return;
      selectForm(activeForm === type ? null : type);
    });
  }
  find('.cc-cancel').addEventListener('click', () => {
    if (sending) return;
    const previous = activeForm;
    selectForm(null);
    formSubmits[previous]?.focus();
  });
  feedback.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!activeForm || sending) return;
    const type = activeForm;
    sending = true;
    submitButton.disabled = true;
    const response = await store.submit({ type, title: subject.value, body: message.value });
    sending = false;
    render();
    if (!response.ok) return setStatus(feedbackStatus, response.message, true);
    feedback.reset();
    selectForm(null);
    drafts.delete(type);
    setStatus(feedbackStatus, 'Сохранено в «Мои сообщения».');
    if (dialog.open) formSubmits[type].focus();
  });

  find('.cc-download').addEventListener('click', () => {
    const data = store.exportSubmissions();
    if (!data) return;
    const url = URL.createObjectURL(new Blob([data.text], { type: 'text/plain;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: data.filename });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  store.subscribe(() => { if (dialog.open) render(); });
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-community-open]');
    if (!trigger || dialog.open || typeof dialog.showModal !== 'function') return;
    opener = trigger;
    render();
    dialog.showModal();
    weekTimer = setInterval(() => {
      if (store.getState().weekId !== currentWeek) render();
    }, 30_000);
  });
  find('.cc-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearInterval(weekTimer);
    opener?.focus();
  });
})();

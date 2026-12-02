(() => {
  'use strict';

  let dialog;
  let panel;
  let title;
  let opener;
  let screen = 0;

  function node(tag, className = '', text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function button(text, onClick, className = '') {
    const element = node('button', className, text);
    element.type = 'button';
    element.addEventListener('click', onClick);
    return element;
  }

  function buildDialog() {
    dialog = node('dialog', 'trade-enrollment-dialog');
    dialog.id = 'trade-enrollment-dialog';
    dialog.setAttribute('aria-labelledby', 'trade-enrollment-title');
    title = node('h2');
    title.id = 'trade-enrollment-title';
    const close = button('×', () => dialog.close(), 'te-close');
    close.setAttribute('aria-label', 'Закрыть');
    const header = node('header', 'te-header');
    header.append(title, close);
    panel = node('div', 'te-panel');
    dialog.append(header, panel);
    dialog.addEventListener('close', () => {
      screen++;
      if (opener?.isConnected) opener.focus();
    });
    document.body.append(dialog);
  }

  function openDialog(heading) {
    if (!dialog) buildDialog();
    title.textContent = heading;
    if (!dialog.open) {
      opener = document.activeElement;
      dialog.showModal();
    }
    panel.replaceChildren(node('p', 'te-message', 'Загрузка…'));
    return ++screen;
  }

  function visible(view) {
    return dialog?.open && screen === view;
  }

  function showError(view, error, retry) {
    if (!visible(view)) return;
    const message = node('p', 'te-error', error?.message || 'Не удалось загрузить заявки.');
    message.setAttribute('role', 'alert');
    panel.replaceChildren(message, button('Попробовать ещё раз', retry));
  }

  function actions(...buttons) {
    const row = node('div', 'te-actions');
    row.append(...buttons);
    return row;
  }

  function unitName(key) {
    return Object.hasOwn(TY, key) ? TY[key].n : key;
  }

  function unitList(keys) {
    return keys.map(unitName).join(', ');
  }

  function collection(limits) {
    const blocked = new Set(limits.blocked || []);
    const allowed = Array.isArray(limits.allowed) ? new Set(limits.allowed) : null;
    const units = Object.keys(window.DirectTrade.localOwnership?.(M) || M.own || {});
    return units.filter(key => key !== 'verity' && key !== 'lovity' && M.own[key] && Object.hasOwn(TY, key) &&
      !blocked.has(key) && (!allowed || allowed.has(key)))
      .sort((a, b) => unitName(a).localeCompare(unitName(b), 'ru'));
  }

  function unitChoices(units, selected, maximum, legend) {
    const group = node('fieldset', 'te-units');
    group.append(node('legend', '', legend));
    const list = node('div', 'te-unit-list');
    const counter = node('p', 'te-count');
    counter.setAttribute('aria-live', 'polite');
    const inputs = new Map();

    for (const key of units) {
      const label = node('label', 'te-unit');
      const input = node('input');
      input.type = 'checkbox';
      input.name = 'enrollment-unit';
      input.value = key;
      input.checked = selected.includes(key);
      if (Object.hasOwn(TY, key)) {
        const portrait = node('span', 'te-unit-art');
        portrait.setAttribute('aria-hidden', 'true');
        if (typeof pic === 'function') portrait.innerHTML = pic(key, 1, 34);
        label.append(portrait);
      }
      const lines = node('span', 'te-unit-label');
      lines.append(node('strong', '', unitName(key)));
      if (typeof RA !== 'undefined' && Object.hasOwn(RA, key)) lines.append(node('small', '', RA[key]));
      label.append(lines, input);
      list.append(label);
      inputs.set(key, input);
    }

    const values = () => [...inputs].filter(([, input]) => input.checked).map(([key]) => key);
    function update() {
      const count = values().length;
      for (const input of inputs.values()) input.disabled = count >= maximum && !input.checked;
      counter.textContent = `Выбрано ${count} из ${maximum}`;
    }

    group.addEventListener('change', update);
    group.append(list, counter);
    update();
    return {element:group, values};
  }

  function playerScreen(view, result, note = '') {
    if (!visible(view)) return;
    const { enrolled, request, limits = {} } = result;
    const maximum = limits.maxUnits || 8;
    if (enrolled) {
      panel.replaceChildren(
        node('p', 'te-message', 'Прямой обмен доступен. Найди игрока в списке друзей или онлайн и нажми «Обмен».')
      );
      if (request?.status === 'approved' && request.approvedUnits?.length) {
        panel.append(node('p', 'te-note', `Подтверждены ${unitList(request.approvedUnits)}.`));
      }
      panel.append(actions(button('Открыть список друзей', () => {
        dialog.close();
        scr('friends');
      }, 'go')));
      window.DirectTradeUI?.refresh();
      window.DirectTradeUI?.renderTradeEntry();
      return;
    }

    const eligible = collection(limits);
    const pending = request?.status === 'pending';
    const initial = pending ? (request.units || []).filter(key => eligible.includes(key)).slice(0, maximum) : [];
    const intro = pending ? 'Админ ещё проверяет заявку. Ты можешь изменить выбор до её рассмотрения.' :
      'Выбери Верити из своей коллекции. Админ увидит твой игровой ник и сможет подтвердить копии для обмена.';
    const children = [node('p', 'te-message', intro)];
    if (request?.status === 'declined') children.push(node('p', 'te-notice', 'Предыдущую заявку отклонили. Можно отправить новую.'));
    if (note) children.unshift(node('p', 'te-notice', note));
    if (!eligible.length) {
      children.push(node('p', 'te-note', 'В коллекции пока нет Верити, которых можно выбрать.'));
      panel.replaceChildren(...children);
      return;
    }

    const choices = unitChoices(eligible, initial, maximum, 'Верити из твоей коллекции');
    const error = node('p', 'te-error');
    error.setAttribute('role', 'status');
    const submit = button(pending ? 'Обновить заявку' : 'Отправить заявку', async () => {
      const units = choices.values();
      if (!units.length) return;
      error.textContent = '';
      submit.disabled = true;
      choices.element.disabled = true;
      try {
        const name = window.SVTD_DIRECT_TRADE?.test?.name || M.fb?.nick || 'Игрок';
        const updated = await window.DirectTrade.request('enrollmentSubmit', { name, units });
        playerScreen(view, updated, pending ? 'Заявка обновлена.' : 'Заявка отправлена.');
        window.DirectTradeUI?.renderTradeEntry();
      } catch (failure) {
        if (!visible(view)) return;
        error.textContent = failure?.message || 'Не удалось отправить заявку.';
        submit.disabled = false;
        choices.element.disabled = false;
      }
    }, 'go');
    function updateSubmit() { submit.disabled = choices.values().length === 0; }
    choices.element.addEventListener('change', updateSubmit);
    updateSubmit();
    panel.replaceChildren(...children, choices.element, error, actions(submit, button('Обновить статус', open)));
  }

  async function open() {
    const view = openDialog('Доступ к обменам');
    try { playerScreen(view, await window.DirectTrade.request('enrollmentMine')); }
    catch (error) { showError(view, error, open); }
  }

  function reviewRequest(view, request) {
    if (!visible(view)) return;
    const units = [...new Set(request.units || [])];
    const choices = unitChoices(units, [], units.length, 'Копии, которые ты подтвердил');
    const message = node('p', 'te-notice', 'Это список, который указал игрок. Выбирай только копии, владение которыми ты проверил отдельно.');
    const error = node('p', 'te-error');
    error.setAttribute('role', 'status');
    const back = button('К списку', review);

    async function decide(decision) {
      const selected = decision === 'approve' ? choices.values() : [];
      if (decision === 'approve' && !selected.length) return;
      choices.element.disabled = approve.disabled = decline.disabled = back.disabled = true;
      error.textContent = '';
      try {
        await window.DirectTrade.request('enrollmentDecide', {id:request.id, version:request.version, decision, units:selected});
        if (visible(view)) await review(decision === 'approve' ? 'Выбранные копии добавлены в реестр.' : 'Заявка отклонена.');
      } catch (failure) {
        if (!visible(view)) return;
        error.textContent = failure?.message || 'Не удалось сохранить решение.';
        choices.element.disabled = decline.disabled = back.disabled = false;
        approve.disabled = choices.values().length === 0;
      }
    }

    const approve = button('Подтвердить выбранных', () => decide('approve'), 'go');
    approve.disabled = true;
    choices.element.addEventListener('change', () => { approve.disabled = choices.values().length === 0; });
    const decline = button('Отклонить заявку', () => decide('decline'));
    const identity = [node('h3', 'te-player', request.name)];
    if (typeof request.uid === 'string' && request.uid && typeof onCode === 'function') {
      identity.push(node('p', 'te-note', `Код друга ${onCode(request.uid)}`));
    }
    panel.replaceChildren(...identity, message, choices.element, error, actions(approve, decline, back));
  }

  async function review(note) {
    const view = openDialog('Заявки на обмен');
    try {
      const {requests} = await window.DirectTrade.request('enrollmentQueue');
      if (!visible(view)) return;
      const list = node('ul', 'te-request-list');
      for (const request of requests) {
        const item = node('li', 'te-request');
        const text = node('span');
        text.append(node('strong', '', request.name), node('small', '', unitList(request.units || [])));
        const inspect = button('Проверить', () => reviewRequest(view, request));
        inspect.setAttribute('aria-label', `Проверить заявку игрока ${request.name}`);
        item.append(text, inspect);
        list.append(item);
      }
      const content = requests.length ? list : node('p', 'te-message', 'Нет заявок на проверку.');
      panel.replaceChildren(content, actions(button('Обновить', review)));
      if (typeof note === 'string') panel.prepend(node('p', 'te-notice', note));
    } catch (error) { showError(view, error, review); }
  }

  window.TradeEnrollmentUI = {open, review};
})();

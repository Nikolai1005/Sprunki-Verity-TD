(() => {
  'use strict';

  const dayLabels = {
    locked:'Ещё закрыт',
    available:'Можно забрать',
    claimed:'Получено',
    ended:'Срок вышел'
  };
  const dayIcons = {locked:'◇', available:'✦', claimed:'✓', ended:'–'};
  const moscowDate = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'Europe/Moscow', year:'numeric', month:'2-digit', day:'2-digit'
  });
  const dateLabel = new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Moscow', month:'long', day:'numeric'});
  let dialog, grid, progress, progressLabel, selectedTitle, rewards, claimButton, feedback, hint, clock, clockLabel, selection;
  let openingAt, calendarDate, busy = false, focusOnClose, ticker;

  const dayDate = day => Number.isFinite(day.opensAt) ? dateLabel.format(day.opensAt) : day.day + ' декабря';

  function makeDoor() {
    const door = document.createElement('button');
    door.className = 'advent-door';
    door.type = 'button';
    door.innerHTML = '<span class="advent-door-icon" aria-hidden="true"></span><strong aria-hidden="true"></strong>';
    return door;
  }

  function drawCalendar() {
    const model = window.SVTDAdvent.state();
    openingAt = new Date(model.openingAt ?? window.SVTDAdvent.openingAt).getTime();
    if (!model.days.some(day => day.day === selection)) {
      selection = model.days.find(day => day.status === 'available')?.day ??
        model.days.findLast(day => day.status === 'claimed')?.day ?? model.days[0]?.day;
    }

    hint.textContent = model.phase === 'upcoming' ? 'Первая дверца откроется 1 декабря.' :
      model.phase === 'ended' ? 'Подарки этого Адвента уже разошлись.' :
        'Каждый день декабря до 14-го открывается новая дверца. Подарки можно забрать до конца 10 января по Москве.';
    const total = model.total ?? model.days.length;
    progress.max = Math.max(1,total);
    progress.value = model.claimed;
    progressLabel.textContent = model.claimed + ' из ' + total;

    for (const [index, day] of model.days.entries()) {
      const door = grid.children[index] ?? grid.appendChild(makeDoor());
      door.dataset.status = day.status;
      door.dataset.day = String(day.day);
      door.setAttribute('aria-pressed',String(day.day === selection));
      door.setAttribute('aria-label',[dayDate(day),day.label,dayLabels[day.status]].filter(Boolean).join(', '));
      door.firstElementChild.textContent = dayIcons[day.status];
      door.lastElementChild.textContent = day.day;
    }
    while (grid.children.length > model.days.length) grid.lastElementChild.remove();

    const selected = model.days.find(day => day.day === selection);
    if (selected) {
      selectedTitle.textContent = selected.label ? dayDate(selected) + ' · ' + selected.label : dayDate(selected);
      rewards.replaceChildren(...selected.rewards.map(reward => {
        const row = document.createElement('li');
        row.textContent = reward.label;
        return row;
      }));
      claimButton.disabled = busy || selected.status !== 'available';
      claimButton.textContent = busy ? 'Получаем…' :
        selected.status === 'available' ? 'Забрать подарок' :
          selected.status === 'locked' ? 'Откроется ' + dayDate(selected) :
            dayLabels[selected.status];
    }
  }

  function refreshClock() {
    const now = Date.now();
    const date = moscowDate.format(now);
    if (date !== calendarDate) {
      calendarDate = date;
      drawCalendar();
    }
    clock.hidden = !Number.isFinite(openingAt) || openingAt <= now;
    clockLabel.textContent = Number.isFinite(openingAt) && openingAt <= now ? 'Новогодний ивент начался' : 'До новогоднего ивента';
    if (clock.hidden) return;
    const remaining = Math.ceil((openingAt - now) / 1000);
    const hours = Math.floor(remaining / 3600);
    const days = Math.floor(hours / 24);
    const hhmmss = [hours % 24,Math.floor(remaining / 60) % 60,remaining % 60]
      .map(value => String(value).padStart(2,'0')).join(':');
    clock.textContent = (days ? days + ' д. ' : '') + hhmmss;
  }

  function mount() {
    if (dialog || !window.SVTDAdvent) return;
    dialog = document.createElement('dialog');
    dialog.id = 'advent-calendar';
    dialog.setAttribute('aria-labelledby','advent-calendar-title');
    dialog.innerHTML = `
      <header class="advent-hero">
        <button type="button" class="advent-close" autofocus aria-label="Закрыть Адвент-календарь">×</button>
        <div class="advent-hero-copy">
          <h2 id="advent-calendar-title">Адвент-календарь</h2>
          <p>Подарки Веритии · 1–14 декабря</p>
        </div>
        <div class="advent-illustration" aria-hidden="true">
          <div class="advent-window"><i></i><i></i><i></i></div>
          <div class="advent-parcels"><i></i><i></i><i></i></div>
        </div>
      </header>
      <div class="advent-content">
        <section class="advent-summary" aria-label="Сроки и прогресс">
          <div class="advent-countdown">
            <span aria-hidden="true">❄</span>
            <div><p class="advent-clock-label"></p><strong class="advent-clock" role="timer"></strong></div>
          </div>
          <div class="advent-progress">
            <label for="advent-progress-value">Подарки собраны <strong></strong></label>
            <progress id="advent-progress-value"></progress>
          </div>
        </section>
        <p class="advent-hint"></p>
        <div class="advent-grid" role="group" aria-label="Декабрьские подарки"></div>
        <section class="advent-selection" aria-labelledby="advent-selection-title">
          <div>
            <h3 id="advent-selection-title"></h3>
            <ul class="advent-rewards" aria-label="Награды"></ul>
          </div>
          <button type="button" class="advent-claim"></button>
        </section>
        <p class="advent-feedback" role="status"></p>
      </div>`;
    grid = dialog.querySelector('.advent-grid');
    progress = dialog.querySelector('progress');
    progressLabel = dialog.querySelector('.advent-progress strong');
    selectedTitle = dialog.querySelector('#advent-selection-title');
    rewards = dialog.querySelector('.advent-rewards');
    claimButton = dialog.querySelector('.advent-claim');
    feedback = dialog.querySelector('.advent-feedback');
    hint = dialog.querySelector('.advent-hint');
    clock = dialog.querySelector('.advent-clock');
    clockLabel = dialog.querySelector('.advent-clock-label');
    dialog.querySelector('.advent-close').onclick = () => dialog.close();
    grid.onclick = event => {
      const door = event.target.closest('.advent-door');
      if (!door || busy) return;
      selection = Number(door.dataset.day);
      feedback.textContent = '';
      drawCalendar();
    };
    claimButton.onclick = async () => {
      if (busy) return;
      busy = true;
      feedback.textContent = '';
      drawCalendar();
      try {
        const result = await window.SVTDAdvent.claim(selection);
        feedback.textContent = result.message;
      } catch {
        feedback.textContent = 'Не удалось сохранить подарок. Попробуй ещё раз.';
      } finally {
        busy = false;
        drawCalendar();
        if (dialog.open && claimButton.disabled && document.activeElement === document.body) {
          grid.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        }
      }
    };
    dialog.addEventListener('close',() => {
      clearInterval(ticker);
      if (focusOnClose?.isConnected) focusOnClose.focus({preventScroll:true});
    });
    document.addEventListener('visibilitychange',() => {
      if (dialog.open && !document.hidden) {
        drawCalendar();
        refreshClock();
      }
    });
    window.SVTDAdvent.subscribe(() => {
      if (dialog.open) drawCalendar();
    });
    document.body.append(dialog);
  }

  function open() {
    mount();
    if (!dialog || dialog.open) return;
    focusOnClose = document.activeElement;
    feedback.textContent = '';
    selection = undefined;
    drawCalendar();
    calendarDate = moscowDate.format(Date.now());
    refreshClock();
    dialog.showModal();
    dialog.scrollTop = 0;
    ticker = setInterval(refreshClock,1000);
  }

  window.SVTDAdventUI = {mount,open};
})();

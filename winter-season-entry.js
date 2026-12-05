(() => {
  'use strict';

  const cards = [];
  let tick;
  const moscowDate = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'});
  const moscowTime = new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Moscow'});
  const pad = value => String(value).padStart(2,'0');

  function remainingTime(ms) {
    const total = Math.max(0,Math.ceil(ms / 1000));
    const days = Math.floor(total / 86400);
    const time = [Math.floor(total % 86400 / 3600),Math.floor(total % 3600 / 60),total % 60].map(pad).join(':');
    return days ? days + ' д · ' + time : time;
  }

  let departure;

  function makeMode() {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'lantern-departure';
    button.className = 'df ln-departure';
    button.dataset.k = 'lantern';
    button.innerHTML =
      '<canvas class="ln-departure-art" width="720" height="384" aria-hidden="true"></canvas>'+
      '<span class="ln-departure-heading">Выезд на Базу <strong>Санто-Фонаря</strong></span>'+
      '<span class="ln-departure-sub">Админ абьюз</span>'+
      '<time class="ln-departure-date"></time>'+
      '<span class="ln-departure-footer"><span class="ln-departure-state"></span>'+
      '<span class="ln-departure-clock" role="timer" aria-live="off"></span></span>';
    const art = button.querySelector('canvas');
    window.LanternArt?.departureCard(art);
    button.onclick = () => {
      const timing = window.LanternLedger.windowAt();
      if (timing.phase === 'before') {
        mOpen('Выезд на Базу Санто-Фонаря',
          '<p>Сани Админити отправятся '+moscowDate.format(timing.startsAt)+' в '+moscowTime.format(timing.startsAt)+
          ' МСК. Освободи дома от приспешников Санто-Фонаря и доставь подарки.</p>');
      } else if (timing.phase === 'mission' || timing.phase === 'shop') {
        window.LanternEvent.open();
      } else refresh();
    };
    return {button, date:button.querySelector('time'), status:button.querySelector('.ln-departure-state'),
      clock:button.querySelector('[role="timer"]')};
  }

  function mountMode(timing = window.LanternLedger?.windowAt()) {
    if (!timing || timing.phase === 'closed') {
      departure?.button.remove();
      return;
    }
    const grid = document.getElementById('diffs');
    if (!grid) return;
    departure ||= makeMode();
    const {button,date,status,clock} = departure;
    if (button.parentNode !== grid) grid.prepend(button);
    if (button.dataset.phase !== timing.phase) {
      button.dataset.phase = timing.phase;
      date.dateTime = new Date(timing.startsAt).toISOString();
      date.textContent = moscowDate.format(timing.startsAt)+' · '+moscowTime.format(timing.startsAt)+' МСК';
      status.textContent = {before:'До абьюза',mission:'Войти на базу',shop:'Войти в лавку'}[timing.phase];
      clock.setAttribute('aria-label',{before:'До начала',mission:'До открытия лавки',shop:'До закрытия лавки'}[timing.phase]);
    }
    const target = timing.phase === 'before' ? timing.startsAt : timing.phase === 'mission' ? timing.shopAt : timing.endsAt;
    clock.textContent = (timing.phase === 'mission' ? 'До лавки · ' : timing.phase === 'shop' ? 'До закрытия · ' : '')+
      remainingTime(target-timing.now);
  }

  window.WinterSeasonEntry = Object.freeze({mountMode});

  function refresh() {
    clearTimeout(tick);
    const calendar = window.SVTDAdvent;
    const season = window.WinterProgress;
    if (!calendar || !season) return;
    const now = Date.now();
    const {holiday,end} = season.schedule;
    const available = now >= holiday && now < end;
    const mission = window.LanternLedger?.windowAt(now);
    mountMode(mission);
    const phase = mission?.phase || 'closed';
    const lanternLive = phase === 'mission' || phase === 'shop';
    let target = holiday;
    let label = 'До новогоднего ивента';
    if (phase === 'before') {
      target = mission.startsAt;
      label = 'До выезда саней на Базу Фонаря';
    } else if (phase === 'mission') {
      target = mission.shopAt;
      label = 'До открытия пряничной лавки';
    } else if (phase === 'shop') {
      target = mission.endsAt;
      label = 'Лавка закроется через';
    }

    for (const card of cards) {
      card.root.hidden = now >= end;
      card.advent.hidden = now >= calendar.endsAt;
      const hasMode = card.menu && departure?.button.isConnected;
      card.counter.hidden = now >= target || hasMode;
      card.holiday.hidden = !available;
      card.join.hidden = !lanternLive || hasMode;
      if (now < target) {
        card.time.textContent = remainingTime(target - now);
        if (card.root.dataset.phase !== phase) {
          card.label.textContent = label;
          card.date.textContent = phase === 'closed' ? '14 декабря · 00:00 МСК' :
            moscowDate.format(target) + ' в ' + moscowTime.format(target) + ' МСК';
          if (phase === 'before') card.date.textContent += ' · до ' + moscowTime.format(mission.endsAt);
          card.join.textContent = phase === 'shop' ? 'На Базу Фонаря · лавка открыта' : 'На зачистку Базы Фонаря';
        }
      }
      card.root.dataset.phase = phase;
    }
    const nextBoundary = Math.min(...[target, calendar.endsAt, end].filter(time => time > now));
    if (Number.isFinite(nextBoundary) && !document.hidden) {
      const wait = now < target ? (target - now) % 1000 || 1000 : nextBoundary - now;
      tick = setTimeout(refresh, Math.min(wait, nextBoundary - now, 2147483647));
    }
  }

  function makeCard(container) {
    const root = document.createElement('section');
    root.className = 'winter-season-entry';
    root.setAttribute('aria-label','Зимние события');
    root.innerHTML =
      '<button class="winter-season-advent" type="button"><span aria-hidden="true">✦</span> Адвент-календарь</button>'+
      '<div class="winter-season-counter" hidden><span></span><strong role="timer"></strong><small></small></div>'+
      '<button class="winter-season-join" type="button" hidden>На зачистку Базы Фонаря</button>'+
      '<button class="winter-season-holiday" type="button" hidden>Открыть «Сердце праздника»</button>';
    const advent = root.querySelector('.winter-season-advent');
    const holiday = root.querySelector('.winter-season-holiday');
    const join = root.querySelector('.winter-season-join');
    join.onclick = () => {
      const phase = window.LanternLedger?.windowAt().phase;
      if (phase === 'mission' || phase === 'shop') window.LanternEvent?.open();
      else refresh();
    };
    advent.onclick = () => window.SVTDAdventUI?.open();
    holiday.onclick = () => window.WinterUI?.openHoliday();
    const counter = root.querySelector('.winter-season-counter');
    cards.push({root,advent,holiday,join,counter,menu:container.id === 'menu',time:counter.querySelector('strong'),
      label:counter.querySelector('span'),date:counter.querySelector('small')});
    container.prepend(root);
  }

  document.addEventListener('DOMContentLoaded',() => {
    if (!window.SVTDAdvent || !window.SVTDAdventUI || !window.WinterProgress) return;
    const dashboard = document.getElementById('winter-dashboard');
    for (const target of [document.getElementById('menu'),document.getElementById('lobby')]) {
      if (target) makeCard(target);
    }
    if (dashboard) {
      const hero = dashboard.querySelector('.winter-hero');
      if (hero) {
        const panel = document.createElement('div');
        panel.className = 'winter-season-panel';
        hero.after(panel);
        makeCard(panel);
      }
    }
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('pageshow',refresh);
    refresh();
  },{once:true});
})();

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

  function refresh() {
    clearTimeout(tick);
    const calendar = window.SVTDAdvent;
    const season = window.WinterProgress;
    if (!calendar || !season) return;
    const now = Date.now();
    const {holiday,end} = season.schedule;
    const available = now >= holiday && now < end;
    const mission = window.LanternLedger?.windowAt(now);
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
      card.counter.hidden = now >= target;
      card.holiday.hidden = !available;
      card.join.hidden = !lanternLive;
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
    cards.push({root,advent,holiday,join,counter,time:counter.querySelector('strong'),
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

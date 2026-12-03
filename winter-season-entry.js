(() => {
  'use strict';

  const cards = [];
  let tick;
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
    const next = holiday - now;
    for (const card of cards) {
      card.root.hidden = now >= end;
      card.advent.hidden = now >= calendar.endsAt;
      card.counter.hidden = available;
      card.holiday.hidden = !available;
      if (!available && next > 0) card.time.textContent = remainingTime(next);
    }
    if (now < end) tick = setTimeout(refresh,next > 0 && !document.hidden ? next % 1000 || 1000 : 30000);
  }

  function makeCard(container) {
    const root = document.createElement('section');
    root.className = 'winter-season-entry';
    root.setAttribute('aria-label','Зимние события');
    root.innerHTML =
      '<button class="winter-season-advent" type="button"><span aria-hidden="true">✦</span> Адвент-календарь</button>'+
      '<div class="winter-season-counter"><span>До новогоднего ивента</span><strong role="timer"></strong><small>14 декабря · 00:00 МСК</small></div>'+
      '<button class="winter-season-holiday" type="button" hidden>Открыть «Сердце праздника»</button>';
    const advent = root.querySelector('.winter-season-advent');
    const holiday = root.querySelector('.winter-season-holiday');
    advent.onclick = () => window.SVTDAdventUI?.open();
    holiday.onclick = () => window.WinterUI?.openHoliday();
    const counter = root.querySelector('.winter-season-counter');
    cards.push({root,advent,holiday,counter,time:counter.querySelector('strong')});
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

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

  function moscowStamp(at) {
    return moscowDate.format(at) + ' в ' + moscowTime.format(at) + ' МСК';
  }

  function refresh() {
    clearTimeout(tick);
    const calendar = window.SVTDAdvent;
    const season = window.WinterProgress;
    if (!calendar || !season) return;
    const now = Date.now();
    const opening = season.opening(now);
    const before = opening.phase === 'before';
    const live = opening.phase === 'live';
    const mission = window.LanternLedger.windowAt(now);
    const target = before ? opening.startsAt : mission.phase === 'mission' ? mission.shopAt : opening.endsAt;
    const next = target - now;
    for (const card of cards) {
      card.root.hidden = opening.phase === 'closed' && !card.rehearsal;
      card.advent.hidden = now >= calendar.endsAt;
      card.counter.hidden = !before && !live;
      card.join.hidden = !live;
      card.lake.hidden = !live;
      card.holiday.hidden = opening.phase !== 'replay';
      if (before || live) {
        card.time.textContent = remainingTime(next);
        if (card.root.dataset.phase !== mission.phase) {
          card.label.textContent = before ? 'До выезда саней на Базу Фонаря' :
            mission.phase === 'mission' ? 'До открытия пряничной лавки' : 'Лавка закроется через';
          card.date.textContent = before ? moscowStamp(target) + ' · Глава откроется ' + moscowStamp(opening.endsAt) : moscowStamp(target);
          card.join.textContent = mission.phase === 'shop' ? 'На Базу Фонаря · лавка открыта' : 'На зачистку Базы Фонаря';
        }
      }
      card.root.dataset.phase = mission.phase;
    }
    const nextBoundary = Math.min(...[opening.nextAt, calendar.endsAt, season.schedule.end].filter(t => t > now));
    if (Number.isFinite(nextBoundary) && !document.hidden) {
      const delay = before || live ? next % 1000 || 1000 : nextBoundary - now;
      tick = setTimeout(refresh, Math.min(delay, nextBoundary - now, 2147483647));
    }
  }

  function makeCard(container, showRehearsal=false) {
    const root = document.createElement('section');
    root.className = 'winter-season-entry';
    root.setAttribute('aria-label','Зимние события');
    root.innerHTML =
      '<button class="winter-season-advent" type="button"><span aria-hidden="true">✦</span> Адвент-календарь</button>'+
      '<div class="winter-season-counter" hidden><span></span><strong role="timer"></strong><small></small></div>'+
      '<button class="winter-season-join" type="button" hidden>На зачистку Базы Фонаря</button>'+
      '<button class="winter-season-lake" type="button" hidden>На озеро к DJ</button>'+
      '<button class="winter-season-holiday" type="button" hidden>Открыть «Сердце праздника»</button>';
    const advent = root.querySelector('.winter-season-advent');
    const holiday = root.querySelector('.winter-season-holiday');
    const join = root.querySelector('.winter-season-join');
    const lake = root.querySelector('.winter-season-lake');
    join.onclick = () => {
      if (window.WinterProgress.opening().phase === 'live') window.LanternEvent?.open();
      else refresh();
    };
    lake.onclick = () => window.WinterParty?.open();
    if (window.LanternLedger.practiceAvailable && (showRehearsal || container.id === 'menu')) {
      const practice = document.createElement('button');
      practice.type = 'button';
      practice.className = 'winter-lantern-practice';
      practice.textContent = 'Репетиция зачистки Базы Фонаря';
      practice.onclick = () => window.LanternEvent?.open({rehearse:true});
      root.append(practice);
    }
    if (window.WinterProgress.preview && showRehearsal) {
      const rehearsal = document.createElement('button');
      rehearsal.type = 'button';
      rehearsal.className = 'winter-season-rehearse';
      rehearsal.textContent = 'Репетиция «Первой звезды»';
      rehearsal.onclick = () => window.WinterParty?.open({rehearse:true});
      root.append(rehearsal);
    }
    advent.onclick = () => window.SVTDAdventUI?.open();
    holiday.onclick = () => window.WinterUI?.openHoliday();
    const counter = root.querySelector('.winter-season-counter');
    cards.push({root,advent,holiday,join,lake,counter,rehearsal:root.querySelector('.winter-season-rehearse, .winter-lantern-practice'),
      time:counter.querySelector('strong'),label:counter.querySelector('span'),date:counter.querySelector('small')});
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
        makeCard(panel,true);
      }
    }
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('pageshow',refresh);
    refresh();
  },{once:true});
})();

const battleTutorial = (() => {
  const panel = $('battle-tutorial');
  const firstBattle = $('first-battle');
  const phase = $('ph');
  const lessons = [
    ['Поставь Verity', 'Нажми на подсвеченную клетку рядом с дорогой. Verity сам стреляет по Шумам в радиусе.'],
    ['Поставь Lovity рядом', 'Lovity замедляет врагов и ускоряет атаки соседей. Поставь её на подсвеченную клетку или рядом с Verity.'],
    ['Попробуй вторую фазу', 'Нажми «Фаза 2» под полем. Verity начнёт стрелять очередями, пока есть запас страха.']
  ];

  function canStart(mode, units) {
    return mode === 'easy' && units.includes('verity') && units.includes('lovity');
  }

  function renderLoadout() {
    $('lo-tutorial').hidden = !canStart(LOK, M.lo);
  }

  function renderMenu() {
    firstBattle.hidden = Boolean(M.firstBattleTutorial || M.done.easy || !M.own.verity || !M.own.lovity);
  }

  function tileBeside([cx, cy]) {
    return [[cx, cy + 1], [cx, cy - 1], [cx + 1, cy], [cx - 1, cy]]
      .find(([col, row]) => okCell(col, row));
  }

  function findTile(verity) {
    const nearby = verity && tileBeside([verity.cx, verity.cy]);
    if (nearby) return nearby;
    for (let progress = C; progress < tot; progress += C / 2) {
      const tile = tileBeside(cell(pos(progress)));
      if (tile) return tile;
    }
    return null;
  }

  function showStep(step, verity) {
    const needsTowers = step < 2;
    G.tutorial = {step, tile: needsTowers ? findTile(verity) : null};
    $('battle-tutorial-title').textContent = 'Обучение · ' + (step + 1) + ' из ' + lessons.length;
    $('battle-tutorial-step').textContent = lessons[step][0];
    $('battle-tutorial-copy').textContent = lessons[step][1];
    panel.hidden = false;
    phase.disabled = needsTowers;
    phase.toggleAttribute('data-tutorial-target', !needsTowers);
    if (needsTowers) G.sel = step === 0 ? 'verity' : 'lovity';
    shop();
    hud();
  }

  function clear() {
    panel.hidden = true;
    phase.disabled = false;
    phase.removeAttribute('data-tutorial-target');
  }

  function finish(completed) {
    if (!G?.tutorial) return;
    G.tutorial = null;
    clear();
    if (completed || !['completed', 'skipped'].includes(M.firstBattleTutorial)) {
      M.firstBattleTutorial = completed ? 'completed' : 'skipped';
    }
    save();
    if (!completed) {
      menu();
      scr('menu');
      G = null;
      window.scrollTo(0, 0);
      return;
    }
    G.next = 0;
    hud();
    say('Готово! Нажми на поставленного Верити, чтобы увидеть его радиус и улучшения.');
  }

  function launch() {
    startNow('easy');
    say('');
    showStep(0);
    panel.scrollIntoView({block: 'start'});
  }

  function startFirstVisit() {
    if (M.firstBattleTutorial !== 'pending' || M.done.easy || M.coop ||
        cur !== 'menu' || location.hash === '#admin' || !$('modal').classList.contains('hide') ||
        $('th-welcome').open) return;
    const loadout = M.lo.filter(key => M.own[key] && TY[key]);
    const units = loadout.length ? loadout : Object.keys(M.own).filter(key => TY[key]).slice(0, LOMAX);
    if (canStart('easy', units)) launch();
  }

  function placed() {
    if (!G.tutorial) return;
    const verity = G.units.find(unit => unit.k === 'verity');
    const lovity = G.units.some(unit => unit.k === 'lovity');
    const step = verity && lovity ? 2 : verity ? 1 : 0;
    if (step !== G.tutorial.step) showStep(step, verity);
    else if (step < 2) G.tutorial.tile = findTile(verity);
  }

  function draw() {
    const tile = G.tutorial?.tile;
    if (!tile || !okCell(...tile)) return;
    const [col, row] = tile;
    x.save();
    x.fillStyle = '#fff5ac69';
    x.strokeStyle = '#fff4ad';
    x.lineWidth = 3;
    x.fillRect(col * C + 3, row * C + 3, C - 6, C - 6);
    x.strokeRect(col * C + 3, row * C + 3, C - 6, C - 6);
    x.restore();
  }

  $('battle-tutorial-skip').onclick = () => finish(false);
  firstBattle.onclick = () => start('easy');
  $('lo-tutorial').onclick = () => {
    if (!canStart(LOK, M.lo)) return;
    if (M.coop) return loMsg('Отключи совместный бой, чтобы пройти обучение.');
    launch();
  };
  const originalMenu = menu;
  menu = function () {
    originalMenu();
    renderMenu();
  };
  renderMenu();
  document.addEventListener('DOMContentLoaded', startFirstVisit, {once: true});
  return {clear, renderLoadout, placed, draw, phaseActivated() {
    if (G.tutorial?.step === 2 && G.p2) finish(true);
  }};
})();

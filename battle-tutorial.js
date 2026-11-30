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
    $('lo-tutorial').hidden = !canStart(LOK, M.lo) || !(M.firstBattleTutorial || M.done.easy);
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
    const waiting = step < 2;
    G.tutorial = {step, waiting, tile: waiting ? findTile(verity) : null};
    $('battle-tutorial-title').textContent = 'Обучение · ' + (step + 1) + ' из ' + lessons.length;
    $('battle-tutorial-step').textContent = lessons[step][0];
    $('battle-tutorial-copy').textContent = lessons[step][1];
    panel.hidden = false;
    phase.disabled = waiting;
    phase.toggleAttribute('data-tutorial-target', !waiting);
    if (waiting) G.sel = step === 0 ? 'verity' : 'lovity';
    else G.next = 0;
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
    M.firstBattleTutorial = completed ? 'completed' : 'skipped';
    save();
    renderMenu();
    hud();
    if (completed) say('Готово! Нажми на поставленного Верити, чтобы увидеть его радиус и улучшения.');
  }

  function open(force = false) {
    if (!canStart(G.key, G.lo) || M.coop || G.guest || G.tester || G.adminTest) return;
    if (force || (!M.firstBattleTutorial && !M.done.easy)) {
      say('');
      showStep(0);
      panel.scrollIntoView({block: 'start'});
    }
  }

  function placed() {
    if (!G.tutorial?.waiting) return;
    const verity = G.units.find(unit => unit.k === 'verity');
    const lovity = G.units.some(unit => unit.k === 'lovity');
    if (verity && lovity) showStep(2);
    else if (verity && G.tutorial.step !== 1) showStep(1, verity);
    else if (!verity && G.tutorial.step !== 0) showStep(0);
    else G.tutorial.tile = findTile(verity);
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
    startNow(LOK);
    open(true);
  };
  const originalMenu = menu;
  menu = function () {
    originalMenu();
    renderMenu();
  };
  renderMenu();
  return {open, clear, renderLoadout, placed, draw, phaseActivated() {
    if (G.tutorial?.step === 2 && G.p2) finish(true);
  }};
})();

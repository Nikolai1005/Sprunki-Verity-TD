(() => {
  'use strict';

  const cooldown = 15, chargeTime = 4;
  const definition = {
    n:'Nerdity', rar:'Secret', role:'Тактик', unique:true, cost:540, dmg:34, rate:.85, rng:135, col:'#80d9ff',
    d:'Пульт переключает лазер и портал. Лазер бьёт одну цель. В фазе 2 он прошивает ряд или колонну: 35% урона соседям, а после пяти соседей этот урон делится между всеми. Пульт портала заряжается за 15 с боя и переносит обычного Шума назад под прицел сильнейшего союзника или на 3 клетки назад. Предел переноса — 5 клеток. В фазе 2 портал в течение 4 с копит 30% урона от попаданий других Верити. Базовая ёмкость — 255 урона, прокачка её повышает. Нажми «Выпустить заряд» для раннего залпа. Заряд делится между пятью передовыми целями или меньшим числом. Один Nerdity на команду.'
  };
  const openPortals = new WeakMap();
  const valid = enemy => !enemy.dead && !enemy.po && !inv(enemy);
  const muzzle = tower => [tower.x,tower.y-16];
  const capacity = tower => 255 * (window.RoundUpgrades?.damage(tower) || 1);

  function status(battle,tower) {
    return {
      mode:tower.nerdMode || 'laser', cooldown:tower.nerdCooldown ?? cooldown,
      charging:!!tower.nerdCharging, remaining:tower.nerdRemaining || 0,
      energy:tower.nerdEnergy || 0, cap:capacity(tower)
    };
  }

  function laser(battle,tower,target,damage,point,phaseTwo) {
    const beam = {from:muzzle(tower),phase:!!phaseTwo};
    let others = [];
    if (phaseTwo) {
      const row = [], column = [];
      for (const enemy of battle.en) {
        if (enemy === target || !valid(enemy)) continue;
        const [x,y] = pos(enemy.d);
        if (Math.abs(y-point[1]) <= 10) row.push(enemy);
        if (Math.abs(x-point[0]) <= 10) column.push(enemy);
      }
      const next = pos(target.d+1);
      const horizontal = row.length === column.length
        ? Math.abs(next[0]-point[0]) >= Math.abs(next[1]-point[1]) : row.length > column.length;
      others = horizontal ? row : column;
      beam.targets = horizontal ? [[0,point[1]],[16*C,point[1]]] : [[point[0],0],[point[0],10*C]];
    }
    hit(target,damage);
    const splash = damage * .35 * Math.min(1,5 / Math.max(1,others.length));
    for (const enemy of others) hit(enemy,splash);
    SpecialVerityEffects.emit(battle,'remoteLaser',point,beam);
  }

  function strongestAlly(battle,tower) {
    let best = null, bestDPS = 0;
    for (const ally of battle.units) {
      const spec = TY[ally.k];
      if (ally === tower || !spec?.dmg || !spec.rng || ally.po || ally.curse > 0 ||
          ally.iceLock > 0 || ally.pastLock > 0) continue;
      const dps = spec.dmg * xD(ally) * petD(ally) / (spec.rate * xC(ally) * petC(ally));
      if (dps > bestDPS) { bestDPS = dps; best = ally; }
    }
    return best;
  }

  // Project the ally onto road segments inside the allowed rewind interval, including corners.
  function destination(enemy,ally) {
    const fallback = Math.max(0,enemy.d - 3*C);
    if (!ally || enemy.d < C/2) return fallback;
    const min = Math.max(0,enemy.d-5*C), max = enemy.d-C/2;
    let selected = fallback, nearest = TY[ally.k].rng * xR(ally) * petR(ally) * (lordN(ally)?1.15:1);
    for (const [a,b,length,start] of segs) {
      const lo = Math.max(min,start), hi = Math.min(max,start+length);
      if (lo > hi || !length) continue;
      const projection = start+((ally.x-a[0])*(b[0]-a[0])+(ally.y-a[1])*(b[1]-a[1]))/length;
      const d = Math.max(lo,Math.min(hi,projection));
      const [x,y] = pos(d), distance = Math.hypot(x-ally.x,y-ally.y);
      if (distance <= nearest) { nearest = distance; selected = d; }
    }
    return selected;
  }

  function warp(battle,tower,target) {
    const range = definition.rng * xR(tower) * petR(tower) * (lordN(tower)?1.15:1);
    if (target.boss || target.d <= 0) {
      target = null;
      for (const enemy of battle.en) {
        if (enemy.boss || enemy.d <= 0 || !valid(enemy) || (target && enemy.d <= target.d)) continue;
        const [x,y] = pos(enemy.d);
        if (Math.hypot(x-tower.x,y-tower.y) <= range) target = enemy;
      }
    }
    if (!target) return false;
    const from = pos(target.d);
    target.d = destination(target,strongestAlly(battle,tower));
    target.winterRewindRevision = (target.winterRewindRevision || 0) + 1;
    SpecialVerityEffects.emit(battle,'remoteTeleport',from,{targets:[pos(target.d)]});
    return true;
  }

  function attack(tower,target,damage,point,phaseTwo) {
    if (tower.nerdMode !== 'portal') return laser(G,tower,target,damage,point,phaseTwo);
    if (tower.nerdCharging || (tower.nerdCooldown ?? cooldown) > 0) return false;
    if (phaseTwo) {
      tower.nerdCharging = true;
      tower.nerdEnergy = 0;
      tower.nerdRemaining = chargeTime;
      openPortals.set(G,tower);
    } else if (!warp(G,tower,target)) return false;
    tower.nerdCooldown = cooldown;
    return true;
  }

  function release(battle,tower) {
    const energy = tower.nerdEnergy || 0;
    openPortals.delete(battle);
    tower.nerdCharging = false;
    tower.nerdEnergy = tower.nerdRemaining = 0;
    if (energy <= 0) return;
    const victims = battle.en.filter(valid).sort((a,b) => b.d-a.d).slice(0,5);
    if (!victims.length) return;
    const hits = victims.map(enemy => pos(enemy.d));
    const previous = battle.cu;
    battle.cu = tower;
    try {
      for (const enemy of victims) hit(enemy,energy/victims.length);
    } finally { battle.cu = previous; }
    SpecialVerityEffects.emit(battle,'remoteBarrage',muzzle(tower),{targets:hits,phase:true});
    window.VerityMotion?.emit(battle,tower,hits[0],true);
  }

  function recordHit(battle,source,enemy,damage) {
    const tower = openPortals.get(battle);
    if (!tower || !source || source === tower || !Number.isFinite(damage) || damage <= 0 ||
        !battle.units.includes(source)) return;
    tower.nerdEnergy = Math.min(capacity(tower),tower.nerdEnergy + .30*damage);
  }

  function step(battle,dt) {
    if (!battle || battle.guest || battle.over || battle.past?.paused) return;
    const active = openPortals.get(battle);
    if (active && !battle.units.includes(active)) openPortals.delete(battle);
    const fighting = battle.run || battle.en.length > 0;
    for (const tower of battle.units) {
      if (tower.k !== 'nerdity') continue;
      if (fighting) tower.nerdCooldown = Math.max(0,(tower.nerdCooldown ?? cooldown) - dt);
      if (tower.nerdCharging) {
        tower.nerdRemaining = Math.max(0,tower.nerdRemaining-dt);
        if (tower.nerdRemaining === 0) release(battle,tower);
      }
    }
  }

  function command(battle,tower,action) {
    if (!battle || battle.guest || battle.over || battle.past?.paused || tower?.k !== 'nerdity' ||
        !battle.units.includes(tower)) return false;
    if (action === 'release') {
      if (!tower.nerdCharging || !(tower.nerdEnergy > 0)) return false;
      release(battle,tower);
      return true;
    }
    if (tower.nerdCharging || (action !== 'laser' && action !== 'portal')) return false;
    tower.nerdMode = action;
    return true;
  }

  window.NerdityRemote = {definition,attack,step,recordHit,command,status};
})();

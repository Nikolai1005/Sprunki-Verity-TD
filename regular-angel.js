(() => {
  'use strict';

  const definition = {
    n:'God Verity', rar:'Legendary', role:'Артиллерия', cost:430, dmg:43, rate:1.35, rng:120, col:'#ffe49b',
    d:'Ангельская бомба падает сверху за 0,3 с. В радиусе 46 одна цель получает полный урон и до трёх соседей — по 55%. Во второй фазе ставит у дороги две колонки на 6 с (перезарядка 15 с). Раз в секунду каждая бьёт до двух Шумов в радиусе 34 на 15 базового урона и отталкивает на 14. Один Шум получает один удар от пары за импульс. Боссы получают урон без отбрасывания.'
  };
  const BOMB_RADIUS = 46, SPEAKER_RADIUS = 34;
  const states = new WeakMap();
  const nextPush = new WeakMap();

  function stateFor(tower) {
    let state = states.get(tower);
    if (!state) {
      state = {bombs:[], nextDeploy:0, speakersUntil:0, nextPulse:0, time:0};
      states.set(tower,state);
    }
    return state;
  }

  function contacts(battle, [x,y], radius, excluded) {
    const targets = [];
    for (const enemy of battle.en) {
      if (enemy.dead || enemy.po || inv(enemy) || excluded?.has(enemy)) continue;
      const point = pos(enemy.d);
      const distance = Math.hypot(point[0]-x,point[1]-y);
      if (distance <= radius) targets.push({enemy,point,distance});
    }
    return targets.sort((a,b) => a.distance-b.distance || b.enemy.d-a.enemy.d);
  }

  function attack(tower, target, damage, point, phaseTwo) {
    stateFor(tower).bombs.push({target,damage,point:[...point],remaining:.3});
    SpecialVerityEffects.emit(G,'angelBomb',point,{radius:BOMB_RADIUS,phase:Boolean(phaseTwo)});
  }

  function detonate(battle, bomb) {
    const targets = contacts(battle,bomb.point,BOMB_RADIUS);
    const primary = targets.findIndex(entry => entry.enemy === bomb.target);
    if (primary > 0) targets.unshift(targets.splice(primary,1)[0]);
    for (let i=0; i<Math.min(4,targets.length); i++) {
      hit(targets[i].enemy,bomb.damage*(i===0?1:.55));
    }
  }

  // Project onto the real map path; the two boxes flank the nearest road segment.
  function speakerPositions(tower) {
    const range = definition.rng * (lordN(tower)?1.15:1) * petR(tower) * xR(tower);
    let best = range, pair = null;
    for (const [a,b,length] of segs) {
      if (length <= 0) continue;
      const dx = (b[0]-a[0])/length, dy = (b[1]-a[1])/length;
      const along = Math.max(0,Math.min(length,(tower.x-a[0])*dx+(tower.y-a[1])*dy));
      const x = a[0]+along*dx, y = a[1]+along*dy;
      const distance = Math.hypot(x-tower.x,y-tower.y);
      if (distance > best) continue;
      best = distance;
      pair = [-1,1].map(side => [
        Math.max(10,Math.min(cv.width-10,x+side*(dx*18-dy*12))),
        Math.max(10,Math.min(cv.height-10,y+side*(dy*18+dx*12)))
      ]);
    }
    return pair;
  }

  function pulse(battle, tower, time) {
    const touched = new Set();
    const damage = 15 * xD(tower);
    for (const point of tower.godSpeakers) {
      const targets = contacts(battle,point,SPEAKER_RADIUS,touched).slice(0,2);
      for (const {enemy} of targets) {
        touched.add(enemy);
        hit(enemy,damage);
        if (!enemy.dead && !enemy.boss && (nextPush.get(enemy)??0) <= time) {
          if (ClassicVerityEffects.recoil(enemy,14)) nextPush.set(enemy,time+2);
        }
      }
      if (targets.length) SpecialVerityEffects.emit(battle,'speakerPulse',point,{
        radius:SPEAKER_RADIUS,phase:true,targets:targets.map(entry=>entry.point)
      });
    }
  }

  function step(battle, dt) {
    if (battle.guest || battle.over || battle.past?.paused || dt<=0) return;
    for (const tower of battle.units) {
      if (tower.k !== 'godverity') continue;
      const state = stateFor(tower);
      state.time += dt;
      const time = state.time;
      const locked = battle.cool>0 || tower.curse>0 || tower.pastLock>0 || tower.iceLock>0 || tower.po;
      const previous = battle.cu;
      battle.cu = tower;
      try {
        for (let i=state.bombs.length-1; i>=0; i--) {
          const bomb = state.bombs[i];
          bomb.remaining -= dt;
          if (bomb.remaining > 1e-8) continue;
          state.bombs.splice(i,1);
          detonate(battle,bomb);
        }
        if (tower.godSpeakers && time >= state.speakersUntil) delete tower.godSpeakers;
        if (locked) continue;
        if (!tower.godSpeakers && time >= state.nextDeploy && (battle.p2 || tower.inf>0) && (battle.run || battle.en.length)) {
          const pair = speakerPositions(tower);
          if (pair) {
            tower.godSpeakers = pair;
            state.speakersUntil = time+6;
            state.nextDeploy = time+15;
            state.nextPulse = time;
          } else {
            state.nextDeploy = time+.5;
          }
        }
        if (tower.godSpeakers && time >= state.nextPulse) {
          state.nextPulse = time+1;
          pulse(battle,tower,battle.ticketBattleTime);
        }
      } finally {
        battle.cu = previous;
      }
    }
  }

  window.AngelVerity = {definition,attack,step};
})();

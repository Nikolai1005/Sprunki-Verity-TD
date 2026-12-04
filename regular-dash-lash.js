(() => {
  'use strict';

  const units = {
    speedity: {
      n:'Speedity', rar:'Legendary', role:'Боец', cost:340, dmg:22, rate:.8, rng:92, col:'#ff943d',
      d:'Влетает в Шума и возвращается. Огненный след горит 1,5 с и наносит 3 урона каждые 0,5 с. Во второй фазе огонь вдвое сильнее. Раз в 6 с Speedity проносится по всей колонне Шумов и наносит каждому половину урона рывка. Пересекающиеся следы наносят урон сильнейшего.'
    },
    freakity: {
      n:'Freakity', rar:'Rare', role:'Контроль', cost:145, dmg:13, rate:.68, rng:78, col:'#ffcc32',
      d:'Бьёт языком. Во второй фазе раз в 5 с притягивает Шума по дороге к себе на расстояние до 32 и удерживает 1,2 с. Во время захвата язык бьёт ещё трижды по 12% от урона удара. Босс остаётся на месте и задерживается на 0,35 с. Одного Шума можно захватить раз в 5 с.'
    }
  };
  const battles = new WeakMap();
  const FIRE_TICK = .5, FIRE_LIFE = 1.5, FIRE_RADIUS = 16;
  const SWEEP_COOLDOWN = 6, GRIP_COOLDOWN = 5;
  const EPSILON = 1e-8;

  function stateFor(battle) {
    if (!battles.has(battle)) battles.set(battle, {
      time:0, trails:[], grips:[], nextFire:0,
      nextSweep:new WeakMap(), nextGrip:new WeakMap(), gripImmunity:new WeakMap()
    });
    return battles.get(battle);
  }

  function available(enemy) { return !enemy.dead && !enemy.po && !inv(enemy); }

  function globalRange(tower, battle, phaseTwo) {
    if (!phaseTwo || tower.k !== 'speedity') return false;
    const state = stateFor(battle);
    return state.time + EPSILON >= (state.nextSweep.get(tower) || 0);
  }

  function dash(battle, state, tower, enemy, damage, point, phaseTwo) {
    const from = [tower.x,tower.y];
    const sweep = globalRange(tower,battle,phaseTwo);
    const phaseFactor = phaseTwo ? 2.5 * (hwPh()==='mid' ? 1.5 : 1) : 1;
    const tickDamage = (damage / phaseFactor) * (3 / units.speedity.dmg) * (phaseTwo ? 2 : 1);
    const trail = {tower, from, point, damage:tickDamage, start:state.time, end:state.time+FIRE_LIFE};
    if (sweep) {
      state.nextSweep.set(tower,state.time+SWEEP_COOLDOWN);
      const targets = battle.en.filter(available);
      let low = enemy.d, high = enemy.d;
      for (const foe of targets) {
        low = Math.min(low,foe.d);
        high = Math.max(high,foe.d);
        hit(foe,damage*.5);
      }
      trail.route = [low,high];
    } else {
      hit(enemy,damage);
    }
    if (!state.trails.length) state.nextFire = state.time+FIRE_TICK;
    state.trails.push(trail);
    const fx = {from,phase:!!phaseTwo,small:!sweep};
    if (sweep) fx.route = trail.route;
    SpecialVerityEffects.emit(battle,'speedDash',point,fx);
  }

  // Restrict the projection to the adjacent road, including its bends. A tongue
  // cannot pull a target across the map at an intersection or across the exit.
  function pullDistance(tower, distance) {
    const low = Math.max(0,distance-32), high = Math.min(tot-1,distance+32);
    const [ex,ey] = pos(distance);
    let best = distance, bestDistance = Math.hypot(ex-tower.x,ey-tower.y);
    for (const [a,b,length,start] of segs) {
      const left = Math.max(low,start), right = Math.min(high,start+length);
      if (length <= 0 || left > right) continue;
      const dx = (b[0]-a[0])/length, dy = (b[1]-a[1])/length;
      const projected = start+(tower.x-a[0])*dx+(tower.y-a[1])*dy;
      const candidate = Math.max(left,Math.min(right,projected));
      const proximity = Math.hypot(a[0]+(candidate-start)*dx-tower.x,a[1]+(candidate-start)*dy-tower.y);
      if (proximity < bestDistance) { bestDistance = proximity; best = candidate; }
    }
    return best;
  }

  function lash(battle, state, tower, enemy, damage, point, phaseTwo) {
    hit(enemy,damage);
    const fx = {from:[tower.x,tower.y],phase:!!phaseTwo,small:true};
    const now = state.time;
    if (phaseTwo && available(enemy) && now+EPSILON >= (state.nextGrip.get(tower) || 0) &&
        now+EPSILON >= (state.gripImmunity.get(enemy) || 0)) {
      state.nextGrip.set(tower,now+GRIP_COOLDOWN);
      state.gripImmunity.set(enemy,now+GRIP_COOLDOWN);
      if (!enemy.boss) {
        const distance = pullDistance(tower,enemy.d);
        if (Math.abs(distance-enemy.d)>EPSILON) {
          enemy.d = distance;
          enemy.winterRewindRevision = (enemy.winterRewindRevision || 0)+1;
        }
      }
      const hold = enemy.boss ? .35 : 1.2;
      state.grips.push({enemy,tower,nextTick:now+.1,end:now+hold,damage:damage*.12});
      fx.small = false; fx.targets = [pos(enemy.d)]; fx.hold = hold;
    }
    SpecialVerityEffects.emit(battle,'freakLash',point,fx);
  }

  function attack(tower, enemy, damage, point, phaseTwo) {
    const battle = G;
    if (!battle || battle.guest || battle.over || !available(enemy)) return;
    const state = stateFor(battle);
    if (tower.k === 'speedity') dash(battle,state,tower,enemy,damage,point,phaseTwo);
    if (tower.k === 'freakity') lash(battle,state,tower,enemy,damage,point,phaseTwo);
  }

  function onTrail(trail, distance, point) {
    if (trail.route) return distance >= trail.route[0]-FIRE_RADIUS && distance <= trail.route[1]+FIRE_RADIUS;
    const [ax,ay] = trail.from, [bx,by] = trail.point;
    const dx = bx-ax, dy = by-ay;
    const along = Math.max(0,Math.min(1,((point[0]-ax)*dx+(point[1]-ay)*dy)/(dx*dx+dy*dy || 1)));
    return (point[0]-ax-along*dx)**2 + (point[1]-ay-along*dy)**2 <= FIRE_RADIUS**2;
  }

  function pulseFire(battle, trails, sample) {
    const active = trails.filter(trail => trail.start < sample && sample <= trail.end+EPSILON);
    for (const enemy of battle.en.filter(available)) {
      const point = pos(enemy.d);
      let strongest;
      for (const trail of active) {
        if ((!strongest || trail.damage > strongest.damage) && onTrail(trail,enemy.d,point)) strongest = trail;
      }
      if (strongest) { battle.cu = strongest.tower; hit(enemy,strongest.damage); }
    }
  }

  function step(battle, dt) {
    const state = battles.get(battle);
    if (!state || !(dt>0) || battle.guest || battle.over || battle.past?.paused) return;
    const start = state.time;
    state.time += dt;
    if (!state.grips.length && !state.trails.length) return;
    const previous = battle.cu;
    try {
      state.trails = state.trails.filter(trail => battle.units.includes(trail.tower));
      while (state.trails.length && state.nextFire <= state.time+EPSILON) {
        pulseFire(battle,state.trails,state.nextFire);
        state.nextFire += FIRE_TICK;
      }
      state.trails = state.trails.filter(trail => state.time+EPSILON < trail.end);
      state.grips = state.grips.filter(grip => {
        const {enemy,tower} = grip;
        if (!available(enemy) || !battle.units.includes(tower) || battle.cool>0 || tower.curse>0 || tower.pastLock>0 || tower.iceLock>0 || tower.po) return false;
        const held = Math.min(grip.end-start,dt);
        if (held>EPSILON) enemy.stun = Math.max(enemy.stun || 0,held);
        battle.cu = tower;
        while (available(enemy) && grip.nextTick <= state.time+EPSILON && grip.nextTick < grip.end) {
          hit(enemy,grip.damage);
          grip.nextTick += .4;
        }
        return !enemy.dead && state.time+EPSILON < grip.end;
      });
    } finally { battle.cu = previous; }
  }

  window.DashLashVerity = {units,attack,step,globalRange};
})();

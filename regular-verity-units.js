(() => {
  'use strict';

  const units = {
    godverity: {
      n:'God Verity', rar:'Legendary', role:'Артиллерия', cost:430, dmg:44, rate:1.05, rng:120, col:'#ffe49b',
      d:'Золотой суд. Каждый четвёртый луч поражает ещё двух ближайших Шумов в радиусе 60 от цели. Каждый получает 80% урона луча. В фазе 2 луч достаёт до трёх соседей.'
    },
    nerdity: {
      n:'Nerdity', rar:'Epic', role:'Снайпер', cost:180, dmg:18, rate:.8, rng:130, col:'#80d9ff',
      d:'Точный расчёт. Каждый третий выстрел подряд по одной цели наносит двойной урон. При смене цели расчёт начинается заново. В фазе 2 рассчитанный выстрел наносит ×2,5 урона.'
    },
    freakity: {
      n:'Freakity', rar:'Epic', role:'Контроль', cost:210, dmg:25, rate:.8, rng:78, col:'#ffbb4c',
      d:'Липкий язык. Каждым третьим ударом замедляет до трёх наземных Шумов у цели на 35% на 1,2 с. Боссы замедляются на 15%. В фазе 2 радиус замедления растёт с 45 до 65.'
    },
    speedity: {
      n:'Speedity', rar:'Rare', role:'Скорострел', cost:125, dmg:8, rate:.32, rng:85, col:'#ff943d',
      d:'С ходу. Первый выстрел после установки или смены цели наносит на 50% больше урона. В фазе 2 надбавка первого выстрела растёт до 80%.'
    }
  };

  const aim = new WeakMap();

  function register() {
    for (const [key, unit] of Object.entries(units)) {
      TY[key] = unit;
      RA[key] = unit.rar;
    }
  }

  // Capture neighbours before damage can turn a splitter into two new enemies.
  function nearby(target, point, radius, limit, groundOnly = false) {
    const candidates = [];
    for (const enemy of G.en) {
      if (enemy === target || enemy.dead || enemy.po || inv(enemy) || (groundOnly && enemy.ty === 'bat')) continue;
      const [x,y] = pos(enemy.d);
      const distance = Math.hypot(x - point[0], y - point[1]);
      if (distance <= radius) candidates.push({enemy,distance});
    }
    candidates.sort((a,b) => a.distance - b.distance || b.enemy.d - a.enemy.d);
    return candidates.slice(0,limit).map(entry => entry.enemy);
  }

  function hitsOnTarget(tower, target) {
    let lock = aim.get(tower);
    if (!lock || lock.target !== target) {
      lock = {target,hits:0};
      aim.set(tower,lock);
    }
    return ++lock.hits;
  }

  function slow(enemy) {
    const amount = enemy.boss ? .15 : .35;
    if (enemy.sl > 0 && enemy.slp > amount) return;
    enemy.sl = enemy.slp === amount ? Math.max(enemy.sl || 0,1.2) : 1.2;
    enemy.slp = amount;
  }

  function attack(tower, target, damage, point, phaseTwo) {
    const fx = {from:[tower.x,tower.y - 6],phase:Boolean(phaseTwo)};
    switch (tower.k) {
      case 'godverity': {
        const judgement = tower.n % 4 === 0;
        const others = judgement ? nearby(target,point,60,phaseTwo ? 3 : 2) : [];
        fx.small = !judgement;
        fx.targets = others.map(enemy => pos(enemy.d));
        hit(target,damage);
        for (const enemy of others) hit(enemy,damage * .8);
        SpecialVerityEffects.emit(G,'judgement',point,fx);
        break;
      }
      case 'nerdity': {
        const solved = hitsOnTarget(tower,target) % 3 === 0;
        fx.small = !solved;
        hit(target,solved ? damage * (phaseTwo ? 2.5 : 2) : damage);
        SpecialVerityEffects.emit(G,'scan',point,fx);
        break;
      }
      case 'freakity': {
        const snare = tower.n % 3 === 0;
        fx.small = !snare;
        if (snare) {
          const grounded = target.ty !== 'bat';
          const caught = nearby(target,point,phaseTwo ? 65 : 45,grounded ? 2 : 3,true);
          if (grounded) caught.unshift(target);
          caught.forEach(slow);
          fx.targets = caught.map(enemy => pos(enemy.d));
        }
        hit(target,damage);
        SpecialVerityEffects.emit(G,'lash',point,fx);
        break;
      }
      case 'speedity': {
        const opening = hitsOnTarget(tower,target) === 1;
        fx.small = !opening;
        hit(target,opening ? damage * (phaseTwo ? 1.8 : 1.5) : damage);
        SpecialVerityEffects.emit(G,'slipstream',point,fx);
        break;
      }
    }
  }

  window.RegularVerityUnits = {units, register, attack};
})();

(() => {
  'use strict';

  const prism = {radius:58, targets:2, every:3, phaseEvery:2, power:.45, phasePower:.55};
  const pole = {life:1.8, recovery:4, every:3, phaseEvery:2,
    slow:[.25,.35], bossSlow:[.10,.15], bonus:[20,32], bossBonus:[13,21]};
  const beat = {radius:125, targets:3, life:3, every:4, phaseEvery:3, power:[.30,.45], cap:[24,50]};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const percent = fraction => Math.round(fraction * 100) + '%';
  const units = Object.freeze({
    prismity:{n:'Prismity',rar:'Epic',limited:true,unlockTickets:600,cost:295,dmg:24,rate:.96,rng:110,col:'#76ebff',
      ability:'Расщепление света',
      d:`Каждый ${prism.every}-й выстрел преломляется и наносит до ${prism.targets} соседям цели по ${percent(prism.power)} от урона главного выстрела. В фазе 2 — каждый ${prism.phaseEvery}-й на ${percent(prism.phasePower)}.`},
    polarity:{n:'Polarity',rar:'Legendary',limited:true,unlockTickets:900,cost:365,dmg:29,rate:1.10,rng:106,col:'#ffc860',
      ability:'Полярная метка',
      d:`Каждый ${pole.every}-й выстрел ставит метку на ${pole.life.toLocaleString('ru-RU')} с и замедляет цель на ${percent(pole.slow[0])}. Удар башни другого типа снимает метку и наносит ещё ${pole.bonus[0]} урона. В фазе 2 метка срабатывает каждый ${pole.phaseEvery}-й выстрел, замедляет на ${percent(pole.slow[1])} и добавляет ${pole.bonus[1]} урона. На боссах эффект слабее. Одна метка на врага за ${pole.recovery} с.`},
    metronity:{n:'Metronity',rar:'Mythic',limited:true,unique:true,unlockTickets:1300,cost:440,dmg:22,rate:1,rng:110,col:'#79edb6',
      ability:'Вступление в такт',
      d:`Каждый ${beat.every}-й выстрел подзаряжает до ${beat.targets} ближайших атакующих союзников на ${beat.life} с. Следующее попадание каждой башни наносит на ${percent(beat.power[0])} больше урона (до +${beat.cap[0]}). В фазе 2 — каждый ${beat.phaseEvery}-й выстрел и +${percent(beat.power[1])} (до +${beat.cap[1]}). Один Metronity на команду.`}
  });

  function register() {
    for (const [key, unit] of Object.entries(units)) {
      TY[key] = unit;
      RA[key] = unit.rar;
      EXU.push(key);
      MKNS[key] = 'лимитка за тикеты Арены хранилища';
      for (const phase of [1, 2]) {
        const size = 144, canvas = thCanvas(size, size), art = new Image();
        window.TicketLimitedArt.draw(canvas.getContext('2d'), key, phase, size);
        const imageKey = key + phase;
        IMG[imageKey] = canvas.toDataURL();
        art.src = IMG[imageKey];
        IM[imageKey] = art;
      }
    }
  }

  function ray(from, to, color) {
    G.shots.push({a:from[0], b:from[1], c:to[0], e:to[1], t:.24, col:color});
  }

  function effect(kind, point, points = []) {
    const list = G.ticketEffects ||= [];
    list.push({kind,point,points,start:G.ticketBattleTime || 0});
    if (list.length > 32) list.shift();
  }

  function refract(tower, target, damage, point, phaseTwo) {
    if (tower.n % (phaseTwo ? prism.phaseEvery : prism.every)) return;
    const nearby = [];
    for (const enemy of G.en) {
      if (enemy === target || enemy.dead || enemy.po || inv(enemy)) continue;
      const position = pos(enemy.d);
      const distance = Math.hypot(position[0] - point[0], position[1] - point[1]);
      if (distance <= prism.radius) nearby.push({enemy, position, distance});
    }
    nearby.sort((a,b) => a.distance - b.distance || b.enemy.d - a.enemy.d);
    const branches = nearby.slice(0, prism.targets);
    for (const {enemy, position} of branches) {
      ray(point, position, '#e59eff');
      hit(enemy, damage * (phaseTwo ? prism.phasePower : prism.power));
    }
    if (branches.length) effect('prism', point, branches.map(branch=>branch.position));
  }

  function marked(enemy, now) {
    return enemy.ticketPole?.until > now;
  }

  function magnetize(tower, target, point, phaseTwo) {
    const now = G.ticketBattleTime;
    if (tower.n % (phaseTwo ? pole.phaseEvery : pole.every) || target.dead || target.ticketPoleReady > now) return;
    const phase = Number(phaseTwo);
    target.ticketPole = {until:now + pole.life,
      slow:(target.boss ? pole.bossSlow : pole.slow)[phase],
      bonus:(target.boss ? pole.bossBonus : pole.bonus)[phase]};
    target.ticketPoleReady = now + pole.recovery;
    G.hasTicketEffects = true;
    effect('mark', point);
  }

  function charged(tower, now) {
    return tower.ticketBeat?.until > now;
  }

  function conduct(tower, phaseTwo) {
    if (tower.n % (phaseTwo ? beat.phaseEvery : beat.every)) return;
    const now = G.ticketBattleTime, phase = Number(phaseTwo), origin = [tower.x, tower.y];
    const nearby = [];
    for (const ally of G.units) {
      if (ally.k === 'metronity' || !(TY[ally.k]?.dmg > 0) || ally.po || charged(ally, now)) continue;
      const distance = Math.hypot(ally.x - tower.x, ally.y - tower.y);
      if (distance <= beat.radius) nearby.push({ally, distance});
    }
    nearby.sort((a,b) => a.distance - b.distance);
    const recipients = nearby.slice(0, beat.targets);
    for (const {ally} of recipients) {
      ally.ticketBeat = {until:now + beat.life, power:beat.power[phase], cap:beat.cap[phase]};
      ray(origin, [ally.x, ally.y], '#aafcd3');
    }
    if (recipients.length) {
      G.hasTicketEffects = true;
      effect('beat', origin, recipients.map(({ally})=>[ally.x,ally.y]));
    }
  }

  function attack(tower, target, damage, point, phaseTwo) {
    hit(target, damage);
    if (tower.k === 'prismity') refract(tower, target, damage, point, phaseTwo);
    else if (tower.k === 'polarity') magnetize(tower, target, point, phaseTwo);
    else if (tower.k === 'metronity') conduct(tower, phaseTwo);
  }

  function step(battle, dt) {
    battle.ticketBattleTime = (battle.ticketBattleTime || 0) + dt;
  }

  function slow(enemy, battle) {
    return marked(enemy, battle.ticketBattleTime) ? 1 - enemy.ticketPole.slow : 1;
  }

  function modifyDamage(battle, enemy, amount) {
    const tower = battle?.cu;
    if (!tower || enemy.dead || enemy.po || !(amount > 0)) return amount;
    const now = battle.ticketBattleTime;
    let bonus = 0;
    if (charged(tower, now)) {
      const charge = tower.ticketBeat;
      delete tower.ticketBeat;
      bonus += Math.min(charge.cap, amount * charge.power);
    }
    if (tower.k !== 'polarity' && marked(enemy, now) && !inv(enemy)) {
      bonus += enemy.ticketPole.bonus;
      delete enemy.ticketPole;
      effect('break', pos(enemy.d));
    }
    return amount + bonus;
  }

  function drawEffects(ctx, battle) {
    if (!battle.hasTicketEffects && !battle.ticketEffects?.length) return;
    const now = battle.ticketBattleTime || 0;
    ctx.save();
    if (battle.ticketEffects?.length) {
      battle.ticketEffects = battle.ticketEffects.filter(entry=>now-entry.start<.55);
      for (const entry of battle.ticketEffects) {
        const age = Math.max(0, now-entry.start) / .55;
        const progress = reducedMotion.matches ? .55 : age;
        const [px,py] = entry.point;
        ctx.globalAlpha = 1-age*.93;
        if (entry.kind==='prism') {
          ctx.beginPath();ctx.moveTo(px,py-16+progress*4);
          ctx.lineTo(px+13,py+8+progress*4);ctx.lineTo(px-13,py+8+progress*4);ctx.closePath();
          ctx.fillStyle='#74f7ff44';ctx.fill();ctx.strokeStyle='#c5f8ff';ctx.lineWidth=2;ctx.stroke();
          entry.points.forEach(([ex,ey],i)=>{
            ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(ex,ey);
            ctx.strokeStyle=i===0?'#ffa4e7':'#9aeeff';ctx.lineWidth=2.5;ctx.stroke();
          });
        } else if (entry.kind==='beat') {
          ctx.beginPath();ctx.arc(px,py,12+progress*20,0,Math.PI*2);
          ctx.strokeStyle='#79edb6';ctx.lineWidth=2;ctx.stroke();
          for (const [tx,ty] of entry.points) {
            const dx=tx-px,dy=ty-py;
            const x=px+dx*progress,y=py+dy*progress-8;
            ctx.fillStyle='#c7ffe6';
            ctx.beginPath();ctx.ellipse(x,y,4,3,-.25,0,Math.PI*2);ctx.fill();
            ctx.fillRect(x+3,y-10,2,10);ctx.fillRect(x+4,y-10,4,2);
          }
        } else {
          const release=entry.kind==='break', reach=12+progress*(release?14:7);
          ctx.strokeStyle=release?'#fff5b4':'#ffc860';ctx.lineWidth=2;
          ctx.beginPath();
          for (const side of [-1,1]) {
            ctx.moveTo(px+side*(reach-5),py-5);ctx.lineTo(px+side*reach,py);
            ctx.lineTo(px+side*(reach-5),py+5);
            if (release) {
              ctx.moveTo(px+side*(reach+3),py-5);ctx.lineTo(px+side*(reach+7),py-9);
              ctx.moveTo(px+side*(reach+3),py+5);ctx.lineTo(px+side*(reach+7),py+9);
            }
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha=1;
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd365';
    for (const enemy of battle.en) {
      if (!(enemy.ticketPoleVisual || marked(enemy, now)) || enemy.dead || enemy.po || inv(enemy)) continue;
      const [px, py] = pos(enemy.d);
      const radius = (ET[enemy.ty]?.r || 12) + 3;
      ctx.beginPath();
      ctx.arc(px, py, radius, -.9, .9);
      ctx.arc(px, py, radius, Math.PI - .9, Math.PI + .9);
      ctx.stroke();
    }
    ctx.fillStyle = '#aaffc2';
    for (const tower of battle.units) {
      if (!(tower.ticketBeatVisual || charged(tower, now))) continue;
      ctx.fillRect(tower.x - 3, tower.y - 22, 6, 3);
    }
    ctx.restore();
  }

  window.TicketLimitedUnits = units;
  window.TicketLimitedBattle = {register, attack, step, slow, modifyDamage, drawEffects, marked, charged};
})();

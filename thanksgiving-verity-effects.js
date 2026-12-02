(() => {
  'use strict';

  const impactTimes = {seedBlock: .46, berryPuddle: .58, pieBurst: .4, leafWhirl: .64, hackPulse: .35};
  const projectileTypes = [
    'pumpkity', 'turkeyity', 'cranberrity', 'pieity', 'cornucopity', 'harvestity', 'turkinity', 'hacketurkity'
  ];

  function add(battle, kind, point, origin = null, phase = false) {
    const effects = battle.thAbilityEffects ||= [];
    const effect = {kind, point, origin, phase, started: performance.now()};
    if (effects.length >= 56) effects.shift();
    effects.push(effect);
    if (!battle.coop || battle.guest) return;
    const packets = battle.thAbilityPackets ||= [];
    battle.thAbilitySeq = (battle.thAbilitySeq || 0) + 1;
    effect.id = battle.thAbilitySeq;
    if (packets.length >= 24) packets.shift();
    packets.push(effect);
  }

  function snapshot(battle) {
    if (!battle.thAbilityPackets?.length) return null;
    const now = performance.now();
    const fresh = battle.thAbilityPackets.filter(effect => now - effect.started < 850);
    battle.thAbilityPackets = fresh;
    return fresh.length ? fresh.map(({id, kind, point, origin, phase, started}) =>
      ({id, kind, point, origin, phase, age: now - started})) : null;
  }

  function applySnapshot(battle, values) {
    if (!Array.isArray(values)) return;
    const effects = battle.thAbilityEffects ||= [];
    const pointOk = point => Array.isArray(point) && point.length === 2 &&
      point.every(value => Number.isFinite(value) && Math.abs(value) < 1600);
    const now = performance.now();
    for (const value of values.slice(-24)) {
      if (!value || !Number.isSafeInteger(value.id) || value.id <= (battle.thLastAbilityId || 0) ||
          !Number.isFinite(value.age) || value.age < 0 || value.age >= 850 || !pointOk(value.point)) continue;
      const impact = Object.hasOwn(impactTimes, value.kind);
      if (impact ? value.origin !== null : (!projectileTypes.includes(value.kind) || !pointOk(value.origin))) continue;
      const duration = (impactTimes[value.kind] || .24) * 1000;
      battle.thLastAbilityId = value.id;
      if (effects.length >= 56) effects.shift();
      effects.push({kind: value.kind, point: value.point, origin: value.origin, phase: value.phase === true,
        started: now - Math.min(value.age, duration * .60)});
    }
  }

  function projectile(c, effect, progress) {
    const [a, b] = effect.origin, [x, y] = effect.point;
    c.translate(a + (x - a) * progress, b + (y - b) * progress);
    c.rotate(Math.atan2(y - b, x - a));
    const key = effect.kind;
    if (key === 'turkeyity' || key === 'turkinity') {
      const color = key === 'turkinity' ? '#ffef9f' : '#ecc399';
      thPoly(c, [[-10, 1], [-5, -4], [3, -5], [9, 0], [4, 2], [0, 2], [-1, 4], [-7, 4]], color, '#9b5b39', 1);
      thPoly(c, [[-11, 4], [6, -1]], null, '#fbedd1', 1.25);
    } else if (key === 'pieity') {
      thPoly(c, [[-9, 6], [9, 2], [-5, -8]], '#ffc774', '#8a3c22', 1.2);
      thPoly(c, [[-9, 6], [-5, -8], [-1, -5], [-5, 5]], '#9c572c');
      thEllipse(c, -1, 0, 1.8, 1.3, '#e56e55');
    } else if (key === 'harvestity') {
      thLeaf(c, 0, 0, 15, progress * 3, '#e88d46');
    } else if (key === 'cranberrity') {
      thEllipse(c, 0, 0, 7, 4.2, '#bc3b6d');
      thEllipse(c, 2, -1, 2.1, 1.25, '#ffc1cf');
    } else if (key === 'hacketurkity') {
      c.fillStyle = '#61f9aa'; c.fillRect(-8, -3, 15, 5);
      c.fillStyle = '#be95ff'; c.fillRect(-12, 3, 7, 2);
    } else {
      const color = key === 'cornucopity' ? '#ffd36e' : '#ffb255';
      thEllipse(c, 0, 0, 7, 3, color);
      thEllipse(c, 1, -1, 2.5, 1.1, '#fff1c8');
    }
  }

  function impact(c, effect, progress) {
    c.translate(...effect.point);
    if (effect.kind === 'seedBlock') {
      c.translate(0, -15);
      c.fillStyle = '#6b3229de'; c.strokeStyle = '#ffcb74'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillRect(-4, -1, 8, 2);
      return;
    }
    if (effect.kind === 'berryPuddle') {
      thEllipse(c, 0, 8, 14 + progress * 10, 4 + progress * 4, '#a6245aab');
      for (let i = 0; i < 4; i++) thEllipse(c, (i - 1.5) * 7, 7 - i % 2 * 4, 2.1, 1.8, '#ffc1d0');
      return;
    }
    if (effect.kind === 'hackPulse') {
      c.strokeStyle = '#8fffc1'; c.lineWidth = 2;
      const radius = 7 + progress * 27;
      c.strokeRect(-radius, -radius * .56, radius * 2, radius * 1.12);
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i % 2 ? '#b083fb' : '#68ffc0';
        c.fillRect(Math.cos(i * 1.68) * radius, Math.sin(i * 1.68) * radius * .56, 5, 2);
      }
      return;
    }
    const leaves = effect.kind === 'leafWhirl';
    const amount = leaves ? 9 : 6, radius = (leaves ? 72 : 48) * progress;
    const palette = leaves ? ['#ffd279', '#e28b4d', '#c45b39'] : ['#ffc16b', '#f7a94b', '#a86336'];
    for (let i = 0; i < amount; i++) {
      const angle = i * Math.PI * 2 / amount + (leaves ? progress * 2.7 : 0);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * (leaves ? .70 : .56) - progress * 6;
      if (leaves) thLeaf(c, x, y, 13, angle + .6, palette[i % 3]);
      else thPoly(c, [[x - 3, y + 2], [x + 3, y - 1], [x, y - 5]], palette[i % 3]);
    }
    if (leaves && effect.phase) {
      c.strokeStyle = '#f9d793b0'; c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(0, 0, radius, radius * .7, 0, .2, Math.PI * 1.75); c.stroke();
    }
  }

  function drawAuras(c, battle, now, reduced) {
    const sources = battle.units.filter(unit => unit.k === 'cornucopity');
    if (!sources.length) return;
    const allies = new Map();
    const drift = reduced ? 0 : Math.sin(now / 280) * 2;
    c.save();
    for (const unit of sources) {
      const active = (battle.p2 && battle.cool <= 0) || unit.inf > 0;
      c.strokeStyle = active ? '#ffdc84d9' : '#f2b34a9d';
      c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(unit.x, unit.y + 10, 20, 7, 0, 0, Math.PI * 2); c.stroke();
      if (battle.selU === unit) {
        c.setLineDash([6, 7]);
        c.beginPath(); c.arc(unit.x, unit.y, 95, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
      }
      for (const ally of battle.units) {
        if (ally === unit || Math.hypot(unit.x - ally.x, unit.y - ally.y) > 95) continue;
        allies.set(ally, active || allies.get(ally));
      }
    }
    for (const [ally, active] of allies) {
      c.fillStyle = active ? '#ffe9a7' : '#ffc96b';
      c.fillRect(ally.x - 1, ally.y - 28 + drift, 3, 7);
      c.fillRect(ally.x - 3, ally.y - 26 + drift, 7, 3);
    }
    c.restore();
  }

  function draw(c, battle) {
    const now = performance.now();
    const reduced = thReducedMotion();
    const effects = battle.thAbilityEffects;
    if (effects?.length) {
      let active = 0;
      for (const effect of effects) {
        const progress = Math.max(0, (now - effect.started) / 1000 / (impactTimes[effect.kind] || .24));
        if (progress >= 1) continue;
        effects[active++] = effect;
        c.save();
        c.globalAlpha = Math.min(1, (1 - progress) * 2);
        if (effect.origin) projectile(c, effect, reduced ? .85 : progress);
        else impact(c, effect, reduced ? .60 : progress);
        c.restore();
      }
      effects.length = active;
    }
    drawAuras(c, battle, now, reduced);
  }

  window.ThanksgivingEffects = {add, draw, snapshot, applySnapshot};
})();

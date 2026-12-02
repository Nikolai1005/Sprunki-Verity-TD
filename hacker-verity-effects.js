(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const durations = {glitch: .38, firePulse: .45, virus: .45, virusSpread: .44, hack: .24, hackChain: .36};
  const queueLimit = 24;
  const snapshotAge = 740;

  function add(battle, type, [ax, ay], [bx, by], phase) {
    const now = performance.now();
    const events = (battle.hackerVisual ||= []);
    battle.hackerVisualId = (battle.hackerVisualId || 0) + 1;
    events.push({id: battle.hackerVisualId, type, ax, ay, bx, by, phase, at: now});
    if (events.length > queueLimit) events.splice(0, events.length - queueLimit);
  }

  function snapshot(battle) {
    const cutoff = performance.now() - snapshotAge;
    const events = battle.hackerVisual?.filter(event => event.at >= cutoff).slice(-12);
    if (!events?.length) return;
    return events.map(({id, type, ax, ay, bx, by, phase}) =>
      [id, type, Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), phase]);
  }

  function receive(battle, rows) {
    if (!Array.isArray(rows)) return;
    const now = performance.now();
    const events = (battle.hackerVisual ||= []);
    let newest = battle.hackerVisualId || 0;
    for (const row of rows.slice(-12)) {
      if (!Array.isArray(row)) continue;
      const [id, type, ax, ay, bx, by, phase] = row;
      if (!Number.isSafeInteger(id) || id <= newest || !Object.hasOwn(durations, type) ||
          ![ax, ay, bx, by].every(coordinate => Number.isFinite(coordinate) && coordinate >= -128 && coordinate <= 768)) continue;
      events.push({id, type, ax, ay, bx, by, phase: phase === 1 ? 1 : 0, at: now});
      newest = id;
    }
    battle.hackerVisualId = newest;
    if (events.length > queueLimit) events.splice(0, events.length - queueLimit);
  }

  function walls(ctx, battle, radius) {
    if (!battle.units.some(unit => unit.k === 'fwall')) return;
    const time = reducedMotion.matches ? 0 : performance.now() / 1000;
    ctx.save();
    for (const unit of battle.units) {
      if (unit.k !== 'fwall') continue;
      const phase = battle.p2 && battle.cool <= 0 || unit.inf > 0;
      const warm = phase ? '#fff29f' : '#ffae50';
      const edge = phase ? '#fb6548' : '#df4929';
      ctx.lineWidth = 2;
      ctx.fillStyle = '#ff873611';
      ctx.strokeStyle = '#ff824b90';
      ctx.beginPath();
      ctx.arc(unit.x, unit.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tall segmented panels keep the barrier readable wherever the road crosses it.
      for (let index = 0; index < 12; index++) {
        const angle = index * Math.PI / 6;
        const x1 = unit.x + Math.cos(angle - .19) * radius;
        const y1 = unit.y + Math.sin(angle - .19) * radius;
        const x2 = unit.x + Math.cos(angle + .19) * radius;
        const y2 = unit.y + Math.sin(angle + .19) * radius;
        const height = 12 + Math.sin(time * 4 + index * 1.7) * 2;
        ctx.globalAlpha = .67;
        ctx.fillStyle = edge;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1, y1 - height);
        ctx.lineTo(x2, y2 - height);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = .91;
        ctx.strokeStyle = warm;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1, y1 - height);
        ctx.lineTo(x2, y2 - height);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function glitch(ctx, event, progress) {
    const {ax, ay, bx, by, phase} = event;
    const dx = bx - ax;
    const dy = by - ay;
    const color = phase ? '#ff7ade' : '#ba89ff';
    const pieces = phase ? 10 : 7;
    for (let index = 0; index < pieces; index++) {
      const row = (index % 5) * 4 - 9;
      const shift = Math.min(1, progress * 1.6 + index * .06);
      const px = ax + dx * shift + Math.sin(index * 3 + progress * 12) * 9;
      const py = ay + dy * shift + row;
      ctx.fillStyle = index % 2 ? color : '#a9f6fc';
      ctx.fillRect(px - 8 - index % 3, py, 18 - index % 5, 2);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 11, by - 13, 22, 23);
    if (Math.hypot(dx, dy) > 2) {
      ctx.translate(bx, by - 15);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 5);
      ctx.moveTo(-3, -5);
      ctx.lineTo(3, 0);
      ctx.lineTo(-3, 5);
      ctx.stroke();
    }
  }

  function firePulse(ctx, {ax, ay}, progress) {
    const radius = 16 + 39 * progress;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ff703a';
    ctx.beginPath();
    ctx.arc(ax, ay, radius, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff09a';
    ctx.beginPath();
    for (let index = 0; index < 10; index++) {
      const angle = index * Math.PI / 5 + progress * .45;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      ctx.moveTo(ax + radius * dx, ay + radius * dy);
      ctx.lineTo(ax + (radius + 7) * dx, ay + (radius + 7) * dy);
    }
    ctx.stroke();
  }

  function virus(ctx, event, progress) {
    const spread = event.type === 'virusSpread';
    for (let index = 0; index < 5; index++) {
      const travel = spread ? Math.min(1, progress * 1.3 + index * .1) : 0;
      const angle = index * Math.PI * 2 / 5;
      const radius = spread ? 5 : 6 + progress * 12;
      const px = event.ax + (event.bx - event.ax) * travel + Math.cos(angle) * radius;
      const py = event.ay + (event.by - event.ay) * travel + Math.sin(angle) * radius;
      ctx.fillStyle = index % 2 ? '#9aeb3e' : '#d9ff94';
      ctx.beginPath();
      ctx.arc(px, py, event.phase ? 3.2 : 2.4, 0, 7);
      ctx.fill();
    }
  }

  function hack(ctx, event, progress) {
    const {ax, ay, bx, by} = event;
    ctx.strokeStyle = '#67ffad';
    ctx.lineWidth = 2;
    if (event.type === 'hackChain') {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo((ax + bx) / 2 + 5, (ay + by) / 2 - 7);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    const size = 17 + 5 * progress;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(bx + size * side, by + 7);
      ctx.lineTo(bx + size * side, by - 14);
      ctx.lineTo(bx + (size - 7) * side, by - 14);
    }
    ctx.stroke();
  }

  function status(ctx, battle, position) {
    for (const enemy of battle.en) {
      if (enemy.dead || enemy.po || !(enemy.poi?.t > 0 || enemy.rev > 0 || enemy.firewallSlow)) continue;
      const [px, py] = position(enemy.d);
      if (enemy.firewallSlow) {
        ctx.strokeStyle = '#ff925bbb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(px, py + 7, 13, 6, 0, 0, 7);
        ctx.stroke();
      }
      if (enemy.poi?.t > 0) {
        ctx.fillStyle = '#b7f566';
        ctx.beginPath();
        ctx.arc(px + 7, py - 7, 3, 0, 7);
        ctx.arc(px + 12, py - 10, 2, 0, 7);
        ctx.fill();
      }
      if (enemy.rev > 0) {
        ctx.fillStyle = '#91ffbf';
        ctx.font = '700 11px monospace';
        ctx.fillText('◀◀', px - 7, py + 16);
      }
    }
  }

  function draw(ctx, battle, position) {
    ctx.save();
    status(ctx, battle, position);
    ctx.restore();
    const events = battle.hackerVisual;
    if (!events?.length) return;
    const now = performance.now();
    battle.hackerVisual = events.filter(event => now - event.at < snapshotAge);
    for (const event of battle.hackerVisual) {
      const elapsed = (now - event.at) / (durations[event.type] * 1000);
      if (elapsed < 0 || elapsed >= 1) continue;
      const progress = reducedMotion.matches ? .6 : elapsed;
      ctx.save();
      ctx.globalAlpha = reducedMotion.matches ? .65 : 1 - elapsed * .87;
      if (event.type === 'glitch') glitch(ctx, event, progress);
      else if (event.type === 'firePulse') firePulse(ctx, event, progress);
      else if (event.type === 'virus' || event.type === 'virusSpread') virus(ctx, event, progress);
      else hack(ctx, event, progress);
      ctx.restore();
    }
  }

  window.HackerVerityEffects = Object.freeze({add, walls, draw, snapshot, receive});
})();

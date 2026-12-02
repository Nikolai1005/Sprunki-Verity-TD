(() => {
  'use strict';

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = {
    burst: .28, charm: .65, heal: .65, critical: .34, recoil: .36, copy: .48,
    star: .75, void: .75, bond: .75, strike: .32, curse: .58, stun: .48,
    ember: .53, flare: .64, aura: .62, bat: .24, ghost: .6, drain: .72,
    bone: .25, wall: 1.5, harvest: .8, shard: .28
  };

  function add(type, point, options = {}) {
    if (!G || !Object.hasOwn(duration,type)) return;
    G.classicEffectId = (G.classicEffectId || 0) + 1;
    const entry = {type, point, ...options, id:G.classicEffectId, at:performance.now()};
    remember(G,entry);
  }

  function remember(battle,entry) {
    const effects = battle.classicEffects ||= [];
    effects.push(entry);
    if (effects.length > 64) effects.shift();
  }

  function recoil(enemy, distance) {
    const next = Math.max(0, enemy.d - distance);
    if (next === enemy.d) return false;
    enemy.d = next;
    enemy.orbitRevision = (enemy.orbitRevision || 0) + 1;
    return true;
  }

  function advanceFlee(enemy, dt) {
    if (!(enemy.classicFlee > 0) || enemy.boss || enemy.po) return 0;
    const elapsed = Math.min(dt, enemy.classicFlee);
    enemy.classicFlee -= elapsed;
    recoil(enemy, elapsed * 60);
    return elapsed;
  }

  function ring(c, x, y, radius) {
    c.beginPath();
    c.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
    c.stroke();
  }

  function ray(c, a, b) {
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.stroke();
  }

  function sparks(c, count, radius, turn = 0) {
    for (let n = 0; n < count; n++) {
      const angle = n * Math.PI * 2 / count + turn;
      const a = [Math.cos(angle), Math.sin(angle)];
      ray(c, [a[0] * radius, a[1] * radius], [a[0] * (radius + 5), a[1] * (radius + 5)]);
    }
  }

  function heart(c, x0, y0, size) {
    c.beginPath();
    c.moveTo(x0, y0 + size);
    c.bezierCurveTo(x0 - size * 2, y0 - size * .5, x0 - size * .85, y0 - size * 1.55, x0, y0 - size * .61);
    c.bezierCurveTo(x0 + size * .85, y0 - size * 1.55, x0 + size * 2, y0 - size * .5, x0, y0 + size);
    c.fill();
  }

  function bolt(c, radius, height) {
    c.beginPath();
    c.moveTo(-radius, height);
    c.lineTo(-2, height - 5);
    c.lineTo(1, height + 4);
    c.lineTo(radius, height);
    c.stroke();
  }

  function star(c, x0, y0, size, sides = 4) {
    c.beginPath();
    for (let i = 0; i < sides * 2; i++) {
      const angle = i * Math.PI / sides - Math.PI / 2;
      const scale = i % 2 ? .4 : 1;
      c.lineTo(x0 + Math.cos(angle) * size * scale, y0 + Math.sin(angle) * size * scale);
    }
    c.closePath();
    c.fill();
  }

  function bone(c, length = 11) {
    c.fillRect(-2, -length * .5, 4, length);
    for (const sign of [-1, 1]) {
      c.beginPath();
      c.arc(-2, sign * length * .5, 2.8, 0, Math.PI * 2);
      c.arc(2, sign * length * .5, 2.8, 0, Math.PI * 2);
      c.fill();
    }
  }

  function projectile(c, effect, progress) {
    const {type, from, point, color} = effect;
    const dx = point[0] - from[0], dy = point[1] - from[1];
    if (type === 'burst') {
      c.strokeStyle = color || '#fff092';
      c.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const travel = Math.min(1, progress * 1.65 - i * .24);
        if (travel <= 0) continue;
        const body = Math.max(0, travel - .16);
        ray(c,[from[0]+body*dx,from[1]+body*dy + (i-1)*3],
          [from[0]+travel*dx,from[1]+travel*dy + (i-1)*3]);
      }
      return;
    }
    c.translate(from[0] + dx * progress, from[1] + dy * progress);
    c.rotate(Math.atan2(dy, dx));
    c.fillStyle = color || (type === 'bat' ? '#261039' : '#fff3d4');
    if (type === 'shard') {
      c.strokeStyle = '#e8ffa8';
      c.lineWidth = 1.6;
      ray(c, [-16,0], [1,0]);
      c.beginPath();c.moveTo(8,0);c.lineTo(-2,-5);c.lineTo(-7,0);c.lineTo(-2,5);c.closePath();
      c.fill();c.stroke();
      return;
    }
    if (type === 'bone') {
      c.rotate(progress * Math.PI * 2);
      bone(c);
      return;
    }
    const flap = 6 + 4 * Math.abs(Math.sin(progress * Math.PI * 3));
    c.beginPath();
    c.moveTo(6,0);
    c.quadraticCurveTo(2,-flap,-5,-flap);
    c.lineTo(-2,-4);
    c.lineTo(-5,0);
    c.lineTo(-2,4);
    c.lineTo(-5,flap);
    c.quadraticCurveTo(2,flap,6,0);
    c.fill();
  }

  function drawEffect(c, effect, progress) {
    const {type, point, from, radius = 30, color, angle = 0} = effect;
    if (type === 'burst' || type === 'bat' || type === 'bone' || type === 'shard') {
      projectile(c, effect, progress);
      return;
    }
    c.translate(...point);
    c.lineWidth = 2.4;
    switch (type) {
      case 'charm':
      case 'heal':
        c.fillStyle = type === 'heal' ? '#b9ffe2' : '#ffc3dd';
        for (let i = -1; i < 2; i++) heart(c, i * 10, -5 - progress * (21 - Math.abs(i) * 5), 4.5);
        break;
      case 'strike':
      case 'critical':
        c.strokeStyle = type === 'critical' ? '#ffe485' : '#ff766b';
        c.rotate(angle + progress * .45);
        for (let i = -1; i <= 1; i++) ray(c,[-8, i * 5 + 6],[10, i * 5 - 8]);
        if (type === 'critical') {
          c.fillStyle = '#fff6b8';
          star(c, 5, -12, 5 + progress * 9);
        }
        break;
      case 'recoil':
        c.strokeStyle = '#a4e8ff';
        c.rotate(angle);
        for (let i = 0; i < 3; i++) {
          const x0 = (i - 1) * 9 + progress * 15;
          ray(c,[x0 - 5,-8],[x0,0]);
          ray(c,[x0,0],[x0 - 5,8]);
        }
        break;
      case 'copy':
        c.strokeStyle = '#8edaff';
        for (let i = 0; i < 3; i++) {
          const offset = (i - 1) * radius * progress * .38;
          c.globalAlpha *= .88;
          ring(c, offset, -4, 12 + progress * 5);
          c.fillStyle = '#d1f6ff';
          c.fillRect(offset - 4,-6,2,2);
          c.fillRect(offset + 2,-6,2,2);
        }
        ring(c, 0, 0, 10 + radius * progress);
        break;
      case 'star':
        c.strokeStyle = '#bcabff';
        c.fillStyle = '#e3d8ff';
        for (const offset of [-.3, .05, .37]) {
          const x0 = radius * offset;
          const y0 = -38 * Math.max(0, 1 - progress * 2.3) - Math.abs(offset) * 20;
          ray(c,[x0-6,y0-13],[x0,y0]);
          star(c,x0,y0,5 + Math.min(.5, progress) * 8);
        }
        if (progress>.37) ring(c,0,0,radius * progress);
        break;
      case 'void': {
        c.fillStyle = '#220d48';
        c.strokeStyle = '#d2afff';
        const scale = Math.sin(progress * Math.PI) * .85 + .15;
        c.beginPath(); c.arc(0, 0, 18 * scale, 0, Math.PI * 2); c.fill();
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.ellipse(0, 0, radius * scale, radius * scale * .38, progress * 2 + i * Math.PI / 3, 0, Math.PI * 2);
          c.stroke();
        }
        break;
      }
      case 'bond':
      case 'drain':
        if (from) {
          c.strokeStyle = type === 'drain' ? '#ff82a5' : '#d392ff';
          c.setLineDash([6, 4]);
          c.lineDashOffset = -progress * 24;
          ray(c,[from[0]-point[0],from[1]-point[1]],[0,0]);
          c.setLineDash([]);
          ring(c,0,0,15+progress*8);
        }
        break;
      case 'curse':
        c.strokeStyle = '#dcb0ff';
        c.rotate(angle + progress * .72);
        for (let i = 0; i < 4; i++) {
          c.rotate(Math.PI / 2);
          bolt(c, 13 + progress * 6, 11);
        }
        break;
      case 'stun':
        c.strokeStyle = '#ffe88b';
        c.fillStyle = '#fff5a8';
        star(c,-9,-18-progress*8,6,5);
        star(c,9,-14-progress*10,4,5);
        if (effect.radius) ring(c,0,0,18 + radius * progress * .72);
        break;
      case 'ember':
      case 'flare':
        c.strokeStyle = '#ffe0a2';
        c.fillStyle = type === 'ember' ? '#ff9e48' : '#ffcb78';
        for (let i = -2; i <= 2; i++) {
          const x0 = i * radius * progress * .30;
          c.beginPath();
          c.ellipse(x0, -progress * (6 + Math.abs(i) * 6), 2.5, 5, i * -.3, 0, Math.PI * 2);
          c.fill();
        }
        if (type === 'flare') ring(c,0,0,10 + radius * progress);
        break;
      case 'aura':
        c.strokeStyle = color || '#ffe48a';
        c.setLineDash([4,6]);
        ring(c,0,0,radius*(.66+progress*.34));
        c.setLineDash([]);
        break;
      case 'ghost':
        c.strokeStyle = '#d8fcff';
        c.beginPath();
        c.arc(0,-progress*15,12+progress*8,.15,Math.PI*1.95);
        c.stroke();
        sparks(c,4,11+radius*progress*.65);
        break;
      case 'wall':
        c.rotate(angle);
        c.fillStyle = '#f9ebce';
        for (let i = -2; i <= 2; i++) {
          c.save();
          c.translate(i * 12, Math.abs(i) * 2 + 5 * Math.max(0, 1 - progress * 4));
          c.rotate(i * .15);
          bone(c, 24 - Math.abs(i) * 3);
          c.restore();
        }
        break;
      case 'harvest':
        c.strokeStyle = '#e5c7ff';
        c.rotate(progress*.7);
        ring(c,0,0,12+radius*progress);
        sparks(c,5,12+radius*progress,.4);
        break;
    }
  }

  function draw(ctx, battle) {
    const effects = battle.classicEffects;
    if (!effects?.length) return;
    const now = performance.now();
    battle.classicEffects = effects.filter(effect => now - effect.at < duration[effect.type] * 1000);
    for (const effect of battle.classicEffects) {
      const progress = (now - effect.at) / (duration[effect.type] * 1000);
      ctx.save();
      ctx.globalAlpha = 1 - progress * progress;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawEffect(ctx, effect, reduceMotion.matches ? .48 : progress);
      ctx.restore();
    }
  }

  function snapshot(battle) {
    const now = performance.now();
    return battle.classicEffects?.filter(effect => now-effect.at<duration[effect.type]*1000).slice(-16)
      .map(({id,type,point,from,radius,color,angle,at}) => [id,type,point,from||null,radius||0,color||'',angle||0,Math.round(now-at)]);
  }

  function onBoard(point) {
    return Array.isArray(point)&&point.length===2&&Number.isFinite(point[0])&&Number.isFinite(point[1])&&
      point[0]>=-100&&point[0]<=740&&point[1]>=-100&&point[1]<=500;
  }

  function receive(battle,events) {
    if (!Array.isArray(events)) return;
    const now = performance.now();
    for (const row of events.slice(-16)) {
      if (!Array.isArray(row)) continue;
      const [id,type,point,from,radius,color,angle,age] = row;
      if (!Number.isSafeInteger(id)||id<=(battle.classicEffectReceived||0)||typeof type!=='string'||!Object.hasOwn(duration,type)||
          !onBoard(point)||(from!==null&&!onBoard(from))||!Number.isFinite(angle)||!Number.isFinite(age)||
          age<0||!Number.isFinite(radius)||radius<0||radius>170) continue;
      if ((type==='burst'||type==='bat'||type==='bone'||type==='shard')&&!from) continue;
      battle.classicEffectReceived=id;
      const dynamicAge=Math.min(age,duration[type]*500);
      remember(battle,{id,type,point,from,radius:radius||undefined,color:typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?color:undefined,
        angle,at:now-dynamicAge});
    }
  }

  window.ClassicVerityEffects = Object.freeze({add, draw, recoil, advanceFlee, snapshot, receive});
})();

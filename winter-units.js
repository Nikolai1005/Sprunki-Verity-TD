(() => {
  'use strict';

  const frost = {
    shots: [3, 2],
    radius: [48, 58],
    slow: [.20, .28],
    bossSlow: [.08, .12],
    time: [1.25, 1.55],
    splash: .30,
    sideTargets: 3
  };
  const glacier = {
    shots: [3, 2],
    radius: [58, 68],
    slow: [.14, .22],
    extra: [.08, .10],
    cap: [.48, .55],
    bossCap: [.12, .15],
    time: [1.4, 1.7]
  };
  const shatter = { cooldown: 4.8, power: .70, bossPower: .50, stagger: .42 };

  const pct = value => Math.round(value * 100) + '%';
  const seconds = value => value.toLocaleString('ru-RU') + ' с';
  const units = Object.freeze({
    frostity: {
      n: 'Frostity', rar: 'Epic', limited: true, cost: 245, dmg: 13, rate: .95, rng: 103, col: '#91ddff',
      d: `Каждый ${frost.shots[0]}-й выстрел выпускает ледяную волну. Она замедляет цель и до ${frost.sideTargets} соседей на ${pct(frost.slow[0])} на ${seconds(frost.time[0])}. Соседи получают ${pct(frost.splash)} урона выстрела. Во второй фазе волна идёт каждый ${frost.shots[1]}-й выстрел, шире и замедляет на ${pct(frost.slow[1])}. Боссы замедляются слабее.`
    },
    glacierity: {
      n: 'Glacierity', rar: 'Legendary', limited: true, unique: true, cost: 365, dmg: 16, rate: 1.10, rng: 108, col: '#9dffe8',
      d: `Каждый ${glacier.shots[0]}-й выстрел создаёт поле на ${seconds(glacier.time[0])}. В поле враги замедляются как минимум на ${pct(glacier.slow[0])}, а уже замедленные теряют ещё ${pct(glacier.extra[0])} от обычной скорости, до предела. Во второй фазе поле шире, держится ${seconds(glacier.time[1])} и появляется каждый ${glacier.shots[1]}-й выстрел. На боссов действует слабее. Один на команду.`
    },
    ancientfrostlord: {
      n: 'Ancient Frost Lord', rar: 'Mythic', limited: true, unique: true, cost: 510, dmg: 23, rate: 1.15, rng: 121, col: '#b7c6ff',
      d: `Раскалывает цель под действием Frostity или Glacierity. Такой выстрел наносит на ${pct(shatter.power)} больше урона обычному врагу и на ${pct(shatter.bossPower)} больше боссу, не чаще раза в ${seconds(shatter.cooldown)} на цель. Во второй фазе раскол ненадолго оглушает обычного врага. Один на команду.`
    }
  });

  const palettes = {
    frostity: ['#e8fbff', '#91daed', '#427aab', '#4289c6'],
    glacierity: ['#effff2', '#8debd9', '#287f92', '#236c82'],
    ancientfrostlord: ['#fbf3ff', '#a8b6fb', '#404279', '#544684']
  };

  function paint(ctx, key, phase) {
    const awakened = phase === 2;
    const [light, color, shade, armor] = palettes[key];
    const ink = '#101d3c';
    ctx.translate(72, 72);

    function oval(x, y, radiusX, radiusY, fill) {
      ctx.beginPath();
      ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function polygon(points, fill, stroke = ink, width = 2.6) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    }

    function ice(x, y, width, height, tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      const edge = width * .49;
      polygon([[0, -height], [edge, -height * .38], [edge, height * .28], [0, height * .44], [-edge, height * .28], [-edge, -height * .38]], color);
      polygon([[0, -height], [edge, -height * .38], [edge, height * .28], [0, height * .44]], shade, null);
      polygon([[0, -height * .82], [-edge * .73, -height * .35], [0, -height * .18]], light, null);
      ctx.restore();
    }

    function sparkle(x, y, radius) {
      polygon([[x, y - radius], [x + 1.3, y - 1.3], [x + radius, y], [x + 1.3, y + 1.3],
        [x, y + radius], [x - 1.3, y + 1.3], [x - radius, y], [x - 1.3, y - 1.3]], light, null);
    }

    oval(0, 56, 49, 5, '#101d3c66');
    if (awakened) {
      const halo = ctx.createRadialGradient(0, -8, 30, 0, -8, 69);
      halo.addColorStop(0, shade);
      halo.addColorStop(.63, color + '99');
      halo.addColorStop(1, color + '00');
      oval(0, -8, 70, 64, halo);
      ctx.beginPath();
      ctx.ellipse(0, 7, 61, 38, -.38, 0, Math.PI * 2);
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      sparkle(-56, -24, 5);
      sparkle(58, 19, 7);
    }

    if (key === 'frostity') {
      polygon([[-41, 17], [-47, 37], [-30, 49], [25, 48], [44, 30], [37, 16]], armor);
      ice(-34, -21, 17, awakened ? 36 : 25, -.40);
      ice(32, -21, 18, awakened ? 32 : 23, .29);
      ice(6, -30, 21, awakened ? 35 : 30, .18);
    } else if (key === 'glacierity') {
      polygon([[-45, 4], [-58, 24], [-44, 45], [-11, 48], [15, 48], [46, 44], [59, 24], [42, 4]], armor);
      ice(-47, 14, 20, awakened ? 37 : 26, -.45);
      ice(47, 14, 20, awakened ? 37 : 26, .45);
      ice(-22, -28, 21, 27, -.3);
      ice(17, -31, 24, awakened ? 39 : 31, .16);
    } else {
      polygon([[-39, 5], [-53, 33], [-42, 52], [-5, 43], [4, 52], [39, 55], [56, 33], [38, 5]], armor);
      polygon([[-42, 27], [-32, 36], [0, 42], [31, 36], [40, 26], [47, 32], [33, 49], [0, 52], [-33, 49], [-49, 33]], color);
      ice(-41, 12, 14, awakened ? 29 : 21, -.68);
      ice(42, 12, 14, awakened ? 29 : 21, .68);
    }

    oval(0, 1, 44, 42, ink);
    const surface = ctx.createRadialGradient(-14, -19, 4, 0, 3, 51);
    surface.addColorStop(0, light);
    surface.addColorStop(.42, color);
    surface.addColorStop(1, shade);
    oval(0, 0, 40, 38, surface);
    ctx.beginPath();
    ctx.arc(-2, 1, 34, 3.6, 4.72);
    ctx.strokeStyle = light + 'a6';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (key === 'ancientfrostlord') {
      polygon([[-35, -18], [-43, -45], [-25, -35], [-12, -52], [-1, -39],
        [13, -55], [25, -36], [42, -46], [35, -18]], '#b39772');
      polygon([[-32, -22], [-38, -38], [-22, -30], [-13, -45], [-2, -32],
        [11, -46], [24, -30], [36, -38], [32, -22]], '#eee1ae', null);
      ice(1, -28, 11, awakened ? 24 : 13, 0);
      polygon([[-17, 21], [0, 28], [17, 21], [10, 32], [0, 38], [-10, 32]], light, null);
    } else if (key === 'glacierity') {
      polygon([[-39, -8], [-28, -24], [25, -24], [39, -9], [28, -13], [0, -16], [-27, -13]], armor);
      ice(0, -18, 10, 16, 0);
    }

    for (const side of [-1, 1]) {
      const x = side * 15;
      oval(x, 0, awakened ? 5.8 : 4.7, awakened ? 7.3 : 6.4, ink);
      oval(x - 1, -2, 1.6, 1.9, awakened ? light : '#fff');
      oval(side * 25, 11, 4.3, 2.2, '#f8b3d0');
    }
    ctx.beginPath();
    ctx.moveTo(-9, 14);
    ctx.quadraticCurveTo(0, awakened ? 26 : 21, 9, 14);
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();

    if (key === 'frostity') {
      polygon([[-26, 26], [-9, 31], [15, 30], [33, 22], [26, 37], [12, 42], [-17, 41], [-33, 34]], armor);
      polygon([[13, 37], [25, 32], [34, 48], [23, 45], [16, 52]], color);
      sparkle(23, 37, 4.5);
    } else {
      sparkle(0, 46, 5);
    }
  }

  function register() {
    for (const [key, unit] of Object.entries(units)) {
      if (TY[key] === unit) continue;
      TY[key] = unit;
      RA[key] = unit.rar;
      EXU.push(key);
      MKNS[key] = 'награда зимней экспедиции';
      for (const phase of [1, 2]) {
        const canvas = thCanvas(144, 144);
        paint(canvas.getContext('2d'), key, phase);
        const id = key + phase;
        IMG[id] = canvas.toDataURL();
        const image = new Image();
        image.src = IMG[id];
        IM[id] = image;
      }
    }
  }

  function clock(battle) {
    return battle.winterTime || 0;
  }

  function step(battle, dt) {
    if (battle.winterTime == null) return;
    battle.winterTime += dt;
    if (battle.winterField?.until <= battle.winterTime) battle.winterField = null;
  }

  function chill(enemy, intensity, duration) {
    if (enemy.dead || enemy.ty === 'bat') return;
    const now = G.winterTime ??= 0;
    const previous = enemy.winterChill;
    if (previous?.until > now && previous.intensity > intensity) return;
    enemy.winterChill = {intensity, until: now + duration};
  }

  function pulse(point, color, radius) {
    (G.waves ||= []).push({x:point[0], y:point[1], t:0, c:color, radius});
  }

  function wave(unit, target, damage, point, phase) {
    if (unit.n % frost.shots[phase]) return;
    const intensity = enemy => (enemy.boss ? frost.bossSlow : frost.slow)[phase];
    chill(target, intensity(target), frost.time[phase]);

    const nearby = [];
    const distanceSquared = frost.radius[phase] ** 2;
    for (const enemy of G.en) {
      if (enemy === target || enemy.dead || enemy.po || inv(enemy)) continue;
      const [x, y] = pos(enemy.d);
      const distance = (x - point[0]) ** 2 + (y - point[1]) ** 2;
      if (distance <= distanceSquared) nearby.push({enemy, distance});
    }
    nearby.sort((a, b) => a.distance - b.distance || b.enemy.d - a.enemy.d);
    for (const {enemy} of nearby.slice(0, frost.sideTargets)) {
      hit(enemy, damage * frost.splash);
      chill(enemy, intensity(enemy), frost.time[phase]);
    }
    pulse(point, '#9aeaff', frost.radius[phase]);
  }

  function field(enemy, battle) {
    const zone = battle.winterField;
    if (!zone || enemy.ty === 'bat' || zone.until <= clock(battle)) return null;
    const [x, y] = pos(enemy.d);
    return (zone.x - x) ** 2 + (zone.y - y) ** 2 <= zone.radius ** 2 ? zone : null;
  }

  function chilled(enemy, battle) {
    return enemy.winterChill?.until > clock(battle);
  }

  function slow(enemy, battle, speed = 1) {
    if (enemy.ty === 'bat') return speed;
    if (chilled(enemy, battle)) speed = Math.min(speed, 1 - enemy.winterChill.intensity);
    const zone = field(enemy, battle);
    if (!zone) return speed;
    const phase = zone.phase;
    const cap = (enemy.boss ? glacier.bossCap : glacier.cap)[phase];
    const intensified = Math.max(glacier.slow[phase], speed < 1 ? 1 - speed + glacier.extra[phase] : 0);
    return Math.min(speed, 1 - Math.min(cap, intensified));
  }

  function attack(unit, target, damage, point, phaseTwo) {
    const phase = Number(Boolean(phaseTwo));
    if (unit.k === 'ancientfrostlord') {
      const now = clock(G);
      const ready = (target.winterShatterReady ?? 0) <= now && (chilled(target, G) || field(target, G));
      hit(target, ready ? damage * (1 + (target.boss ? shatter.bossPower : shatter.power)) : damage);
      if (ready) {
        target.winterShatterReady = now + shatter.cooldown;
        if (phaseTwo && !target.boss && !target.dead) target.stun = Math.max(target.stun || 0, shatter.stagger);
        pulse(point, '#e6daff', 30);
      }
      return;
    }
    hit(target, damage);
    if (unit.k === 'frostity') wave(unit, target, damage, point, phase);
    if (unit.k === 'glacierity' && unit.n % glacier.shots[phase] === 0) {
      const now = G.winterTime ??= 0;
      G.winterField = {x:point[0], y:point[1], radius:glacier.radius[phase], phase, until:now + glacier.time[phase]};
    }
  }

  function draw(ctx, battle) {
    const zone = battle.winterField;
    if (!zone) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
    ctx.fillStyle = zone.phase ? '#5dd8ff34' : '#a1ffdf26';
    ctx.strokeStyle = zone.phase ? '#baf3ffc0' : '#b2ffdda6';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  window.WinterUnits = {units, register, attack, step, slow, draw};
})();

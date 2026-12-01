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

  function shape(ctx, outline, color, edge, weight = 3) {
    const path = new Path2D(outline);
    if (color) {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    if (edge) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = weight;
      ctx.strokeStyle = edge;
      ctx.stroke(path);
    }
  }

  function oval(ctx, x, y, radiusX, radiusY, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function disk(ctx, top, bottom, ink) {
    const fill = ctx.createLinearGradient(36, 20, 99, 132);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.beginPath();
    ctx.arc(72, 73, 61, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }

  function face(ctx, awakened, ink, {expression = 'smile', eyeColor = ink, teeth = '#faffff'} = {}) {
    if (expression === 'calm' && !awakened) {
      shape(ctx, 'M44 69 Q49 55 56 68 M88 68 Q95 55 100 69', null, ink, 4.2);
    } else {
      const eyeY = expression === 'stern' ? 63 : 65;
      for (const x of [51, 93]) {
        oval(ctx, x, eyeY, awakened ? 6.2 : 5, awakened ? 14 : 9.5, eyeColor);
      }
      if (expression === 'stern') {
        shape(ctx, 'M44 51 L58 57 M100 51 L86 57', null, ink, 4);
      }
    }
    if (!awakened) {
      shape(ctx, 'M32 89 Q71 120 111 88 M29 91 L34 86 M108 85 L113 89', null, ink, 4.3);
      return;
    }
    const mouth = expression === 'stern' ? 'M27 86 Q71 103 116 84 Q102 122 73 123 Q40 125 27 86Z' :
      'M29 85 Q70 105 115 85 Q101 117 74 119 Q43 120 29 85Z';
    shape(ctx, mouth, ink, ink, 4);
    shape(ctx, 'M34 90 Q71 107 110 90 Q105 99 100 102 L95 99 L90 106 L84 103 L77 109 L72 104 L66 109 L60 104 L54 106 L48 99 L43 102 Q37 98 34 90Z', teeth);
    shape(ctx, 'M47 106 Q70 118 98 105 Q89 114 74 115 Q59 115 47 106Z', teeth);
  }

  function paintFrostity(ctx, awakened) {
    const ink = '#0b203b';
    const ice = awakened ? '#aef8ff' : '#e1fbff';
    disk(ctx, awakened ? '#42d4ff' : '#aff1ff', awakened ? '#386ac9' : '#57b7f2', ink);
    shape(ctx, 'M22 51 Q36 19 75 17 L64 25 L87 20 L80 30 Q55 26 38 47Z', ice);
    shape(ctx, 'M21 58 Q15 74 24 93 M111 40 Q121 49 126 62', null, awakened ? '#86ebff' : '#e0fbff', 3);
    if (awakened) {
      shape(ctx, 'M37 33 L53 15 L54 23 L71 7 L71 19 L88 11 L82 26 L102 25 Q76 39 61 34 L49 39Z', '#a8f3ff', ink, 2.4);
      shape(ctx, 'M17 79 Q13 58 31 44 Q24 70 29 87 Q34 103 48 109 L37 111 Q17 99 17 79Z', '#9ff3ff');
      shape(ctx, 'M111 51 L119 56 L116 69 L108 64Z', '#e3ffff');
    }
    shape(ctx, 'M44 117 Q73 131 103 113 L118 105 L114 117 L124 117 L110 125 L103 123 Q77 139 49 130Z', '#ed813d', ink, 2.5);
    shape(ctx, 'M53 122 Q74 132 94 122 L99 120', null, '#ffc66a', 2.6);
    face(ctx, awakened, ink);
  }

  function paintGlacierity(ctx, awakened) {
    const ink = '#103237';
    const edge = awakened ? '#9dffe5' : '#d4fff0';
    disk(ctx, awakened ? '#28ceaa' : '#9bedcc', awakened ? '#1d768f' : '#39b8ad', ink);
    shape(ctx, 'M20 58 L31 37 L46 24 L42 47 L26 58Z M25 94 L37 111 L54 124 L31 116 L22 102Z', '#238c9b');
    shape(ctx, 'M124 57 L111 36 L99 25 L103 45 L118 57Z M118 94 L107 111 L91 123 L113 115 L122 102Z', '#238c9b');
    shape(ctx, 'M28 52 Q41 24 64 22 M79 22 Q108 24 118 51 M29 104 Q38 118 52 122 M91 122 Q106 118 115 105', null, edge, 3.1);
    const rim = awakened ? '#ffd482' : '#f7be69';
    shape(ctx, 'M17 56 L26 53 L31 62 L27 82 L17 86 L12 79 L12 65Z M127 56 L118 53 L113 62 L117 82 L127 86 L132 79 L132 65Z', rim, ink, 2.5);
    shape(ctx, 'M62 23 L72 13 L82 23 L72 36Z', rim, ink, 2.5);
    shape(ctx, 'M67 23 L72 18 L77 23 L72 29Z', '#eaffee');
    if (awakened) {
      shape(ctx, 'M20 92 C14 109 40 127 72 129 C104 127 130 109 124 92', null, '#c6fff0', 3.3);
      shape(ctx, 'M24 91 L32 97 L28 108 L19 101Z M120 91 L112 97 L116 108 L125 101Z', '#9cffe0', '#1b6776', 2);
    }
    face(ctx, awakened, ink, {expression: 'calm'});
  }

  function paintFrostLord(ctx, awakened) {
    const ink = '#21142d';
    disk(ctx, awakened ? '#7758cb' : '#d3b7ff', awakened ? '#32205e' : '#8068d1', ink);
    shape(ctx, 'M19 48 L38 29 L34 47 L25 51 L27 64 L17 72Z M123 47 L107 30 L110 47 L119 52 L117 65 L127 72Z', awakened ? '#48317e' : '#9878df');
    shape(ctx, 'M16 87 L27 95 L25 105 L37 110 L42 123 M128 87 L117 96 L119 104 L108 111 L102 123', null, awakened ? '#9669e6' : '#b99aef', 2.8);
    const gold = awakened ? '#ffdb87' : '#f2b66e';
    shape(ctx, 'M44 39 L33 17 L53 25 L61 11 L72 24 L83 11 L91 25 L111 17 L101 39 Q72 49 44 39Z', gold, ink, 3.4);
    shape(ctx, 'M46 35 Q70 42 98 35', null, '#8e5071', 3);
    if (awakened) {
      shape(ctx, 'M72 8 L82 23 L71 34 L62 23Z', '#f0aaff', '#633c86', 2.6);
      shape(ctx, 'M74 37 L67 49 L75 54 L69 66 L76 74 L71 85 M75 114 L69 124 L74 133', null, '#f2a6ff', 3);
      shape(ctx, 'M68 22 L72 14 L76 22 L71 27Z', '#fff0ff');
    } else {
      shape(ctx, 'M72 24 L78 32 L72 38 L66 32Z', '#a46ad4', '#633c86', 2);
    }
    face(ctx, awakened, ink, {expression: 'stern', eyeColor: awakened ? '#ffdaec' : ink, teeth: '#f2defe'});
  }

  const painters = {frostity: paintFrostity, glacierity: paintGlacierity, ancientfrostlord: paintFrostLord};

  function paint(ctx, key, phase) {
    painters[key](ctx, phase === 2);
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

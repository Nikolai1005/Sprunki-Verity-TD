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

  function gradient(ctx, top, bottom, light, middle, shade) {
    const surface = ctx.createLinearGradient(0, top, 0, bottom);
    surface.addColorStop(0, light);
    surface.addColorStop(.55, middle);
    surface.addColorStop(1, shade);
    return surface;
  }

  function glint(ctx, x, y, radius, color) {
    const arm = radius - 1.6;
    shape(ctx, `M${x} ${y - radius} l1.6 ${arm} ${arm} 1.6 -${arm} 1.6 -1.6 ${arm}
      -1.6 -${arm} -${arm} -1.6 ${arm} -1.6 Z`, color);
  }

  function face(ctx, x, y, ink, light) {
    for (const offset of [-12, 12]) {
      oval(ctx, x + offset, y, 4.7, 6, ink);
      oval(ctx, x + offset - 1, y - 2, 1.6, 1.8, light);
    }
    shape(ctx, `M${x - 6} ${y + 10} q6 6 12 0`, null, ink, 2.4);
  }

  function paintFrostity(ctx, awakened) {
    const ink = '#102347';
    const ice = awakened ? '#aefbff' : '#dbf6ff';
    const hood = gradient(ctx, 22, 107, '#c6f7ff', '#589bdb', '#3b57a6');
    const skin = gradient(ctx, 47, 98, '#fff9e9', '#b9e8fd', '#69a5e0');
    if (awakened) {
      shape(ctx, 'M19 93 Q1 77 19 51 Q17 82 41 90 Q87 110 133 65 Q131 99 104 114 Q51 135 19 93Z', '#387cc999', '#64d8f6', 2);
      shape(ctx, 'M13 78 Q9 59 29 43 Q22 77 49 91 Q88 111 132 66 Q118 104 80 111 Q33 118 13 78Z', '#8ee9ff', '#ddffff', 2);
      shape(ctx, 'M31 97 Q63 124 102 101 M111 93 L119 87', null, '#dcffff', 2);
      glint(ctx, 114, 39, 8, '#d6fdff');
    }
    shape(ctx, 'M44 98 Q62 86 85 91 Q102 97 103 110 L90 122 H54 Q38 117 44 98Z', '#35578f', ink);
    shape(ctx, 'M29 79 Q20 56 34 39 Q44 22 63 22 Q83 16 101 34 Q114 46 110 72 Q105 97 88 100 H53 Q34 97 29 79Z', hood, ink, 3.5);
    shape(ctx, 'M36 64 Q39 40 65 34 Q90 31 102 52', null, '#e1fbff', 2.5);
    if (awakened) {
      shape(ctx, 'M46 35 Q43 20 57 10 Q54 19 63 23 Q67 10 80 6 Q76 17 70 29 Q89 17 97 21 Q87 37 71 42Z', '#79ddfb', ink, 2.5);
      shape(ctx, 'M56 31 Q66 27 79 9 M68 36 Q82 31 93 23', null, '#eaffff', 2.5);
    } else {
      shape(ctx, 'M48 38 Q46 27 53 19 Q60 28 73 25 Q68 39 48 38Z', '#9ce7fc', ink, 2.3);
      shape(ctx, 'M52 32 Q61 34 68 29', null, '#e5faff', 2);
    }
    shape(ctx, 'M41 69 Q49 54 62 50 Q76 64 101 61 Q103 84 87 94 Q68 105 50 91 Q42 83 41 69Z', skin, ink, 2.7);
    face(ctx, 72, 76, ink, '#fffdf5');
    shape(ctx, 'M48 91 Q68 99 89 91 L98 100 Q74 113 47 102Z', '#f1a352', ink, 3);
    shape(ctx, awakened ? 'M92 96 Q110 97 127 73 L123 93 L134 91 Q119 110 100 110 L91 105Z' :
      'M91 96 Q110 99 126 86 L122 101 L130 104 Q114 112 100 111 L92 106Z', '#eb744a', ink, 2.6);
    shape(ctx, 'M51 94 Q66 103 85 96 M100 102 L110 100', null, '#ffe193', 2.2);
    oval(ctx, 54, 105, 3, 3, ice);
  }

  function paintGlacierity(ctx, awakened) {
    const ink = '#102e39';
    const frame = gradient(ctx, 28, 118, '#ffeeaf', '#d2a35e', '#935956');
    const shell = gradient(ctx, 31, 120, '#80e7c4', '#308f91', '#175b75');
    const glass = gradient(ctx, 48, 96, '#ecffdd', '#9ee5ca', '#52afbd');
    if (awakened) {
      oval(ctx, 72, 109, 66, 23, '#39dcb959');
      shape(ctx, 'M7 109 C14 79 131 79 137 109 C131 139 13 139 7 109Z', null, '#75e9d8', 2.4);
      shape(ctx, 'M14 109 C28 91 116 91 130 109 C116 129 28 129 14 109Z', null, '#d5fff2', 2);
      shape(ctx, 'M17 56 L23 66 L19 80 L11 79 L10 66Z M127 56 L133 66 L132 79 L124 80 L120 67Z', '#6ee5bb', ink, 2.4);
      glint(ctx, 20, 45, 5, '#d9ffea');
      glint(ctx, 124, 45, 5, '#d9ffea');
    }
    shape(ctx, 'M44 96 Q37 93 25 95 L16 109 L25 120 H48 L53 112 H93 L102 120 H121 L129 106 L121 95 Q106 91 97 96Z', shell, ink, 3.5);
    shape(ctx, 'M25 105 H42 L38 115 H25 L21 111Z M103 105 H121 L124 110 L120 115 H109Z', frame, ink, 2);
    shape(ctx, 'M35 81 C31 55 42 32 57 28 H87 C103 31 113 53 109 81 L104 105 Q100 114 91 115 H53 Q43 114 39 105Z', shell, ink, 3.5);
    shape(ctx, 'M49 39 Q61 29 84 33 Q92 34 97 40 M44 101 Q51 108 56 108 H88 Q97 108 101 102', null, '#b8ffdc', 2.2);
    shape(ctx, 'M37 69 Q30 61 24 65 L21 77 L28 87 L39 85Z M106 69 Q113 61 120 65 L123 77 L116 87 L104 85Z', frame, ink, 2.8);
    shape(ctx, 'M50 72 C50 49 61 42 72 42 C86 42 94 51 94 72 C94 93 85 100 72 100 C58 100 50 91 50 72Z', frame, ink, 3.7);
    oval(ctx, 72, 70, 18, 22, glass);
    shape(ctx, 'M60 62 Q64 54 72 53 Q81 53 86 59', null, '#f2ffea', 2.3);
    oval(ctx, 64, 71, 3.4, 4.9, ink);
    oval(ctx, 80, 71, 3.4, 4.9, ink);
    shape(ctx, 'M68 81 Q72 85 76 81', null, ink, 2.3);
    shape(ctx, 'M65 30 L61 21 L66 15 H78 L83 21 L79 30Z', frame, ink, 2.8);
    oval(ctx, 72, 21, 4.6, 4.6, awakened ? '#eaff9b' : '#80e3c2');
    shape(ctx, 'M63 104 H67 M71 104 H73 M77 104 H81 M68 111 H76', null, awakened ? '#d9ffae' : '#a9e3be', 2.4);
    if (awakened) {
      shape(ctx, 'M18 113 Q33 127 56 129 M88 129 Q112 127 126 113', null, '#e1fff4', 2.5);
      glint(ctx, 113, 120, 4, '#eaffd0');
    }
  }

  function paintFrostLord(ctx, awakened) {
    const ink = '#201938';
    const stone = gradient(ctx, 42, 130, '#656292', '#44345c', '#262449');
    const skin = gradient(ctx, 53, 96, '#fff2ff', '#c4b8ff', '#9087da');
    const gold = gradient(ctx, 18, 117, '#ffe5a0', '#dd9c65', '#8d6487');
    if (awakened) {
      shape(ctx, 'M69 4 L83 27 L78 36 L88 57 L81 66 L90 83 L78 108 L69 137 L60 113 L65 93 L53 73 L61 60 L54 48 L66 29Z', '#9866e68c');
      shape(ctx, 'M72 4 L78 18 L70 32 L82 51 L75 62 L81 78 L69 101 L75 114 L68 136 L63 116 L67 99 L62 81 L68 67 L61 50 L71 32 L66 21Z', '#d9a8ff');
      glint(ctx, 19, 40, 6, '#ffd5ab');
      glint(ctx, 125, 61, 8, '#ffd5ab');
    }
    shape(ctx, 'M67 54 L51 46 L33 58 L24 86 L12 113 L33 109 L37 125 L57 120 L68 132 L85 124 L101 129 L109 110 L132 115 L119 93 L112 63 L91 47Z', stone, ink, 3.5);
    shape(ctx, 'M24 111 L39 93 L48 94 L38 112 L40 122 M105 120 L107 111 L97 94 L105 92 L119 109', null, awakened ? '#ba8bff' : '#786696', 3);
    shape(ctx, 'M33 87 L42 79 L53 84 L48 96 L35 97Z M92 84 L103 78 L113 89 L108 98 L96 95Z', gold, ink, 2.7);
    shape(ctx, 'M40 81 Q36 59 47 45 Q59 33 72 35 Q90 32 99 47 Q109 61 104 81 Q100 96 87 101 L72 107 L57 101 Q43 97 40 81Z', stone, ink, 3.4);
    shape(ctx, 'M47 74 Q48 58 61 53 Q70 50 77 56 Q85 53 95 60 Q101 68 96 85 Q90 96 78 98 Q60 100 51 88Z', skin, ink, 2.7);
    face(ctx, 72, 76, ink, '#fffaee');
    shape(ctx, 'M47 61 L36 43 L38 22 L57 34 L64 29 L58 46 L61 54Z M84 53 L88 43 L83 29 L91 34 L107 22 L109 44 L98 61Z', gold, ink, 3);
    shape(ctx, 'M43 32 L46 43 L52 48 M101 32 L98 43 L92 48', null, '#fff1be', 2.2);
    if (awakened) {
      shape(ctx, 'M72 11 L83 29 L73 38 L63 30Z', '#f3bbff', '#683174', 2.3);
      shape(ctx, 'M49 102 L60 90 L69 100 L61 113 L67 123 L48 119Z M94 102 L84 90 L75 100 L82 113 L77 123 L95 119Z', gold, ink, 2.8);
      shape(ctx, 'M74 98 L69 110 L75 118 L71 129', null, '#fbdaff', 3);
    } else {
      shape(ctx, 'M72 32 L81 43 L73 53 L63 43Z', '#a890ef', '#62417f', 2.4);
      shape(ctx, 'M72 94 L86 105 L72 124 L58 105Z', gold, ink, 2.8);
      shape(ctx, 'M73 99 L68 107 L74 111 L70 118', null, '#6d476d', 2.4);
    }
  }

  const painters = {frostity: paintFrostity, glacierity: paintGlacierity, ancientfrostlord: paintFrostLord};

  function paint(ctx, key, phase) {
    oval(ctx, 72, 128, 52, 6, '#0f1d3955');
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

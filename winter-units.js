(() => {
  'use strict';

  const frost = {
    shots: [3, 2],
    radius: [48, 58],
    slow: [.20, .28],
    bossSlow: [.08, .12],
    time: [1.25, 1.55],
    rewind: [12, 18],
    rewindDelay: 1.35,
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
  const mammoth = {
    deploy: 9, recover: 20, guard: 7, walkSpeed: 115, roadRange: 110,
    strikeRange: 30, health: [240, 300], blockRange: 23, blockLimit: 3
  };
  const mammothKey = 'ancientmamontity';
  const effectDuration = {needle:.32, sweep:.74, glint:.32, rise:.60, crystal:.42, shatter:.72,
    brace:.55, sword:.56, collapse:.86, return:.62};
  const effectLimit = 32;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ownedCosmetics = {
    nc:['winter_glow','Северное сияние',null,'#9ee9ff'],
    fr:['winter_star','Звёздная рамка',null,'#f2bf60'],
    tw:['ice_lantern','Ледяное свечение башен',null,'#97e6ff']
  };

  const pct = value => Math.round(value * 100) + '%';
  const seconds = value => value.toLocaleString('ru-RU') + ' с';
  const units = Object.freeze({
    frostity: {
      n: 'Frostity', rar: 'Epic', limited: true, cost: 245, dmg: 13, rate: .95, rng: 103, col: '#91ddff',
      d: `Каждый ${frost.shots[0]}-й выстрел выпускает ледяную волну. Она замедляет цель и до ${frost.sideTargets} соседей на ${pct(frost.slow[0])} на ${seconds(frost.time[0])}. Соседи получают ${pct(frost.splash)} урона выстрела. Волна отбрасывает обычных Шумов на ${frost.rewind[0]} ед. Во второй фазе она идёт каждый ${frost.shots[1]}-й выстрел, шире, отбрасывает на ${frost.rewind[1]} ед. и замедляет на ${pct(frost.slow[1])}. Одного врага можно оттолкнуть раз в ${seconds(frost.rewindDelay)}. Боссы замедляются слабее и не отбрасываются.`
    },
    glacierity: {
      n: 'Glacierity', rar: 'Legendary', limited: true, unique: true, cost: 365, dmg: 16, rate: 1.10, rng: 108, col: '#9dffe8',
      d: `Каждый ${glacier.shots[0]}-й выстрел создаёт поле на ${seconds(glacier.time[0])}. В поле враги замедляются как минимум на ${pct(glacier.slow[0])}, а уже замедленные теряют ещё ${pct(glacier.extra[0])} от обычной скорости, до предела. Во второй фазе поле шире, держится ${seconds(glacier.time[1])} и появляется каждый ${glacier.shots[1]}-й выстрел. На боссов действует слабее. Один на команду.`
    },
    ancientfrostlord: {
      n: 'Ancient Frost Lord', rar: 'Mythic', limited: true, unique: true, cost: 510, dmg: 23, rate: 1.15, rng: 121, col: '#b7c6ff',
      d: `Раскалывает цель под действием Frostity или Glacierity. Такой выстрел наносит на ${pct(shatter.power)} больше урона обычному врагу и на ${pct(shatter.bossPower)} больше боссу, не чаще раза в ${seconds(shatter.cooldown)} на цель. Во второй фазе раскол ненадолго оглушает обычного врага. Один на команду.`
    },
    [mammothKey]: {
      n: 'Ancient Mamontity', rar: 'Relic', limited: true, unique: true, cost: 665, dmg: 31, rate: 1.25, rng: mammoth.strikeRange, col: '#c4f7ff',
      d: `Поставь рядом с дорогой (до ${mammoth.roadRange} ед.). Когда приближаются Шумы, мамонт выходит на дорогу на ${seconds(mammoth.guard)}, держит до ${mammoth.blockLimit} врагов и бьёт ледяным мечом. Боссы и летающие враги проходят. Прочность: ${mammoth.health[0]}, во второй фазе — ${mammoth.health[1]}. Если мамонт падёт, на восстановление уйдёт ${seconds(mammoth.recover)}. После обычного отхода он готов выйти через ${seconds(mammoth.deploy)}. Один на команду.`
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

  function paintMammoth(ctx, awakened) {
    const ink = '#122746';
    const fur = ctx.createLinearGradient(46, 45, 98, 134);
    fur.addColorStop(0, awakened ? '#f5ffff' : '#f1faff');
    fur.addColorStop(.52, awakened ? '#90e8fa' : '#b6dfef');
    fur.addColorStop(1, awakened ? '#348acf' : '#699fc6');
    const ice = awakened ? '#b5fcff' : '#d6f6ff';
    if (awakened) {
      oval(ctx, 71, 83, 67, 51, '#63bbef56');
      shape(ctx, 'M12 101 L18 84 L24 97 L28 76 L37 101 M111 103 L124 80 L127 101 L132 88 L137 102', '#7edcf2', '#b8f3ff', 2.4);
    }
    shape(ctx, 'M19 93 Q15 72 29 60 Q49 42 79 53 Q109 47 126 78 L126 106 Q123 122 109 126 L96 126 L91 120 Q74 129 55 125 L49 132 L32 132 L27 125 L21 125 L17 118Z', fur, ink, 4.4);
    shape(ctx, 'M20 88 L13 103 L15 116 L25 111 L31 119 L38 106 L43 113 L50 99 M104 87 L111 111 L117 103 L124 111 L131 99 L125 83', '#67aed2', ink, 3);
    shape(ctx, 'M29 81 Q39 62 61 60 L69 64 L76 59 L87 63 L96 58 L104 64 L115 82', null, ice, 4);
    shape(ctx, 'M36 67 L38 84 L44 71 L47 86 L54 68 M105 62 L108 82 L113 72 L118 80 L119 65', ice, '#529ec8', 2);
    shape(ctx, 'M37 99 Q37 75 55 68 Q71 62 88 71 Q105 75 106 98 Q102 122 73 125 Q43 124 37 99Z', fur, ink, 3.8);
    for (const x of [55, 91]) oval(ctx, x, 91, awakened ? 5.2 : 4.6, awakened ? 8.5 : 6, awakened ? '#2658a3' : ink);
    shape(ctx, 'M45 103 C34 113 20 112 18 98 C16 121 32 128 47 114 L53 106Z M101 102 C115 112 127 111 130 96 C134 118 115 126 100 113 L94 107Z', '#fff4d8', ink, 3.3);
    shape(ctx, 'M64 98 Q73 94 82 101 L81 114 Q80 129 63 130 Q54 128 52 122 Q51 115 56 113 Q62 111 64 116 L68 115Z', '#77b8dc', ink, 3.4);
    shape(ctx, 'M70 101 L74 103 L72 113 M63 123 L58 120', null, '#dff6ff', 2.8);

    shape(ctx, 'M42 54 Q38 42 48 33 Q65 25 86 43 L99 49 L96 66 L87 62 L81 75 L68 66 L57 72 L51 64 L41 69Z', '#624444', ink, 3.4);
    shape(ctx, 'M45 52 L48 61 L56 57 L62 64 L67 57 L76 63 L80 54 L89 59 L91 52', null, '#c69775', 4);
    ctx.save();
    ctx.translate(64, 34);
    ctx.scale(.42, .42);
    ctx.translate(-72, -73);
    disk(ctx, '#fff0d6', awakened ? '#d79757' : '#e5b478', ink);
    face(ctx, awakened, ink, {expression:'stern'});
    ctx.restore();
    shape(ctx, 'M42 25 Q44 12 55 11 L58 6 L65 11 L71 7 L74 12 Q85 14 88 25 L79 22 L75 26 L65 22 L59 26 L51 23Z', '#926448', ink, 2.6);
    shape(ctx, 'M46 51 Q49 53 53 51 Q59 58 66 55 Q72 58 77 51 L82 49 L83 55 L76 66 L71 62 L64 72 L58 65 L52 66 L47 58Z', '#e4f2ee', ink, 2.2);
    shape(ctx, awakened ? 'M93 49 L113 16 L131 5 L132 26 L102 55Z' : 'M92 48 L110 19 L125 11 L124 26 L100 54Z', ice, '#215d88', 3.7);
    shape(ctx, 'M99 48 L119 21 M91 46 L103 55 M94 52 L87 62', null, awakened ? '#f3fcff' : '#3a82b0', 3);
  }

  const painters = {frostity: paintFrostity, glacierity: paintGlacierity, ancientfrostlord: paintFrostLord, [mammothKey]:paintMammoth};

  function paint(ctx, key, phase) {
    painters[key](ctx, phase === 2);
  }

  function register({hideUnowned=false} = {}) {
    for (const [type,cosmetic] of Object.entries(ownedCosmetics)) {
      if (!COS[type].some(item=>item[0]===cosmetic[0])) COS[type].push(cosmetic);
    }
    for (const [key, unit] of Object.entries(units)) {
      if (TY[key] === unit) continue;
      // Keep direct lookups available for saved teams and co-op guests.
      Object.defineProperty(TY,key,{value:unit,writable:true,configurable:true,enumerable:!hideUnowned||Boolean(M.own[key])});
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

  function effect(battle, type, [x, y], phase, angle = 0, distance = 0) {
    battle.winterTime ??= 0;
    const list = battle.winterEffects ||= [];
    const id = (battle.winterEffectId || 0) + 1;
    battle.winterEffectId = id;
    list.push({id, type, x, y, phase, angle, distance, at:clock(battle)});
    if (list.length > effectLimit) list.shift();
  }

  function mammothRoad(unit) {
    let nearest = null, range = mammoth.roadRange;
    for (let distance = 48; distance <= tot - 50; distance += 8) {
      const [x,y] = pos(distance);
      const gap = Math.hypot(unit.x - x, unit.y - y);
      if (gap < range) {
        range = gap;
        nearest = distance;
      }
    }
    return nearest;
  }

  function canBlock(enemy) {
    return !enemy.dead && !enemy.po && !enemy.boss && enemy.ty !== 'bat' && !inv(enemy);
  }

  function beginMammothReturn(battle, unit, state, broken) {
    state.mode = 'return';
    state.broken = broken;
    battle.winterMammothWall = null;
    battle.winterMammothWait = broken ? mammoth.recover : mammoth.deploy;
    if (broken) effect(battle, 'collapse', [unit.x, unit.y], state.phase);
  }

  function moveMammoth(unit, x, y, dt) {
    const gap = Math.hypot(x - unit.x, y - unit.y);
    if (gap <= mammoth.walkSpeed * dt) {
      unit.x = x;
      unit.y = y;
      return true;
    }
    const fraction = mammoth.walkSpeed * dt / gap;
    unit.x += (x - unit.x) * fraction;
    unit.y += (y - unit.y) * fraction;
    return false;
  }

  function stepMammoth(battle, dt) {
    if (battle.futurity?.frozen > 0 || battle.past?.frozen > 0) return;
    battle.winterMammothWall = null;
    if (battle.winterMammothWait > 0) {
      const remainder = battle.winterMammothWait - dt;
      battle.winterMammothWait = remainder > 1e-8 ? remainder : 0;
    }
    const unit = battle.units.find(candidate => candidate.k === mammothKey);
    if (!unit) return;
    const homeX = (unit.cx + .5) * C, homeY = (unit.cy + .5) * C;
    let state = unit.winterMammoth;
    if (!state || unit.cx !== state.cx || unit.cy !== state.cy) {
      if (!state) battle.winterMammothWait = Math.max(3, battle.winterMammothWait || 0);
      else if (state.mode !== 'home' && state.mode !== 'return') {
        battle.winterMammothWait = Math.max(battle.winterMammothWait || 0, mammoth.deploy);
      }
      state = unit.winterMammoth = {mode:'home', start:mammothRoad(unit), cx:unit.cx, cy:unit.cy};
    }
    if (state.broken && !battle.winterMammothWait && state.mode === 'home') {
      state.broken = false;
      effect(battle, 'return', [unit.x, unit.y], state.phase);
    }
    const locked = battle.cool > 0 || unit.curse > 0 || unit.pastLock > 0 || unit.iceLock > 0;

    if (state.mode === 'home') {
      if (battle.winterMammothWait > 0 || locked || state.start == null) return;
      if (!battle.en.some(enemy => !enemy.dead && !enemy.po && enemy.d >= state.start - 145 && enemy.d <= state.start - 22)) return;
      state.mode = 'walk';
      state.d = state.start;
      state.goal = Math.max(40, state.start - 30);
      state.broken = false;
    }
    if (state.mode === 'walk') {
      if (locked) return;
      if (!moveMammoth(unit, ...pos(state.d), dt)) return;
      if (state.d > state.goal) {
        state.d = Math.max(state.goal, state.d - mammoth.walkSpeed * dt);
        return;
      }
      state.mode = 'wall';
      state.left = mammoth.guard;
      state.phase = Number(Boolean(battle.p2 || unit.inf > 0));
      state.max = mammoth.health[state.phase];
      state.hp = state.max;
      effect(battle, 'brace', [unit.x, unit.y], state.phase);
    }
    if (state.mode === 'wall') {
      state.left -= dt;
      const contact = battle.en.filter(enemy => !enemy.dead && !enemy.po &&
        enemy.d >= state.d - mammoth.blockRange && enemy.d < state.d + 4);
      contact.sort((left,right) => right.d - left.d);
      const blocked = contact.filter(canBlock).slice(0, mammoth.blockLimit);
      const pressure = blocked.reduce((damage, enemy) => damage + (enemy.ty === 'tank' ? 45 : 28) + Math.min(20, (enemy.max || 0) * .035), 0);
      state.hp -= (pressure + contact.filter(enemy => enemy.boss).length * 75) * dt;
      if (state.hp <= 0 || state.left <= 0) {
        beginMammothReturn(battle, unit, state, state.hp <= 0);
        return;
      }
      battle.winterMammothWall = {blocked, unit};
      return;
    }
    if (state.mode === 'return' && moveMammoth(unit, homeX, homeY, dt)) state.mode = 'home';
  }

  function step(battle, dt) {
    if (battle.over || battle.guest) return;
    if (battle.winterTime != null) {
      battle.winterTime += dt;
      if (battle.winterField?.until <= battle.winterTime) battle.winterField = null;
      const effects = battle.winterEffects;
      while (effects?.length && battle.winterTime - effects[0].at > 2.2) effects.shift();
    }
    stepMammoth(battle,dt);
  }

  function chill(enemy, intensity, duration) {
    if (enemy.dead || enemy.ty === 'bat') return;
    const now = G.winterTime ??= 0;
    const previous = enemy.winterChill;
    if (previous?.until > now && previous.intensity > intensity) return;
    enemy.winterChill = {intensity, until: now + duration};
  }

  function rewind(enemy, phase) {
    const now = clock(G);
    if (!canBlock(enemy) || enemy.d <= 0 || (enemy.winterRewindReady ?? 0) > now) return;
    enemy.d = Math.max(0, enemy.d - frost.rewind[phase]);
    enemy.winterRewindReady = now + frost.rewindDelay;
    enemy.winterRewindRevision = (enemy.winterRewindRevision || 0) + 1;
  }

  function wave(unit, target, damage, point, phase) {
    if (unit.n % frost.shots[phase]) return;
    const intensity = enemy => (enemy.boss ? frost.bossSlow : frost.slow)[phase];
    const nearby = [];
    const distanceSquared = frost.radius[phase] ** 2;
    for (const enemy of G.en) {
      if (enemy === target || enemy.dead || enemy.po || inv(enemy)) continue;
      const [x, y] = pos(enemy.d);
      const distance = (x - point[0]) ** 2 + (y - point[1]) ** 2;
      if (distance <= distanceSquared) nearby.push({enemy, distance});
    }
    nearby.sort((a, b) => a.distance - b.distance || b.enemy.d - a.enemy.d);
    chill(target, intensity(target), frost.time[phase]);
    rewind(target, phase);
    for (const {enemy} of nearby.slice(0, frost.sideTargets)) {
      hit(enemy, damage * frost.splash);
      chill(enemy, intensity(enemy), frost.time[phase]);
      rewind(enemy, phase);
    }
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
    const wall = battle.winterMammothWall;
    if (wall && battle.units.includes(wall.unit) && wall.blocked.includes(enemy) && canBlock(enemy)) return 0;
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
    const dx = point[0] - (unit.x ?? point[0]), dy = point[1] - (unit.y ?? point[1]);
    const angle = Math.atan2(dy, dx), distance = Math.hypot(dx, dy);
    if (unit.k === mammothKey) {
      if (!canAttack(unit)) return;
      hit(target, damage);
      effect(G, 'sword', [unit.x, unit.y], phase, angle);
      return;
    }
    if (unit.k === 'ancientfrostlord') {
      const now = clock(G);
      const ready = (target.winterShatterReady ?? 0) <= now && (chilled(target, G) || field(target, G));
      hit(target, ready ? damage * (1 + (target.boss ? shatter.bossPower : shatter.power)) : damage);
      if (ready) {
        target.winterShatterReady = now + shatter.cooldown;
        if (phaseTwo && !target.boss && !target.dead) target.stun = Math.max(target.stun || 0, shatter.stagger);
      }
      effect(G, ready ? 'shatter' : 'crystal', point, phase, angle, distance);
      return;
    }
    hit(target, damage);
    if (unit.k === 'frostity') {
      const special = unit.n % frost.shots[phase] === 0;
      if (special) wave(unit, target, damage, point, phase);
      effect(G, special ? 'sweep' : 'needle', point, phase, angle, distance);
    } else if (unit.n % glacier.shots[phase] === 0) {
      const now = G.winterTime ??= 0;
      G.winterField = {x:point[0], y:point[1], radius:glacier.radius[phase], phase, at:now, until:now + glacier.time[phase]};
      effect(G, 'rise', point, phase, angle);
    } else effect(G, 'glint', point, phase, angle, distance);
  }

  function canAttack(unit) {
    return unit.k !== mammothKey || (unit.winterMammoth?.mode === 'wall' &&
      !(unit.iceLock > 0) && !(G.futurity?.frozen > 0) && !(G.past?.frozen > 0));
  }

  function visualSnapshot(battle) {
    const unit = battle.units.find(candidate => candidate.k === mammothKey);
    const state = unit?.winterMammoth;
    const field = battle.winterField;
    if (!field && !state && !battle.winterEffects?.length) return null;
    const paused = battle.over || battle.iceExpedition?.waiting || battle.past?.paused;
    return {clock:clock(battle), rate:paused ? 0 : (battle.spd || 1), events:battle.winterEffects || [], field,
      mammoth:state ? {mode:state.mode, hp:state.hp || 0, max:state.max || 0, broken:Boolean(state.broken), wait:battle.winterMammothWait || 0} : null};
  }

  function applyVisualSnapshot(battle, values) {
    if (!values || !Array.isArray(values.events) || !Number.isFinite(values.clock)) {
      battle.winterVisual = null;
      return;
    }
    const previous = battle.winterVisual?.events || [];
    const events = values.events.slice(-effectLimit).filter(event => event && Object.hasOwn(effectDuration,event.type) &&
      [event.at,event.x,event.y,event.angle,event.distance].every(Number.isFinite)).map(event => {
      const observed = previous.find(candidate => candidate.id === event.id);
      const duration = effectDuration[event.type];
      const age = values.clock - event.at;
      // A late first snapshot can still show the impact once, without restarting it on subsequent snapshots.
      return {...event, at:observed?.at ?? (age > duration && age < 1.65 ? values.clock - duration * .36 : event.at)};
    });
    battle.winterVisual = {events, field:values.field, mammoth:values.mammoth, clock:values.clock,
      rate:Math.max(0,Math.min(3,Number(values.rate ?? 1)||0)), receivedAt:Date.now()};
  }

  function renderTime(battle) {
    const visual = battle.guest && battle.winterVisual;
    if (!visual) return clock(battle);
    return visual.clock + Math.max(0,Date.now() - visual.receivedAt) * visual.rate / 1000;
  }

  function drawMammoth(ctx, battle, now) {
    const unit = battle.units.find(candidate => candidate.k === mammothKey);
    const visual = battle.guest && battle.winterVisual;
    const state = visual ? visual.mammoth : unit?.winterMammoth;
    if (!unit || !state) return;
    const wait = visual ? Math.max(0,state.wait - (now - visual.clock)) : battle.winterMammothWait;
    ctx.save();
    if (state.mode === 'wall' && state.max > 0) {
      ctx.fillStyle = '#122746';
      ctx.fillRect(unit.x - 19, unit.y - 30, 38, 5);
      ctx.fillStyle = '#8ef0fa';
      ctx.fillRect(unit.x - 17, unit.y - 29, 34 * Math.max(0,state.hp) / state.max, 3);
    } else if (state.broken && wait > 0) {
      ctx.strokeStyle = '#a4eaffb0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(unit.x,unit.y-3,21,-Math.PI/2,-Math.PI/2 + Math.PI*2*(1-wait/mammoth.recover));
      ctx.stroke();
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#172745';
      ctx.fillStyle = '#d7f7ff';
      const label = '❄ '+Math.ceil(wait)+' с';
      const labelY = Math.max(12,unit.y-31);
      ctx.strokeText(label,unit.x,labelY);
      ctx.fillText(label,unit.x,labelY);
    }
    ctx.restore();
  }

  function hexagon(ctx, x, y, radius, rotation = 0) {
    ctx.beginPath();
    for (let side = 0; side < 6; side++) {
      const angle = side * Math.PI / 3 + rotation;
      const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
      if (side === 0) ctx.moveTo(px,py);
      else ctx.lineTo(px,py);
    }
    ctx.closePath();
  }

  function draw(ctx, battle) {
    const now = renderTime(battle);
    drawMammoth(ctx,battle,now);
    const zone = battle.guest ? battle.winterVisual?.field : battle.winterField;
    if (!zone || zone.until <= now) return;
    const opening = reduceMotion.matches ? 1 : Math.max(.45,Math.min(1,(now - zone.at) / .16));
    ctx.save();
    ctx.globalAlpha = Math.min(1,(zone.until-now)/.28);
    const fieldShade = ctx.createRadialGradient(zone.x,zone.y,0,zone.x,zone.y,zone.radius);
    fieldShade.addColorStop(0,zone.phase ? '#67ceec34' : '#8beac637');
    fieldShade.addColorStop(1,zone.phase ? '#198bb769' : '#287d8273');
    ctx.fillStyle = fieldShade;
    ctx.beginPath();
    ctx.arc(zone.x,zone.y,zone.radius*opening,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = zone.phase ? '#92edfa99' : '#a1ffe073';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    hexagon(ctx,zone.x,zone.y,zone.radius*opening,Math.PI/6);
    ctx.strokeStyle = zone.phase ? '#c1f3ffd9' : '#a2f9dab3';
    ctx.lineWidth = zone.phase ? 2 : 1.4;
    ctx.stroke();
    if (zone.phase) {
      hexagon(ctx,zone.x,zone.y,zone.radius*opening*.78);
      ctx.strokeStyle = '#d7faff76';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function iceShard(ctx, x, y, angle, length, width, tint) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.moveTo(length,0);
    ctx.lineTo(-length*.55,-width);
    ctx.lineTo(-length*.28,0);
    ctx.lineTo(-length*.62,width*.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e9fcff';
    ctx.beginPath();
    ctx.moveTo(length,0);
    ctx.lineTo(-length*.55,-width);
    ctx.lineTo(-length*.28,0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function shot(ctx, event, progress, tint, radius) {
    const travel = (1 - Math.min(1,progress * 2.4)) * Math.min(event.distance,66);
    const px = Math.cos(event.angle)*(8+travel), py = Math.sin(event.angle)*(8+travel);
    iceShard(ctx,-px,-py,event.angle,radius,radius*.32,tint);
    if (progress>.38) iceShard(ctx,0,0,event.angle+Math.PI*.56,radius*.65,radius*.3,tint);
  }

  function sweep(ctx, phase, progress, angle) {
    ctx.rotate(angle + Math.PI/2);
    const radius = frost.radius[phase] * (.33 + .80*progress);
    const gradient = ctx.createLinearGradient(-radius,0,radius,0);
    gradient.addColorStop(0,'#d7f7ff0c');
    gradient.addColorStop(.52,phase ? '#b3f5ff' : '#a3e6ff');
    gradient.addColorStop(1,'#73bcf621');
    ctx.strokeStyle = gradient;
    ctx.lineCap = 'round';
    ctx.lineWidth = phase ? 7 : 5;
    ctx.beginPath();
    ctx.ellipse(0,0,radius,radius*.56,0,.03,Math.PI*1.04);
    ctx.stroke();
    if (phase) {
      ctx.lineWidth = 2.1;
      ctx.strokeStyle = '#dcfcff';
      ctx.beginPath();
      ctx.ellipse(0,-6,radius*.84,radius*.42,0,.21,Math.PI*.88);
      ctx.stroke();
    }
    for (let i=0;i<5;i++) {
      const a = i * .58 + .36;
      iceShard(ctx,Math.cos(a)*radius*.97,Math.sin(a)*radius*.53,a+Math.PI/6,(phase?7:5)*(1-progress*.55),1.9,'#94d4ff');
    }
  }

  function rise(ctx, phase, progress) {
    const radius = glacier.radius[phase] * (.55 + progress*.43);
    for (let i=0;i<6;i++) {
      const angle = i * Math.PI/3 + Math.PI/6;
      const px = radius*Math.cos(angle), py = radius*Math.sin(angle);
      const height = 8 + Math.sin(progress*Math.PI) * (phase ? 18 : 12);
      iceShard(ctx,px,py-height*.38,-Math.PI/2,height,phase ? 4.4 : 3.6,'#6cc7d6');
    }
  }

  function fragments(ctx, phase, progress, type) {
    const shatter = type==='shatter';
    const recovering = type==='return';
    const radius = shatter ? (phase?46:32) : type==='collapse' ? 42 : 34;
    const tint = shatter ? (phase?'#d989ff':'#a895ff') : '#9ee8ff';
    if (shatter && phase) {
      ctx.strokeStyle = '#eed7ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-18*progress,-23*progress);
      ctx.lineTo(-3*progress,-12*progress);
      ctx.lineTo(-10*progress,-4*progress);
      ctx.lineTo(7*progress,4*progress);
      ctx.lineTo(1*progress,12*progress);
      ctx.lineTo(16*progress,23*progress);
      ctx.stroke();
    }
    const offset = (recovering ? 1 - progress : progress);
    const count = shatter && phase ? 7 : 5;
    for (let i=0;i<count;i++) {
      const angle = (i * Math.PI*2 / count) + .36;
      const distance = radius * (.15 + offset*.87) * (i%2?.79:1);
      iceShard(ctx,Math.cos(angle)*distance,Math.sin(angle)*distance,angle+.6,(phase?9:6)*(1-progress*.42),phase?3:2,tint);
    }
    if (!shatter) {
      hexagon(ctx,0,0,radius*(.20+offset*.76),Math.PI/6);
      ctx.strokeStyle = '#afebffb3';
      ctx.lineWidth = 1.35;
      ctx.stroke();
    }
  }

  function sword(ctx, phase, progress, angle) {
    ctx.rotate(angle - .85 + progress*1.7);
    ctx.strokeStyle = phase ? '#8af0ff91' : '#8fcefc77';
    ctx.lineWidth = phase ? 7 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0,0,phase ? 32 : 26,-1.05,.50);
    ctx.stroke();
    iceShard(ctx,phase ? 26 : 20,0,.21,phase ? 13 : 10,phase ? 4 : 3,'#66c7fb');
  }

  function drawEffects(ctx, battle) {
    const now = renderTime(battle);
    const events = battle.guest ? battle.winterVisual?.events : battle.winterEffects;
    if (!events) return;
    for (const event of events) {
      const {x,y,type,angle,phase,at} = event;
      const time = (now-at)/effectDuration[type];
      if (time<0 || time>=1) continue;
      const progress = reduceMotion.matches ? .56 : time;
      ctx.save();
      ctx.translate(x,y);
      ctx.globalAlpha = (1 - time) ** .72;
      if (type==='sweep') sweep(ctx,phase,progress,angle);
      else if (type==='rise') rise(ctx,phase,progress);
      else if (type==='sword') sword(ctx,phase,progress,angle);
      else if (type==='shatter' || type==='brace' || type==='collapse' || type==='return') fragments(ctx,phase,progress,type);
      else if (type==='glint') shot(ctx,event,progress,'#7cdbbf',8);
      else if (type==='needle') shot(ctx,event,progress,'#72bdfc',9);
      else shot(ctx,event,progress,'#b59dff',11);
      ctx.restore();
    }
  }

  window.WinterUnits = {units, register, canAttack, attack, step, slow, draw, drawEffects, visualSnapshot, applyVisualSnapshot};
})();

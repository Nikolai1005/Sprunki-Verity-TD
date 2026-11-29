const CampaignNoise = (() => {
  const families = {
    walker:{wave:1, role:'Пехота', detail:'Идёт к базе с обычной скоростью.'},
    runner:{wave:2, role:'Скорость', detail:'Быстро проходит зоны атаки, но у него мало здоровья.'},
    tank:{wave:3, role:'Защита', detail:'Медленный и живучий. За его спиной легко пропустить быстрых врагов.'},
    ghost:{wave:4, role:'Скрытность', detail:'Половину времени скрыт. Ghost Verity и Demonity видят его в любой момент.'},
    healer:{wave:5, role:'Лечение', detail:'Восстанавливает соседям до 5 HP в секунду. Блокировка лечения останавливает эффект.'},
    splitter:{wave:6, role:'Подкрепление', detail:'После поражения выпускает двух Бегунов.'}
  };

  const variants = {
    easy:{
      walker:{name:'Тихий Шум', wave:2, hp:.90, speed:1.07, color:'#37704f', accent:'#b7f59f', mark:'leaf'},
      runner:{name:'Луговой Бегун', wave:4, hp:1.08, speed:.95, color:'#337a83', accent:'#baf2b2', mark:'leaf'}
    },
    medium:{
      runner:{name:'Эхо-бегун', wave:2, hp:.88, speed:1.08, color:'#485bb7', accent:'#9beaff', mark:'echo'},
      ghost:{name:'Эхо-призрак', wave:4, hp:1.10, speed:.94, color:'#6878bc', accent:'#d7ebff', mark:'echo'}
    },
    hard:{
      tank:{name:'Бронированный Танк', wave:4, hp:1.12, speed:.91, color:'#60405f', accent:'#ffb77e', mark:'plate'},
      healer:{name:'Полевой Целитель', wave:6, hp:.92, speed:1, heal:6, color:'#316f64', accent:'#b2ffcf', mark:'plus'}
    },
    insane:{
      walker:{name:'Шум Разлома', wave:9, hp:1.10, speed:.88, color:'#43267f', accent:'#e1a1ff', mark:'rift'},
      splitter:{name:'Осколочный Делитель', wave:12, hp:.92, speed:1.08, color:'#73369c', accent:'#fb9deb', mark:'rift'}
    }
  };

  function firstWave(mode, type) {
    if (mode === 'insane' && type === 'healer') return 4;
    if (mode === 'insane' && type === 'splitter') return 6;
    return Math.max(1, families[type].wave - DF[mode].off);
  }

  function pick(mode, wave) {
    const pool = Object.keys(families).filter(type => wave >= firstWave(mode, type));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function variantFor(mode, type) {
    return variants[mode]?.[type];
  }

  function nextVariant(battle, type) {
    const variant = variantFor(battle.key, type);
    if (!variant || battle.wave < variant.wave) return;
    const seen = battle.noiseSeen ??= {};
    const count = seen[type] ?? 0;
    seen[type] = count + 1;
    if (count % 4 === 0) return battle.key;
  }

  function stats(mode, type, wave, variant) {
    const enemy = ET[type], difficulty = DF[mode];
    return {
      hp:(30 + wave * 18) * enemy.hp * difficulty.hp * (variant?.hp ?? 1),
      speed:Math.min(85, 38 + wave * 2) * enemy.v * difficulty.sp * (variant?.speed ?? 1)
    };
  }

  const sprites = new Map();
  function sprite(appearance, family, boss = false) {
    if (appearance.mark && sprites.has(appearance)) return sprites.get(appearance);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.translate(48, 49);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.fillStyle = '#150d26';
    ctx.beginPath();
    ctx.ellipse(0, 34, 31, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const colors = ctx.createLinearGradient(-22, -32, 21, 33);
    colors.addColorStop(0, appearance.accent);
    colors.addColorStop(.50, appearance.color);
    colors.addColorStop(1, '#171229');
    ctx.fillStyle = colors;
    ctx.strokeStyle = '#10091a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (family === 'tank') ctx.roundRect(-33, -28, 66, 58, 12);
    else if (family === 'splitter') {
      ctx.moveTo(0, -34);
      ctx.lineTo(33, -11);
      ctx.lineTo(26, 22);
      ctx.lineTo(0, 34);
      ctx.lineTo(-26, 22);
      ctx.lineTo(-33, -11);
      ctx.closePath();
    } else {
      ctx.ellipse(0, 0, family === 'runner' ? 34 : 30, family === 'runner' ? 24 : 31, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = appearance.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    switch (appearance.mark) {
      case 'leaf':
        ctx.moveTo(-18, -19);ctx.quadraticCurveTo(-9, -31, 10, -22);ctx.quadraticCurveTo(-3, -12, -18, -19);
        break;
      case 'echo':
        ctx.arc(0, -8, 19, -2.5, -.65);
        ctx.moveTo(-10, -16);ctx.quadraticCurveTo(0, -24, 10, -16);
        break;
      case 'plate':
        ctx.moveTo(-24, -19);ctx.lineTo(-17, -24);ctx.lineTo(17, -24);ctx.lineTo(24, -19);
        ctx.moveTo(-19, 14);ctx.lineTo(-15, 21);ctx.lineTo(15, 21);ctx.lineTo(19, 14);
        break;
      case 'plus':
        ctx.moveTo(-6, -19);ctx.lineTo(6, -19);
        ctx.moveTo(0, -25);ctx.lineTo(0, -13);
        break;
      case 'rift':
        ctx.moveTo(10, -28);ctx.lineTo(0, -19);ctx.lineTo(8, -13);ctx.lineTo(0, -6);
        break;
    }
    ctx.stroke();

    ctx.fillStyle = '#fff4ea';
    ctx.fillRect(-15, -2, 9, 9);
    ctx.fillRect(6, -2, 9, 9);
    ctx.strokeStyle = '#10091a';
    ctx.beginPath();
    ctx.moveTo(-8, 16);
    ctx.quadraticCurveTo(0, 10, 8, 16);
    ctx.stroke();

    if (boss) {
      ctx.fillStyle = '#ffd978';
      ctx.beginPath();
      ctx.moveTo(-15, -26);ctx.lineTo(-20, -43);ctx.lineTo(-7, -35);ctx.lineTo(0, -46);
      ctx.lineTo(7, -35);ctx.lineTo(20, -43);ctx.lineTo(15, -26);ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (appearance.mark) sprites.set(appearance, canvas);
    return canvas;
  }

  function drawVariant(ctx, enemy, point, radius) {
    const variant = variantFor(enemy.noiseVariant, enemy.ty);
    if (!variant) return false;
    const [x, y] = point, size = radius * 2.9;
    ctx.drawImage(sprite(variant, enemy.ty), x - size / 2, y - size / 2, size, size);
    if (enemy.po || enemy.burn > 0) {
      ctx.strokeStyle = enemy.po ? '#c08cff' : '#ff7546';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    return true;
  }

  const number = new Intl.NumberFormat('ru', {maximumFractionDigits:1});
  const portraits = new Map();
  const bossDetails = [
    'Идёт к базе и выдерживает много попаданий.',
    'Восстанавливает 25 HP в секунду.',
    'Ускоряется, когда остаётся меньше половины здоровья.',
    'Лечится, вызывает Бегунов и ускоряется, когда остаётся меньше половины здоровья.'
  ];

  function card({mode, type, variant, boss, wave}) {
    const enemy = ET[type], family = families[type];
    const appearance = boss ? mode + ':' + wave : variant || enemy;
    if (!portraits.has(appearance)) {
      const palette = variant || {color:boss?.col || enemy.c, accent:boss ? '#ffda8e' : '#a5adc2'};
      portraits.set(appearance, sprite(palette, type, Boolean(boss)).toDataURL());
    }
    const attributes = boss ? {hp:boss.hp, speed:boss.v} : stats(mode, type, wave, variant);
    const detail = boss ? bossDetails[boss.sk] : variant?.heal
      ? 'Восстанавливает соседям до '+variant.heal+' HP в секунду. Блокировка лечения останавливает эффект.'
      : family.detail;
    const changes = variant ? [
      [variant.hp, 'здоровья'], [variant.speed, 'скорости']
    ].filter(([factor]) => factor!==1).map(([factor, label]) =>
      (factor>1 ? '+' : '−') + Math.round(Math.abs(1 - factor)*100) + '% ' + label).join(' · ') : '';
    const badge = boss ? (boss.mini ? 'Мини-босс' : 'Финальный босс') : variant ? 'Вариант · ' + family.role : family.role;
    return '<article class="noise-card'+(variant ? ' noise-variant' : '')+'">' +
      '<img width="64" height="64" alt="" src="'+portraits.get(appearance)+'">' +
      '<div><span class="noise-kind">'+badge+'</span><h3>'+esc(variant?.name || boss?.n || enemy.n)+'</h3>' +
      '<p>'+detail+'</p>'+(changes ? '<p class="noise-changes">'+changes+'</p>' : '')+'<dl><div><dt>'+(boss ? 'Волна' : 'С волны')+'</dt><dd>'+wave+'</dd></div>' +
      '<div><dt>HP</dt><dd>'+number.format(attributes.hp)+'</dd></div>' +
      '<div><dt>Скорость</dt><dd>'+number.format(attributes.speed / C)+' кл/с</dd></div></dl></div></article>';
  }

  function open() {
    const labels = Object.keys(ROUND_WAVES).map(mode =>
      '<button type="button" data-noise-mode="'+mode+'" aria-pressed="false">'+DF[mode].n+'</button>').join('');
    mOpen('Индекс Шумов','<div class="noise-index"><div class="noise-filters" role="group" aria-label="Сложность">'+labels+
      '</div><p class="noise-note">Здоровье и скорость указаны для первой доступной волны, до эффектов карты и кооператива.</p>'+
      '<div id="noise-cards" class="noise-cards"></div></div>');
    const buttons = [...$('mc').querySelectorAll('[data-noise-mode]')];

    function render(mode) {
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.noiseMode === mode));
      }
      const limit = roundWaveLimit(mode);
      const cards = [];
      for (const [type, variant] of Object.entries(variants[mode])) {
        cards.push(card({mode, type, variant, wave:variant.wave}));
      }
      for (const type of Object.keys(families)) {
        cards.push(card({mode, type, wave:firstWave(mode, type)}));
      }
      for (let wave = 1; wave <= limit; wave++) {
        const boss = roundBossSpec(mode, wave, limit);
        if (boss) cards.push(card({mode, type:'walker', boss, wave}));
      }
      const list = $('noise-cards');
      list.innerHTML = cards.join('');
      list.scrollTop = 0;
    }

    for (const button of buttons) button.addEventListener('click', () => render(button.dataset.noiseMode));
    render('easy');
  }

  $('noise-index-entry').addEventListener('click', open);
  $('tester-noise-index').addEventListener('click', open);
  return {pick, variantFor, nextVariant, stats, drawVariant};
})();

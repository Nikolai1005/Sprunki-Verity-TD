(() => {
  'use strict';

  const mode = 'ice-expedition';
  const stages = new Map(window.IceExpeditionStages.map(stage => [stage.id, stage]));
  const enemies = window.IceExpeditionEnemies;
  const bosses = Object.fromEntries(window.IceExpeditionZones.map(zone => [zone.boss.type, zone.boss]));
  const roomPrefix = 'svtd-winter-expedition-room-v1:';
  const timeout = 6800;
  const channelName = 'svtd-winter-expeditions-v1';
  const listeners = new Set();
  const notices = {
    ice_researcher:'Ледяной исследователь подаёт сигнал разведчикам',
    ice_resident:'Смолистый обыватель готовит оглушение',
    ice_mammoth:'Ледяной мамонт набирает морозный воздух',
    ice_trex:'Тирекс ревёт и готовится пнуть Шума'
  };
  let selected, transport, onReturn = () => {}, mounted = false, channel, battleNote, returnButton;
  const progress = () => window.IceExpeditionsProgress;
  const clock = () => Date.now();
  const wall = () => performance.now();
  const match = () => G?.iceExpedition;
  const runKey = () => crypto.randomUUID?.() || clock().toString(36) + Math.random().toString(36).slice(2);

  function notify() {
    for (const listener of listeners) listener();
  }

  function readRoom(pairId) {
    if (!pairId) return null;
    try {
      const room = JSON.parse(localStorage.getItem(roomPrefix + pairId));
      return room?.pairId === pairId && clock() - room.born < 90 * 60 * 1000 ? room : null;
    } catch { return null; }
  }

  function publishRoom(value) {
    try { localStorage.setItem(roomPrefix + value.pairId, JSON.stringify(value)); }
    catch { return false; }
    notify();
    return true;
  }

  function signal(kind, payload = {}, peer = transport) {
    if (!channel || !peer) return;
    channel.postMessage({kind, payload, pairId:peer.pairId, runId:peer.runId, from:progress().profileId});
  }

  function canPlay(id, options) {
    const result = progress().canPlay(id, options);
    if (typeof result === 'boolean') return {ok:result, message:'Эта экспедиция ещё закрыта.'};
    return result;
  }

  function launch(id, options = {}) {
    if (!mounted || !stages.has(id)) return {ok:false, message:'Экспедиция пока недоступна.'};
    if (window.WinterProgress.chapter()!=='winter') return {ok:false, message:'Маршрут доступен во время ледяной главы.'};
    const check = canPlay(id, options);
    if (!check?.ok) return check;
    const paired = Boolean(options.pairId);
    const pair = paired ? progress().state().pair : null;
    if (paired && (!channel || pair?.members?.[0] !== progress().profileId)) {
      return {ok:false, message:channel?'Бой открывает тот, кто пригласил напарника.':'Для совместного теста открой игру в браузере с поддержкой связи между вкладками.'};
    }
    selected = {stage:stages.get(id), pairId:options.pairId || '', partnerId:options.partnerId || '', guest:false};
    start(mode);
    return {ok:true};
  }

  function join(pairId) {
    const room = readRoom(pairId), pair = progress().state().pair;
    if (!channel || !room || !pair || room.guest !== progress().profileId || pair.id !== pairId) {
      return {ok:false, message:'Напарник ещё не открыл этот бой.'};
    }
    const options = {pairId,partnerId:room.host};
    const check = canPlay('4-3', options);
    if (!check?.ok) return check;
    selected = {stage:stages.get('4-3'), ...options, runId:room.runId, guest:true};
    start(mode);
    return {ok:true};
  }

  function rules(stage, paired) {
    const zone = stage.parameters, boss = zone.boss;
    return {
      n:stage.zoneName, co:stage.parameters.coins, lv:zone.lives, hp:zone.hp * (paired ? 1.65 : 1),
      sp:1, cn:zone.count * (paired ? 1.16 : 1), bm:0, off:0,
      boss:{...boss, n:boss.name, hp:Math.round(boss.hp * (paired ? 1.67 : 1)), sk:0, final:true}
    };
  }

  function startRound(args, baseStart) {
    const setup = selected, runId = setup.runId || runKey();
    selected = null;
    DF[mode] = rules(setup.stage, setup.pairId);
    const oldJoining = CO.joining;
    CO.joining = 1;
    try { baseStart.apply(null, args); }
    finally { delete DF[mode]; CO.joining = oldJoining; }
    const battle = G;
    battle.iceExpedition = {...setup, runId, confirmed:false, time:0, bossDefeated:false};
    setMap('meadow', setup.stage.parameters.path);
    battle.next = 8;
    battle.spd = 1;
    battleNote.hidden = false;
    $('end').dataset.expedition = '';
    if (setup.pairId) beginPair(battle);
    else say('Поставь Верити рядом с ледяной дорогой. Волны начнутся сами.');
    hud();
  }

  function beginPair(battle) {
    const ice = battle.iceExpedition, local = progress().profileId;
    const room = ice.guest ? readRoom(ice.pairId) : {pairId:ice.pairId,runId:ice.runId,host:local,guest:ice.partnerId,born:clock()};
    if (!room || room.runId !== ice.runId || (!ice.guest && !publishRoom(room))) {
      finish(1, 'Не удалось открыть совместный бой.');
      return;
    }
    transport = {...room, isGuest:ice.guest, at:0, lastSent:0, messageSeq:0, awaitingReady:true};
    if (ice.guest) {
      battle.guest = 1;
      battle.hn = 'Напарник';
      battle.pets = [];
      document.body.classList.add('coopg');
      petBar();
      transport.client = runKey();
      signal('ready', {loadout:battle.lo,client:transport.client});
      say('Ждём карту от напарника.');
    } else {
      battle.gc = battle.d.co;
      battle.coop = {g:null,gn:'Напарник',hm:null};
      battle.eid = 0;
      say('Комната открыта. Напарник может присоединиться из экспедиций.');
    }
  }

  function closeTransport() {
    const peer = transport;
    if (!peer) return;
    signal('leave');
    transport = null;
    if (peer.isGuest) document.body.classList.remove('coopg');
    if (!peer.isGuest && readRoom(peer.pairId)?.runId === peer.runId) {
      try { localStorage.removeItem(roomPrefix + peer.pairId); } catch {}
      notify();
    }
  }

  function showResult(outcome, message) {
    G.over = outcome;
    $('et').textContent = outcome === 2 ? 'ЭКСПЕДИЦИЯ ПРОЙДЕНА' : 'ЭКСПЕДИЦИЯ ПРЕРВАНА';
    $('end').className = '';
    $('end').dataset.expedition = '';
    $('winter-match-reward').hidden = !message;
    $('winter-match-reward').textContent = message || '';
    returnButton.textContent = 'К карте экспедиций';
    returnButton.hidden = false;
    hud();
  }

  function note(message, seconds = 2.4) {
    const ice = match();
    ice.notice = {message, until:ice.time+seconds};
  }

  function finish(outcome, customMessage) {
    const battle = G, ice = match();
    if (!ice || ice.guest || battle.over) return false;
    if (outcome === 2 && (battle.wave !== ice.stage.waves || (ice.stage.boss && !ice.bossDefeated) || battle.en.length || battle.q)) {
      if (battle.wave === ice.stage.waves && ice.stage.boss && !ice.bossDefeated && !battle.en.length && !battle.q) {
        return finish(1, 'Босс прошёл к базе. Для победы нужно победить его.');
      }
      return false;
    }
    if (outcome === 2 && ice.pairId && (!transport || !(transport.at > 0) || wall()-transport.at > timeout ||
      !ice.hostPlaced || !ice.guestPlaced)) {
      outcome = 1;
      customMessage = 'Для финала каждый участник должен поставить хотя бы одного Верити и остаться до конца боя.';
    }
    const initial = customMessage || (outcome === 2 ? 'Сохраняем награду экспедиции…' : 'База не выдержала. Маршрут можно пройти снова.');
    showResult(outcome, initial);
    say(initial);
    if (outcome !== 2) {
      if (ice.pairId) {
        sendSnapshot(true);
        signal('finish', {outcome:1,message:initial});
      }
      return true;
    }
    const saveResult = () => Promise.resolve(progress().recordWin({id:ice.stage.id,runId:ice.runId,pairId:ice.pairId || undefined,
      partnerId:ice.partnerId || undefined})).then(result => {
      if (G !== battle || cur !== 'game') return;
      ice.result = result;
      const message = result?.message || (result?.ok?'Награда получена.':'Не удалось сохранить награду.');
      showResult(result?.ok?2:1, message);
      if (result?.ok && ice.pairId) returnButton.textContent = 'К тайной пещере';
      if (ice.pairId) {
        sendSnapshot(true);
        signal('finish',{outcome:result?.ok?2:1,result,message});
      }
      if (result?.ok) retrySave.hidden = true;
      else retrySave.hidden = false;
    }).catch(() => {
      if (G !== battle || cur !== 'game') return;
      showResult(1,'Не удалось сохранить награду. Попробуй ещё раз.');
      retrySave.hidden = false;
    });
    let saving = false;
    const attempt = async () => {
      if (saving || G !== battle) return;
      saving = true;
      retrySave.hidden = true;
      try { await saveResult(); } finally { saving = false; }
    };
    retrySave.onclick = attempt;
    void attempt();
    return true;
  }

  function waveCleared() {
    const ice = match();
    G.run = false;
    if (G.wave === ice.stage.waves) {
      finish(2);
      return;
    }
    const stipend = ice.stage.parameters.stipend ?? 65 + ice.stage.zone * 8;
    G.next = 5;
    G.coins += stipend;
    AdminityShop.pay(G);
    say('Волна пройдена. +' + stipend + ' монет на оборону');
  }

  function spawnBoss() {
    const ice = match();
    return Boolean(ice.stage.boss && G.boss && !ice.bossSpawned && G.q === (ice.stage.zone === 4 ? 5 : 3));
  }

  function pickEnemy() {
    const ice = match(), ids = ice.stage.enemyIds;
    const intro = Math.min(ids.length, Math.max(2, G.wave + 1));
    const offset = (G.q * 13 + G.wave * 7 + ice.stage.level) % (intro * 3);
    return ids[offset >= intro * 2 ? 0 : offset % intro];
  }

  function enemyCreated(create, type, boss, wave) {
    const ice = match(), spec = boss ? ice.stage.parameters.boss : enemies[type];
    const item = create(boss ? spec.type : type, boss, wave);
    if (boss) {
      ice.bossSpawned = true;
      item.nextSkill = ice.time + (spec.type==='ice_trex' ? 5 : 4);
    } else if (spec.stun) item.nextSkill = ice.time + 4;
    return item;
  }

  function towerTargets(enemy, radius, count) {
    const [ex,ey] = pos(enemy.d);
    return G.units.map(unit => ({unit, distance:Math.hypot(unit.x-ex,unit.y-ey)}))
      .filter(({unit,distance}) => distance <= radius && !(unit.iceGuard > match().time))
      .sort((a,b) => a.distance-b.distance).slice(0,count).map(({unit}) => unit);
  }

  function bossAttack(enemy, ice) {
    const [px,py] = pos(enemy.d), type = enemy.ty;
    if (enemy.iceWindup != null) {
      if (ice.time < enemy.iceWindup) return;
      delete enemy.iceWindup;
      if (type === 'ice_trex') {
        const tossed = G.en.filter(item => item!==enemy && !item.dead && !item.po && !item.boss &&
          !(item.iceTossed > ice.time) && Math.abs(item.d-enemy.d)<=185 && item.d<tot-2*C)
          .sort((a,b)=>Math.abs(a.d-enemy.d)-Math.abs(b.d-enemy.d))[0];
        if (tossed) {
          tossed.iceTossed = ice.time + 3;
          const to = Math.min(tot-C, tossed.d+C*3);
          const [sx,sy] = pos(tossed.d), [tx,ty] = pos(to);
          ice.kick = {sx,sy,tx,ty,until:ice.time+.4};
          tossed.d = to;
          note('Тирекс подбросил Шума вперёд');
        } else note('Рядом с тирексом нет Шума для броска');
      } else if (type === 'ice_researcher') {
        for (const item of G.en) if (!item.dead && !item.po && !item.boss && Math.abs(item.d-enemy.d)<160) {
          item.iceRally = ice.time + 2.6;
        }
      } else {
        const mammoth = type === 'ice_mammoth';
        const radius = mammoth ? 120 : 112;
        const points = enemy.iceMarked || [];
        for (const unit of G.units) {
          if (!points.includes(unit) || unit.iceGuard > ice.time || Math.hypot(unit.x-px,unit.y-py)>radius) continue;
          unit.iceLock = mammoth ? 2.8 : 2.5;
          unit.iceGuard = ice.time + 5.2;
        }
        enemy.iceMarked = [];
      }
      return;
    }
    if (ice.time < enemy.nextSkill || enemy.stun > 0) return;
    const amount = type === 'ice_mammoth' ? 3 : 2;
    enemy.iceMarked = type === 'ice_mammoth' || type === 'ice_resident' ? towerTargets(enemy,145,amount) : [];
    enemy.nextSkill = ice.time + (type === 'ice_trex' ? 8.6 : 9.5);
    enemy.iceWindup = ice.time + 1.3;
    note(notices[type], 1.8);
    if (type === 'ice_trex') {
      roar();
    }
  }

  function roar() {
    tone(118,.3,'sawtooth',.045,55);
    tone(78,.49,'triangle',.08,38);
  }

  function tickSkills(ice, dt) {
    if (G.futurity?.frozen > 0) return;
    ice.time += dt;
    const auras = G.en.filter(enemy=>!enemy.dead&&!enemy.po&&enemies[enemy.ty]?.haste);
    for (const enemy of G.en) {
      if (enemy.dead || enemy.po) continue;
      enemy.iceHaste = enemy.iceRally > ice.time ? .3 : 0;
      if (!enemy.boss) for (const source of auras) {
        if (source !== enemy && Math.abs(source.d-enemy.d)<105) enemy.iceHaste = Math.max(enemy.iceHaste,enemies[source.ty].haste);
      }
      if (enemy.boss) bossAttack(enemy, ice);
      else if (enemies[enemy.ty]?.stun && ice.time >= enemy.nextSkill && !(enemy.stun>0)) {
        const [target] = towerTargets(enemy,65,1);
        enemy.nextSkill = ice.time + (target ? 8.2 : .8);
        if (target) {
          target.iceLock = Math.max(target.iceLock || 0,enemies[enemy.ty].stun);
          target.iceGuard = ice.time+4;
        }
      }
    }
  }

  function drawPath(context, points, fill, stroke, width = 2) {
    context.beginPath();
    points.forEach(([px,py],index) => index ? context.lineTo(px,py) : context.moveTo(px,py));
    if (fill) {context.closePath(); context.fillStyle = fill; context.fill();}
    if (stroke) {context.lineWidth = width; context.strokeStyle = stroke; context.stroke();}
  }

  function ellipse(context, px, py, rx, ry, fill, stroke) {
    context.beginPath();
    context.ellipse(px,py,rx,ry,0,0,Math.PI*2);
    context.fillStyle = fill;
    context.fill();
    if (stroke) {context.strokeStyle = stroke; context.lineWidth = 2; context.stroke();}
  }

  function crystals(context, px, py, size, tint) {
    drawPath(context,[[px-size*.65,py],[px-size*.26,py-size*.56],[px-size*.28,py-size*.11],[px,py-size],[px+size*.27,py-size*.34],[px+size*.51,py-size*.64],[px+size*.56,py]],tint);
    drawPath(context,[[px,py-size*.88],[px,py-size*.1]],null,'#d7f4ff90',.9);
  }

  function drawBoard(context) {
    const {parameters:zone} = match().stage;
    context.save();
    for (let row=0; row<10; row++) for (let column=0; column<16; column++) {
      context.fillStyle = zone.floor[(row+column)%2];
      context.fillRect(column*C,row*C,C,C);
      const decoration=(row*23+column*53)%11;
      if (!road[column+','+row] && decoration<3) {
        crystals(context,column*C+12+decoration*7,row*C+35,7+decoration*3,zone.color+'49');
      }
    }
    context.lineCap = 'square';
    context.lineJoin = 'round';
    drawPath(context,PT,null,zone.roadEdge,C+2);
    drawPath(context,PT,null,zone.road,C-2);
    context.setLineDash([6,9]);
    drawPath(context,PT,null,zone.roadEdge+'62',1.5);
    context.restore();
  }

  function drawDinosaur(context, spec, radius) {
    if (spec.mark === 'trex') {
      drawPath(context,[[-radius*1.04,radius*.45],[-radius*1.45,radius*.20],[-radius*1.2,-radius*.09],[-radius*.69,-radius*.08],[-radius*.38,-radius*.58],[radius*.09,-radius*.87],[radius*.79,-radius*.79],[radius*1.27,-radius*.39],[radius*1.2,radius*.13],[radius*.43,radius*.22],[radius*.14,radius*.78],[-radius*.57,radius*.73]],spec.col,'#17383e',3.4);
      drawPath(context,[[0,-radius*.09],[radius*1.16,-radius*.11],[radius*1.19,radius*.12],[radius*.43,radius*.22],[radius*.14,radius*.1]],'#254646');
      for (let i=0;i<5;i++) {
        const px=radius*(.29+i*.16);
        drawPath(context,[[px,-radius*.095],[px+radius*.12,-radius*.095],[px+radius*.065,radius*.09]],'#e9fbdb');
      }
      ellipse(context,radius*.63,-radius*.39,radius*.17,radius*.13,'#ffe49c','#192d33');
      ellipse(context,radius*.671,-radius*.39,radius*.035,radius*.1,'#192d33');
      drawPath(context,[[-radius*.17,radius*.37],[-radius*.02,radius*.12],[radius*.21,radius*.21]],null,'#31535a',4);
      return;
    }
    ellipse(context,0,radius*.23,radius*.96,radius*.60,spec.col,'#23383f');
    drawPath(context,[[-radius*.72,radius*.43],[-radius*1.25,radius*.18],[-radius*.75,-radius*.03]],spec.col,'#23383f');
    if (spec.mark === 'brachio') {
      drawPath(context,[[radius*.32,radius*.16],[radius*.41,-radius*.65],[radius*.69,-radius*.86],[radius*.94,-radius*.58],[radius*.69,radius*.28]],spec.col,'#23383f');
      ellipse(context,radius*.76,-radius*.62,radius*.19,radius*.17,spec.col,'#23383f');
    } else if (spec.mark === 'ankylo') {
      for(let index=0; index<4; index++) {
        const px = (index-1.6)*radius*.41;
        drawPath(context,[[px-radius*.17,radius*.02],[px,-radius*.39],[px+radius*.2,radius*.01]],'#e7ceb1','#29394d');
      }
    } else {
      ellipse(context,radius*.57,-radius*.2,radius*.5,radius*.34,spec.col,'#23383f');
      drawPath(context,[[radius*.81,-radius*.16],[radius*.56,-radius*.12]],null,'#23383f');
    }
    ellipse(context,-radius*.21,-radius*.28,radius*.34,radius*.43,'#261e3a','#9bb9bb');
    ellipse(context,-radius*.27,-radius*.34,radius*.065,radius*.084,'#e1faff');
    ellipse(context,-radius*.08,-radius*.34,radius*.065,radius*.084,'#e1faff');
  }

  function drawEnemy(context, enemy, [px,py]) {
    const spec = bosses[enemy.ty] || enemies[enemy.ty];
    if (!spec) return false;
    const radius = spec.r, color = enemy.po ? '#a999e4' : spec.col;
    context.save();
    context.translate(px,py);
    if (enemy.iceHaste > 0) ellipse(context,0,2,radius+4,radius+3,'#f8b75421','#ffdf926a');
    if (enemy.boss && enemy.iceWindup != null) {
      context.save();
      context.setLineDash([7,3]);
      ellipse(context,0,2,radius+12,radius+12,'#ffc79428','#f8c37e');
      context.restore();
    }
    if (['trex','brachio','raptor','ankylo'].includes(spec.mark)) drawDinosaur(context,spec,radius);
    else {
      ellipse(context,0,1,radius,radius*.87,color,'#233148');
      if (spec.mark==='mammoth') {
        ellipse(context,-radius*.72,-radius*.08,radius*.39,radius*.52,'#7aa6c7','#233148');
        ellipse(context,radius*.72,-radius*.08,radius*.39,radius*.52,'#7aa6c7','#233148');
        drawPath(context,[[radius*.16,0],[radius*.24,radius*.84],[radius*.05,radius*1.04],[-radius*.18,radius*.86],[-radius*.11,radius*.13]],color,'#233148');
        drawPath(context,[[-radius*.55,radius*.37],[-radius*.88,radius*.19],[-radius*.83,radius*.7],[-radius*.47,radius*.58]],'#f6f7d8','#233148');
        drawPath(context,[[radius*.52,radius*.37],[radius*.88,radius*.19],[radius*.83,radius*.7],[radius*.47,radius*.58]],'#f6f7d8','#233148');
        crystals(context,-radius*.3,-radius*.45,radius*.43,'#d3f5ff');
      }
      const dark = '#1c2540';
      ellipse(context,-radius*.34,-radius*.12,Math.max(1.7,radius*.11),Math.max(2,radius*.16),dark);
      ellipse(context,radius*.34,-radius*.12,Math.max(1.7,radius*.11),Math.max(2,radius*.16),dark);
      drawPath(context,[[-radius*.18,radius*.39],[0,radius*.22],[radius*.18,radius*.39]],null,dark,Math.max(1,radius*.09));
      if (spec.mark==='crystal'||spec.mark==='egg') crystals(context,radius*.18,-radius*.33,radius*.8,'#d8fbff');
      if (['helm','scientist'].includes(spec.mark)) {
        drawPath(context,[[-radius*.83,-radius*.44],[-radius*.61,-radius*.81],[radius*.31,-radius*.98],[radius*.76,-radius*.54]],'#f8c476',dark);
        ellipse(context,0,-radius*.63,radius*.2,radius*.18,'#fff0ac','#4d3e50');
      }
      if (['resin','scientist'].includes(spec.mark)) ellipse(context,radius*.62,radius*.48,radius*.3,radius*.32,'#ffd484','#865d53');
      if (['fur','club'].includes(spec.mark)) {
        drawPath(context,[[-radius*.93,-radius*.27],[-radius*.56,-radius*.75],[-radius*.5,-radius*.49],[-radius*.22,-radius*.72],[0,-radius*.52],[radius*.34,-radius*.77],[radius*.9,-radius*.29]],'#e4cfac',dark);
        if (spec.mark==='club') drawPath(context,[[radius*.71,radius*.62],[radius*.94,-radius*.31],[radius*.69,-radius*.58],[radius*.97,-radius*.65],[radius*1.24,-radius*.29],[radius*.99,radius*.65]],'#fff4dc',dark);
      }
      if (spec.mark==='scout') drawPath(context,[[-radius*.81,radius*.4],[-radius*.54,radius*.75],[radius*.85,radius*.53]],null,'#fff3b7',2);
    }
    const bar = enemy.boss ? radius : radius*.86, y = -radius-9;
    context.fillStyle = '#132536';
    context.fillRect(-bar,y,bar*2,4);
    context.fillStyle = enemy.boss ? '#ffc579' : '#cbeef6';
    context.fillRect(-bar,y,bar*2*Math.max(0,enemy.hp/enemy.max),4);
    context.restore();
    return true;
  }

  function drawAlerts(context, ice) {
    context.save();
    for (const enemy of G.en) if (enemy.iceWindup != null && enemy.iceMarked?.length) {
      for (const unit of enemy.iceMarked) {
        context.setLineDash([4,3]);
        ellipse(context,unit.x,unit.y,16,16,'#ffc26b28','#ffd99a');
      }
    }
    context.setLineDash([]);
    for (const unit of G.units) if (ice.pairId && (ice.guest ? !unit.mine : unit.og)) {
      context.fillStyle = '#b7eee1';
      context.fillRect(unit.cx*C+4,unit.cy*C+3,7,3);
    }
    for (const unit of G.units) if (unit.iceLock > 0) {
      ellipse(context,unit.x,unit.y,16,15,'#89e9f941','#a4f5ff');
      crystals(context,unit.x+8,unit.y-6,9,'#ccfaff');
    }
    if (ice.kick?.until > ice.time) {
      const {sx,sy,tx,ty} = ice.kick;
      context.beginPath();
      context.moveTo(sx,sy);
      context.quadraticCurveTo((sx+tx)/2,Math.min(sy,ty)-43,tx,ty);
      context.lineWidth=3;
      context.strokeStyle='#ffeb99';
      context.stroke();
    }
    context.restore();
  }

  function sendSnapshot(force = false) {
    const peer = transport, ice = match();
    if (!peer || peer.isGuest || !ice || (!force && wall()-peer.lastSent<190)) return;
    peer.lastSent = wall();
    const data = JSON.parse(coSnap());
    data.ov = 0;
    const locked = G.units.filter(unit=>unit.iceLock>0).map(unit=>[unit.cx,unit.cy,unit.iceLock]);
    const warnings = G.en.filter(enemy=>enemy.iceWindup != null).map(enemy=>[enemy.id,(enemy.iceMarked||[]).map(unit=>[unit.cx,unit.cy])]);
    const haste = G.en.filter(enemy=>enemy.iceHaste>0).map(enemy=>enemy.id);
    signal('snapshot',{data,locked,warnings,haste,time:ice.time,notice:ice.notice,kick:ice.kick,waiting:ice.waiting});
  }

  function receiveSnapshot(payload) {
    const ice = match();
    coApplySnap(payload.data);
    ice.time = payload.time;
    if (payload.notice?.message===notices.ice_trex && payload.notice.until!==ice.notice?.until) roar();
    ice.notice = payload.notice;
    ice.kick = payload.kick;
    ice.waiting = payload.waiting;
    for (const unit of G.units) unit.iceLock = payload.locked.find(([cx,cy])=>unit.cx===cx&&unit.cy===cy)?.[2] || 0;
    for (const enemy of G.en) {
      const warning = payload.warnings.find(([id])=>id===enemy.id);
      enemy.iceWindup = warning ? true : undefined;
      enemy.iceHaste = payload.haste.includes(enemy.id) ? .25 : 0;
      enemy.iceMarked = warning?.[1].map(([cx,cy])=>G.units.find(unit=>unit.cx===cx&&unit.cy===cy)).filter(Boolean);
    }
    hud();
  }

  function placeGuest(action) {
    const {key,cx,cy} = action, ice = match(), peer = transport;
    const unit = TY[key];
    if (!unit || !peer.loadout.includes(key) || !Number.isInteger(cx) || !Number.isInteger(cy) || cx < 0 || cx > 15 || cy < 0 || cy > 9 ||
      G.gc < unit.cost || G.units.some(other => other.cx === cx && other.cy === cy)) return;
    const onRoad = Boolean(road[cx+','+cy]);
    if (onRoad !== (key === 'pressity')) return;
    if (AdminityShop.farmConflict(key,G.units)) return;
    const unique = unit.unique || ['lord','jack','reaper','hacker','manip','chronosity','pressity'].includes(key) || FUSM[key]?.u;
    if (unique && G.units.some(other=>other.k===key)) return;
    G.gc -= unit.cost;
    G.units.push({k:key,cx,cy,x:(cx+.5)*C,y:(cy+.5)*C,n:0,cd:0,og:true});
    ice.guestPlaced = true;
    sendSnapshot(true);
  }

  function guestAction(value) {
    const ice = match();
    if (!transport?.isGuest || !ice || G.over || transport.awaitingReady) return;
    signal('action',{...value,client:transport.client,seq:++transport.messageSeq});
  }

  function receive(packet) {
    const peer = transport, ice = match();
    if (!packet || !peer || !ice || cur!=='game' || packet.pairId!==peer.pairId || packet.runId!==peer.runId ||
      packet.from!==(peer.isGuest?peer.host:peer.guest)) return;
    const {kind,payload} = packet;
    if (kind==='leave') {
      peer.at = 0;
      if (peer.isGuest && !G.over) {
        showResult(1,'Напарник закрыл бой. Совместную экспедицию можно начать снова.');
      }
      return;
    }
    peer.at = wall();
    if (peer.isGuest) {
      if (kind==='snapshot' && !G.over) {
        peer.awaitingReady = false;
        receiveSnapshot(payload);
      }
      if (kind==='finish' && !G.over) {
        ice.result = payload.result;
        showResult(payload.outcome,payload.message);
        if (payload.outcome===2) returnButton.textContent = 'К тайной пещере';
      }
      return;
    }
    if (kind==='ready' && !G.over) {
      if (typeof payload.client!=='string') return;
      if (peer.client!==payload.client) {
        peer.client = payload.client;
        peer.lastSeq = 0;
      }
      peer.loadout = Array.isArray(payload.loadout) ? payload.loadout.filter(key=>Object.hasOwn(TY,key)).slice(0,LOMAX) : [];
      peer.awaitingReady = false;
      sendSnapshot(true);
    } else if (kind==='action' && !G.over && peer.loadout && payload.client===peer.client &&
      Number.isInteger(payload.seq) && payload.seq > (peer.lastSeq || 0)) {
      peer.lastSeq = payload.seq;
      if (payload.type==='place') placeGuest(payload);
      else if (payload.type==='upgrade') coApply({ty:'u',x:payload.cx,y:payload.cy,level:payload.level});
      else if (payload.type==='nerd') coApply({ty:'nerd',x:payload.cx,y:payload.cy,mode:payload.mode});
      else if (payload.type==='sell') coApply({ty:'s',x:payload.cx,y:payload.cy});
      else if (payload.type==='phase') phaseClick();
    }
  }

  let phaseClick, retrySave;
  function guestHeartbeat() {
    const peer = transport;
    if (!peer?.isGuest || G.over || wall()-peer.lastSent<=900) return;
    signal(peer.awaitingReady?'ready':'heartbeat',{loadout:G.lo,client:peer.client});
    peer.lastSent = wall();
  }

  function guestTick(ice, dt) {
    const peer = transport;
    if (!peer) return;
    const now = wall();
    guestHeartbeat();
    if (!peer.at || now-peer.at>timeout) {
      ice.waiting='Ждём подключение напарника';
      hud();
      return;
    }
    const frozen = ice.waiting;
    if (!frozen) coGuestUpd(dt);
  }

  function hostTick(ice, dt, previous, context) {
    if (ice.pairId) {
      const peer = transport;
      if (!peer) return;
      if (!peer.at || wall()-peer.at>timeout || peer.awaitingReady) {
        ice.waiting=ice.confirmed?'Напарник отключился. Бой на паузе':'Ждём напарника';
      } else if (!ice.hostPlaced || !ice.guestPlaced) {
        ice.waiting='Для старта каждый должен поставить Верити';
      } else {
        ice.waiting='';
        ice.confirmed=true;
      }
      if (ice.waiting) {
        sendSnapshot();
        hud();
        return;
      }
    }
    tickSkills(ice, dt);
    const locked = G.units.filter(unit=>unit.iceLock>0);
    for (const unit of locked) unit.iceLock = Math.max(0,unit.iceLock-dt);
    const before = G.coins, farmIncome = G.cashHostIncome || 0;
    previous.call(context, dt);
    if (ice.pairId) {
      G.gc += Math.max(0,G.coins-before-((G.cashHostIncome||0)-farmIncome));
      sendSnapshot();
    }
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    for (const [type,spec] of Object.entries({...enemies,...bosses})) ET[type] = {...spec,n:spec.name,c:spec.col};
    if (window.WINTER_PREVIEW && typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = event => receive(event.data);
      setInterval(guestHeartbeat, 1100);
    }
    if (window.WINTER_PREVIEW) {
      addEventListener('storage',event => { if (event.key?.startsWith(roomPrefix)) notify(); });
      addEventListener('pagehide',closeTransport);
    }
    battleNote = document.createElement('p');
    battleNote.id = 'ice-expedition-battle-note';
    battleNote.setAttribute('role','status');
    battleNote.hidden = true;
    battleNote.style.cssText = 'background:#18374e;color:#eef8fc;padding:8px 11px;border:1px solid #6facc5;border-radius:8px;margin:6px 0;font-weight:750';
    $('cv').parentElement.before(battleNote);
    returnButton = $('winter-match-return');
    retrySave = document.createElement('button');
    retrySave.type = 'button';
    retrySave.hidden = true;
    retrySave.textContent = 'Повторить сохранение';
    $('e1').parentElement.prepend(retrySave);
    const baseReturn = returnButton.onclick, baseBack = $('loback').onclick, toggle = $('ph').onclick;
    phaseClick = () => toggle.call($('ph'));
    $('ph').onclick = function(event) {
      if (match()?.guest) guestAction({type:'phase'});
      else return toggle.call(this,event);
    };
    function backToExpedition() {
      const ice = match(), setup = selected;
      const stage = setup?.stage || ice?.stage;
      const result = setup ? null : ice?.result;
      closeTransport();
      selected = null;
      scr('menu');
      onReturn({stage,result,wantCave:Boolean(ice?.pairId && result?.ok)});
    }
    $('loback').onclick = function(event) {
      if (selected && LOK===mode) backToExpedition();
      else return baseBack.call(this,event);
    };
    returnButton.onclick = function(event) {
      if (match()) backToExpedition();
      else return baseReturn.call(this,event);
    };
    const priorBattleStart = startNow;
    startNow = function(key) {
      if (key === mode && selected) return startRound(arguments, priorBattleStart);
      return priorBattleStart.apply(this,arguments);
    };
    const priorScr = scr;
    scr = function(screen) {
      if (cur==='game' && screen!=='game' && match()) {
        closeTransport();
        battleNote.hidden = true;
        retrySave.hidden = true;
      }
      return priorScr.apply(this,arguments);
    };
    const priorLoadout = loRender;
    loRender = function() {
      priorLoadout.apply(this,arguments);
      if (LOK!==mode || !selected) return;
      $('lomode').textContent = selected.stage.zoneName + ' · ' + selected.stage.name;
      const coopControl = $('locoop');
      if (coopControl) coopControl.hidden = true;
    };
    const priorWaveLimit = battleWaveLimit;
    battleWaveLimit = function() {
      return match()?.stage.waves ?? priorWaveLimit.apply(this,arguments);
    };
    const priorStartWave = startWave;
    startWave = function() {
      if (!match()) return priorStartWave.apply(this,arguments);
      const ice = match();
      G.wave++;
      G.run = true;
      G.boss = Boolean(ice.stage.boss && G.wave === ice.stage.waves);
      G.q = Math.round(Math.min(25,6+G.wave*2.15)*G.d.cn) + (G.boss?2:0);
      G.sp = 0;
      say(G.boss ? 'Финальная волна. Приготовься к боссу.' : 'Волна '+G.wave);
    };
    const priorPick = pick;
    pick = function() { return match() ? pickEnemy() : priorPick.apply(this,arguments); };
    const priorCreate = createWaveEnemy;
    createWaveEnemy = function(type,boss,wave) {
      return match() && (boss || enemies[type]) ? enemyCreated(priorCreate,type,boss,wave) : priorCreate.apply(this,arguments);
    };
    const priorUpdate = upd;
    upd = function(dt) {
      const ice = match();
      if (!ice) return priorUpdate.apply(this,arguments);
      if (G.over) return;
      if (ice.guest) return guestTick(ice,dt);
      hostTick(ice,dt,priorUpdate,this);
    };
    const priorHit = hit;
    hit = function(enemy,damage) {
      const ice = match();
      if (ice && enemy.dead) return;
      const result = priorHit.call(this,enemy,damage);
      if (ice && enemy.boss && enemy.dead && bosses[enemy.ty]) ice.bossDefeated = true;
      return result;
    };
    const priorPlace = tryPlace;
    tryPlace = function() {
      const ice = match(), count = G?.units?.length;
      const result = priorPlace.apply(this,arguments);
      if (ice && !ice.guest && G.units.length>count) {
        ice.hostPlaced = true;
        sendSnapshot(true);
      }
      return result;
    };
    const priorClick = cv.onclick;
    cv.onclick = function(event) {
      if (!match()?.guest) return priorClick.call(this,event);
      if (G.over) return;
      const [cx,cy] = cell(cvPos(event));
      const unit = G.units.find(item=>item.cx===cx&&item.cy===cy);
      if (unit) {
        if (!unit.mine) return say('Этого Верити поставил напарник.');
        const level = unit.upgradeLevel || 1;
        const options = [['Продать',()=>{mClose();guestAction({type:'sell',cx,cy});}],['Закрыть',mClose]];
        if (level<3 && (TY[unit.k]?.dmg>0 || AdminityShop.isFarm(unit.k))) {
          const price=window.RoundUpgrades?.price?.(unit);
          const label=price ? 'Улучшить · '+price+' 🪙' : 'Улучшить';
          options.unshift([label,()=>{mClose();guestAction({type:'upgrade',cx,cy,level});}]);
        }
        mOpen(TY[unit.k].n,'<p>Уровень '+level+' / 3</p>',options);
      } else guestAction({type:'place',key:G.sel,cx,cy});
    };
    const priorDraw = draw;
    draw = function() {
      priorDraw.apply(this,arguments);
      if (match()) drawAlerts(x,match());
    };
    const priorHUD = hud;
    hud = function() {
      priorHUD.apply(this,arguments);
      const ice = match();
      if (!ice || !battleNote) return;
      $('wmx').textContent = '/'+ice.stage.waves;
      const message = ice.stage.zoneName + ' · ' + ice.stage.name +
        (ice.waiting?' · '+ice.waiting:ice.notice?.until>ice.time?' · '+ice.notice.message:'');
      if (battleNote.textContent!==message) battleNote.textContent = message;
    };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  window.IceExpeditionsBattle = {launch,join,room:readRoom,subscribe,mount,finish,waveCleared,
    sendNerdCommand(cx,cy,mode) { guestAction({type:'nerd',cx,cy,mode}); },
    onReturn(callback) { onReturn = callback; }, spawnBoss, drawBoard, drawEnemy,
    leakDamage(enemy) { return enemy.boss ? 10 : enemies[enemy.ty]?.leak || 1; }};
  document.addEventListener('DOMContentLoaded',mount,{once:true});
})();

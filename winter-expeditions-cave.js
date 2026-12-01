(() => {
  'use strict';

  const maze = [
    '#############',
    '###....#...M#',
    '###.##.#.#..#',
    '#...##...#..#',
    '#.#..##.##..#',
    '#.#A..#.....#',
    '#S....###.#.#',
    '#############'
  ];
  const origin = [1, 6];
  const mammoth = [11, 1];
  const width = 832;
  const height = 432;
  const cellW = width / maze[0].length;
  const cellH = height / maze.length;
  const commands = {up: [0,-1], left: [-1,0], down: [0,1], right: [1,0]};
  const keys = {ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right',ц:'up',ф:'left',ы:'down',в:'right'};
  const explorers = new Map();
  let cave, scene, interval, routeTimer, mountedId, link, partnerAt, restoreFocus, sending = false;

  const progress = () => window.IceExpeditionsProgress;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const pairReady = pair => pair && ['won','thawing'].includes(pair.status);
  const floor = (x,y) => Boolean(maze[y]?.[x] && maze[y][x] !== '#');
  const spotlight = (pair,x,y) => pair.found?.[progress().profileId] || Math.hypot(mammoth[0]-x,mammoth[1]-y)<4.4;
  const point = ([x,y]) => [(x+.5)*cellW,(y+.5)*cellH];
  const explorer = id => {
    if (!explorers.has(id)) explorers.set(id, {at:[...origin],steps:[],note:'',clue:false,sceneSeen:false});
    return explorers.get(id);
  };

  function ellipse(c,x,y,rx,ry,fill,edge,width=1) {
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2); c.fillStyle=fill; c.fill();
    if (edge) {c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
  }

  function shape(c,fill,vertices,edge,width=1) {
    c.beginPath(); c.moveTo(...vertices[0]);
    for (const vertex of vertices.slice(1)) c.lineTo(...vertex);
    c.closePath(); c.fillStyle=fill; c.fill();
    if (edge) {c.lineJoin='round';c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
  }

  function glow(c,x,y,size,color) {
    const light=c.createRadialGradient(x,y,0,x,y,size);
    light.addColorStop(0,color);light.addColorStop(1,'#0000');
    c.fillStyle=light;c.fillRect(x-size,y-size,size*2,size*2);
  }

  function crystal(c,x,y,size,amber=false) {
    c.save(); c.translate(x,y); c.scale(size,size);
    const core=amber?'#eebb6f':'#a7f2fe';
    shape(c,core,[[0,-25],[13,-4],[7,10],[-8,10],[-12,-6]],amber?'#c88050':'#36749b',2);
    shape(c,amber?'#fff0c0':'#e5ffff',[[0,-25],[1,8],[-12,-6]]);
    shape(c,amber?'#b46a43':'#559bbb',[[0,-25],[13,-4],[7,10],[1,8]]);
    c.restore();
  }

  function verity(c,x,y,size,bearded=false,friend=false) {
    c.save(); c.translate(x,y);c.scale(size,size);
    const light=c.createLinearGradient(-7,-17,8,19);
    light.addColorStop(0,bearded?'#f0f9f8':friend?'#aaf4ff':'#fff696');
    light.addColorStop(1,bearded?'#a2ccd3':friend?'#459fc9':'#f3bb52');
    ellipse(c,0,16,19,6,'#08122599');
    ellipse(c,0,-1,18,18,light,'#142d43',2.4);
    if (bearded) {
      shape(c,'#997760',[[-16,-12],[-12,-22],[5,-24],[15,-14],[17,-9],[6,-13],[-5,-11],[-12,-7]],'#483b44',1.5);
      shape(c,'#dff4ee',[[-16,4],[-6,10],[0,7],[7,10],[15,5],[12,17],[2,26],[-8,19]],'#739bab',1.8);
      shape(c,'#83deed',[[17,11],[21,12],[30,-5],[27,-10],[21,0]],'#276689',1.4);
    }
    ellipse(c,-6,-3,2,3.8,'#12263a'); ellipse(c,6,-3,2,3.8,'#12263a');
    c.strokeStyle='#233249';c.lineWidth=1.8;c.lineCap='round';c.beginPath();c.moveTo(-8,4);c.quadraticCurveTo(0,13,8,4);c.stroke();
    c.restore();
  }

  function drawMammoth(c,x,y,size) {
    c.save();c.translate(x,y);c.scale(size,size);
    ellipse(c,3,13,90,20,'#0812269c');
    const fur=c.createLinearGradient(0,-95,0,31);
    fur.addColorStop(0,'#e1f7ff');fur.addColorStop(.58,'#8dc6dd');fur.addColorStop(1,'#477b9a');
    const edge='#2a5777';
    shape(c,'#537f9a',[[-55,-4],[-18,-9],[-21,29],[-56,35]],edge,3);
    shape(c,'#729eb6',[[26,-8],[56,-5],[67,34],[32,37]],edge,3);
    c.fillStyle=fur;c.beginPath();c.moveTo(-73,-10);c.bezierCurveTo(-92,-48,-63,-86,-19,-83);c.bezierCurveTo(30,-100,73,-75,80,-43);c.lineTo(72,-3);c.quadraticCurveTo(17,21,-73,-10);c.fill();c.strokeStyle=edge;c.lineWidth=3.5;c.stroke();
    ellipse(c,42,-39,33,38,'#87bad6',edge,2.4);
    ellipse(c,55,-43,26,29,fur,edge,2.5);
    shape(c,'#c6e8f4',[[53,-64],[71,-62],[86,-47],[81,-31],[64,-38],[50,-33]],edge,2);
    c.fillStyle='#85b8d2';c.beginPath();c.moveTo(72,-33);c.quadraticCurveTo(96,-23,86,3);c.quadraticCurveTo(83,18,102,18);c.bezierCurveTo(88,35,67,16,70,-3);c.lineTo(61,-27);c.fill();c.stroke();
    c.fillStyle='#fff4d5';c.beginPath();c.moveTo(64,-28);c.quadraticCurveTo(84,-12,110,-32);c.quadraticCurveTo(106,-9,80,-6);c.quadraticCurveTo(63,-8,56,-23);c.closePath();c.fill();c.strokeStyle='#6791ad';c.lineWidth=2;c.stroke();
    ellipse(c,67,-49,3.3,5,'#132f46');
    for (const [px,py,span] of [[-60,-46,17],[-31,-58,22],[-7,-61,13],[25,-59,18],[-58,-12,14],[-27,-10,19],[15,-9,16]]) {
      shape(c,'#bdf3fd99',[[px-6,py],[px+7,py-2],[px+2,py+span]],'#d5faff80');
    }
    c.restore();
  }

  function chamber(c) {
    const depth=c.createLinearGradient(0,0,width,height);
    depth.addColorStop(0,'#0b172a');depth.addColorStop(.57,'#142f49');depth.addColorStop(1,'#0c182b');
    c.fillStyle=depth;c.fillRect(0,0,width,height);
    glow(c,652,89,260,'#4fc3e273');glow(c,254,293,171,'#e5af7157');
    shape(c,'#264d665d',[[0,14],[245,49],[488,16],[691,52],[832,0],[832,160],[696,124],[632,52],[485,74],[362,123],[176,114],[0,157]]);
    shape(c,'#234a6059',[[0,432],[0,233],[141,361],[295,379],[444,421],[611,377],[698,331],[832,323],[832,432]]);
    for (let col=0;col<13;col++) {
      const x=col*69-2;
      const length=23+(col*43)%59;
      shape(c,col%2?'#37657a83':'#294c638a',[[x,0],[x+42,0],[x+19,length],[x+12,length/2]]);
    }
  }

  function drawWalk(canvas,pair,at) {
    const c=canvas.getContext('2d');
    if (!c) return;
    chamber(c);
    const [px,py]=point(at);
    for (let y=0;y<maze.length;y++) {
      for (let x=0;x<maze[y].length;x++) {
        const [cx,cy]=point([x,y]);
        if (floor(x,y)) {
          c.fillStyle=(x+y)%2?'#286179aa':'#275970aa';
          c.fillRect(x*cellW,y*cellH,cellW,cellH);
          c.strokeStyle='#8bd2da2a';c.lineWidth=1;
          c.beginPath();c.moveTo(cx-21,cy-16);c.lineTo(cx+7,cy-21);c.lineTo(cx+23,cy-12);c.stroke();
          if ((x+2*y)%3===0) ellipse(c,cx+8,cy+4,3,2,'#d8ad7190');
          if (maze[y][x]==='A') {glow(c,cx,cy,34,'#f3b96ea8');crystal(c,cx,cy,1,true);}
        } else if ((x*9+y*7)%4===1) {
          crystal(c,cx+13,cy+7,.62);
          crystal(c,cx-3,cy+9,.34);
        }
      }
    }
    if (spotlight(pair,...at)) {
      const [mx,my]=point(mammoth);
      glow(c,mx-8,my-8,125,'#70d9ee7e');
      drawMammoth(c,mx-51,my+18,.91);
      verity(c,mx+30,my+47,.68,true);
    }
    if (partnerAt) {
      const [x,y]=point(partnerAt);
      const overlapped=x===px&&y===py;
      const offset=overlapped?14:0;
      verity(c,x+offset,y+offset,.73,false,pair.members[0]===progress().profileId);
      if (!overlapped) mapLabel(c,'Напарник',x,y);
    }
    glow(c,px,py,125,'#ffd99156');
    verity(c,px,py,.82,false,pair.members[0]!==progress().profileId);
    mapLabel(c,'Ты',px,py);
  }

  function mapLabel(c,label,x,y) {
    c.font='800 16px system-ui';c.textAlign='center';
    c.lineWidth=3;c.strokeStyle='#101e30';c.strokeText(label,x,y-26);
    c.fillStyle='#fff4d7';c.fillText(label,x,y-26);
  }

  function drawScene(canvas,step) {
    const c=canvas.getContext('2d');
    if (!c) return;
    chamber(c);
    if (step === 0) {
      glow(c,428,239,210,'#a8f4ff8a');glow(c,433,350,189,'#eab3686a');
      shape(c,'#789cb4',[[331,360],[308,244],[348,139],[423,108],[486,134],[538,245],[531,360]],'#406b87',5);
      shape(c,'#16354c',[[371,352],[350,251],[375,169],[423,148],[464,169],[500,239],[493,353]],'#bfe9f3',3);
      shape(c,'#82abbf8c',[[425,153],[406,213],[423,235],[407,274],[421,301],[414,347],[430,334],[441,293],[428,273],[452,239],[428,211],[439,157]]);
      for (const [x,y,s] of [[284,328,1.4],[552,328,1.15],[583,333,.7],[253,346,.6]]) crystal(c,x,y,s,true);
      verity(c,353,340,1.45);verity(c,480,341,1.3,false,true);
    } else {
      glow(c,540,236,215,'#70d5ec83');glow(c,311,325,150,'#efad6559');
      for (const [x,y,s] of [[288,344,1.65],[683,305,1.3],[668,322,.8],[219,348,.85],[715,331,.65]]) crystal(c,x,y,s,x<320);
      shape(c,'#38667da3',[[413,323],[435,196],[511,150],[599,177],[649,318],[578,347],[473,343]],'#7eb3c078',4);
      c.save();c.globalAlpha=.46;drawMammoth(c,520,271,1.58);c.restore();
      shape(c,'#719db078',[[413,323],[535,281],[649,318],[578,347],[473,343]],'#b2eafa7d',2);
      shape(c,'#a8e7f349',[[435,196],[511,150],[558,164],[509,185],[477,238],[449,292]]);
      verity(c,363,350,1.13,false,true);verity(c,311,354,1.27);
    }
  }

  function describeTime(readyAt) {
    const seconds=Math.max(0,Math.ceil((readyAt-Date.now())/1000));
    const hours=Math.floor(seconds/3600);
    const minutes=Math.floor((seconds%3600)/60);
    const remainder=seconds%60;
    return `${hours} ч ${minutes} мин ${remainder} с`;
  }

  function controls(state) {
    const P=progress();
    const {pair,amber} = state;
    if (!pairReady(pair)) return '';
    const me=P.profileId, partner=pair.members.find(id=>id!==me);
    const cost=P.THAW_COST || 30;
    if (pair.claimed?.[me]) return '<p class="ice-cave-earned"><strong>Ancient Mamontity у тебя в коллекции.</strong><br>Экипируй его перед боем и поставь возле длинного участка дороги.</p>';
    if (pair.readyAt) {
      const waiting=pair.readyAt>Date.now();
      return `<p class="ice-cave-timer">${waiting?'До пробуждения осталось <strong>'+describeTime(pair.readyAt)+'</strong>. Таймер идёт, пока игра закрыта.':'Лёд растаял. Можно забрать <strong>Ancient Mamontity · Relic</strong>.'}</p>`+
        (waiting?'':`<button type="button" class="winter-action" data-ice-cave="claim" ${sending?'disabled':''}>Забрать Ancient Mamontity</button>`);
    }
    if (!pair.found?.[me]) {
      const {at}=explorer(pair.id);
      const atMammoth=at[0]===mammoth[0] && at[1]===mammoth[1];
      return '<p>Осмотри мамонта, чтобы открыть разморозку.</p>'+(atMammoth?
        `<button type="button" class="winter-action" data-ice-cave="discover" ${sending?'disabled':''}>Осмотреть мамонта</button>`:'');
    }
    if (!pair.found?.[partner]) return '<p>Мамонт найден. Другу тоже нужно дойти до него и осмотреть лёд.</p>';
    const mine=!!pair.funded?.[me], theirs=!!pair.funded?.[partner];
    return `<p><strong>Разморозка · ${cost} + ${cost} янтаря</strong><br>Вы с другом вносите по ${cost} янтаря. Через 10 реальных часов каждый сможет забрать Relic.</p>`+
      `<p class="ice-cave-shares">Ты · ${mine?cost:'0'} из ${cost} <span>Друг · ${theirs?cost:'0'} из ${cost}</span></p>`+
      (!mine?`<button type="button" class="winter-action" data-ice-cave="fund" ${amber<cost || sending?'disabled':''}>Внести ${cost} янтаря</button>`+
        (amber<cost?`<p>Не хватает ${cost-amber} янтаря. Заработай его в экспедициях.</p>`:''):
        `<p>Твой янтарь внесён. Таймер начнётся, когда друг внесёт свой.</p>`+
        `<button type="button" data-ice-cave="refund" ${sending?'disabled':''}>Забрать свой вклад</button>`);
  }

  function render(state) {
    if (!pairReady(state.pair)) return '';
    const {pair}=state;
    const found=!!pair.found?.[progress().profileId];
    const position=explorer(pair.id);
    return `<section id="winter-ice-cave" class="ice-cave" aria-labelledby="ice-cave-title">`+
      `<header><div><p class="ice-cave-kicker">Совместный финал</p><h3 id="ice-cave-title">Пещера подо льдом</h3></div>`+
      `<button type="button" data-ice-cave="scene">Смотреть катсцену</button></header>`+
      `<p class="ice-cave-task">${found?'В центре зала — древний Верити и мамонт, скованный льдом.':'Пройди по пещере. Янтарные следы ведут к мамонту.'}</p>`+
      `<div class="ice-cave-play"><canvas width="${width}" height="${height}" tabindex="0" aria-label="Карта ледяной пещеры" aria-describedby="ice-cave-directions"></canvas>`+
      `<div class="ice-cave-tools"><p id="ice-cave-directions">${found?'Мамонт найден. Можно осмотреть пещеру ещё раз.':'Свайпни по карте, нажми на дорожку или используй стрелки.'}</p>`+
      `<div class="ice-cave-dpad" aria-label="Движение исследователя" role="group">`+
      `<button type="button" data-ice-cave="up" aria-label="Шаг вверх">↑</button><button type="button" data-ice-cave="left" aria-label="Шаг влево">←</button>`+
      `<button type="button" data-ice-cave="down" aria-label="Шаг вниз">↓</button><button type="button" data-ice-cave="right" aria-label="Шаг вправо">→</button></div></div></div>`+
      `<p id="ice-cave-status" class="ice-cave-status" role="status" tabindex="-1">${escape(position.note)}</p><div class="ice-cave-actions">${controls(state)}</div></section>`;
  }

  function sceneSeen(pairId) {
    if (explorer(pairId).sceneSeen) return true;
    try {return sessionStorage.getItem('svtd-cave-scene:'+progress().profileId+':'+pairId)==='1';} catch {return false;}
  }

  function openScene(onlyOnce=false) {
    const state=progress().state();
    if (!cave?.isConnected || !pairReady(state.pair) || (onlyOnce && sceneSeen(state.pair.id))) return;
    if (scene?.open) return;
    explorer(state.pair.id).sceneSeen=true;
    try {sessionStorage.setItem('svtd-cave-scene:'+progress().profileId+':'+state.pair.id,'1');} catch {}
    const dialog=document.createElement('dialog');
    scene=dialog;
    dialog.id='ice-cave-story';dialog.setAttribute('aria-labelledby','ice-cave-story-title');
    dialog.innerHTML=`<canvas width="${width}" height="${height}" aria-hidden="true"></canvas>`+
      '<div class="ice-cave-story-copy"><p data-ice-scene-step></p><h3 id="ice-cave-story-title"></h3><p data-ice-scene-line></p>'+
      '<div><button type="button" data-ice-scene="skip">Пропустить катсцену</button><button type="button" data-ice-scene="next" autofocus></button></div></div>';
    const scenes = [
      ['Разлом под ареной','Тирекс падает. По льду расходится трещина, и под полем открывается старый проход. Админити зовёт вас осмотреть пещеру.'],
      ['Двое у ледяных ворот','Из глубины виден янтарный свет. На стенах — следы огромных бивней. Идите по отметкам и посмотрите, кого сохранил лёд.']
    ];
    let step=0;
    const button=dialog.querySelector('[data-ice-scene="next"]');
    const draw=()=>{
      dialog.querySelector('[data-ice-scene-step]').textContent='Сцена '+(step+1)+' из 2';
      dialog.querySelector('h3').textContent=scenes[step][0];
      dialog.querySelector('[data-ice-scene-line]').textContent=scenes[step][1];
      button.textContent=step?'Войти в пещеру':'Дальше';
      drawScene(dialog.querySelector('canvas'),step);
    };
    button.onclick=()=>{ if (step===1) dialog.close();else {step++;draw();} };
    dialog.querySelector('[data-ice-scene="skip"]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if (scene===dialog) scene=null;
      cave?.querySelector('canvas')?.focus({preventScroll:true});
    },{once:true});
    document.body.append(dialog);draw();dialog.showModal();
  }

  function announce(pairId,note) {
    explorer(pairId).note=note;
    if (mountedId===pairId) cave?.querySelector('#ice-cave-status')?.replaceChildren(note);
  }

  function refreshActions() {
    if (!cave?.isConnected) return;
    const state=progress().state();
    if (state.pair?.id!==mountedId) return;
    cave.querySelector('.ice-cave-actions').innerHTML=controls(state);
  }

  async function action(name,pairId) {
    if (sending) return;
    const P=progress();
    const method={discover:'discover',fund:'startThaw',claim:'claim',refund:'cancelFunding'}[name];
    if (!method) return;
    sending=true;
    refreshActions();
    try {
      const result=await P[method]();
      const fallback={discover:'Ты нашёл древнего мамонта.',fund:'Твой янтарь внесён.',claim:'Ancient Mamontity теперь в коллекции.',refund:'Твой янтарь возвращён.'};
      announce(pairId,result?.message || (result?.ok?fallback[name]:'Не получилось. Попробуй ещё раз.'));
    } catch {announce(pairId,'Не удалось сохранить. Попробуй ещё раз.');}
    finally {sending=false;refreshActions();}
  }

  function move(dx,dy) {
    if (!cave?.isConnected) return false;
    const state=progress().state();
    if (state.pair?.id!==mountedId) return false;
    const local=explorer(mountedId);
    const [x,y]=local.at;
    const tile=[x+dx,y+dy];
    if (!floor(...tile)) return false;
    local.at=tile;
    if (maze[tile[1]][tile[0]]==='A' && !local.clue) {
      local.clue=true;
      announce(mountedId,'На янтаре отпечаток бивня. След уходит к дальнему залу.');
    }
    drawWalk(cave.querySelector('canvas'),state.pair,local.at);
    link?.postMessage({sender:progress().profileId,at:local.at});
    if (tile[0]===mammoth[0] && tile[1]===mammoth[1] && !state.pair.found?.[progress().profileId]) {
      announce(mountedId,'Подо льдом виден древний мамонт. Рядом — Верити в меховой накидке.');
      void action('discover',mountedId);
    }
    return true;
  }

  function route(from,to) {
    const queue=[{at:from,path:[]}], visited=new Set([from.join(',')]);
    for (const item of queue) {
      if (item.at[0]===to[0] && item.at[1]===to[1]) return item.path;
      for (const step of Object.values(commands)) {
        const at=[item.at[0]+step[0],item.at[1]+step[1]], id=at.join(',');
        if (!floor(...at) || visited.has(id)) continue;
        visited.add(id);queue.push({at,path:[...item.path,step]});
      }
    }
    return [];
  }

  function goto(canvas,e) {
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*width/rect.width/cellW);
    const y=Math.floor((e.clientY-rect.top)*height/rect.height/cellH);
    if (!floor(x,y)) return;
    const local=explorer(mountedId);
    local.steps=route(local.at,[x,y]);
    clearTimeout(routeTimer);followPath(mountedId);
  }

  function followPath(pairId) {
    if (mountedId!==pairId) return;
    const local=explorer(pairId);
    const step=local.steps.shift();
    if (step && move(...step) && local.steps.length) routeTimer=setTimeout(()=>followPath(pairId),94);
    else local.steps.length=0;
  }

  function dispose() {
    clearInterval(interval);clearTimeout(routeTimer);
    const active=document.activeElement;
    if (cave?.contains(active)) restoreFocus={id:mountedId,control:active.dataset.iceCave};
    const previous=link, previousPair=mountedId;
    cave=null;mountedId=null;
    queueMicrotask(()=>{
      if (previousPair && previousPair!==mountedId) explorer(previousPair).steps.length=0;
      if (!mountedId&&previous&&previous===link) closeLink();
    });
  }

  function closeLink() {
    if (!link) return;
    link.postMessage({sender:progress().profileId,leave:true});
    link.close();link=null;partnerAt=null;
  }

  function connect(pair) {
    if (!window.BroadcastChannel) return;
    const name='svtd-ice-cave:'+pair.id;
    if (link?.name===name) return;
    closeLink();
    const me=progress().profileId;
    const other=pair.members.find(id=>id!==me);
    link=new BroadcastChannel(name);
    link.onmessage=event=>{
      const data=event.data;
      if (mountedId!==pair.id || data?.sender!==other || !cave?.isConnected) return;
      if (data.leave) partnerAt=null;
      else if (Array.isArray(data.at) && data.at.length===2 && data.at.every(Number.isInteger) && floor(...data.at)) partnerAt=data.at;
      else return;
      const {at}=explorer(pair.id);
      if (data.hello) link.postMessage({sender:me,at});
      drawWalk(cave.querySelector('canvas'),progress().state().pair,at);
    };
    link.postMessage({sender:me,at:explorer(pair.id).at,hello:true});
  }

  function mount(container) {
    dispose();
    const state=progress()?.state();
    cave=container?.querySelector('#winter-ice-cave');
    if (!cave || !pairReady(state?.pair)) {restoreFocus=null;return;}
    mountedId=state.pair.id;
    const canvas=cave.querySelector('canvas');
    const local=explorer(mountedId);
    if (state.pair.found?.[progress().profileId] && local.at[0]===origin[0] && local.at[1]===origin[1]) local.at=[...mammoth];
    connect(state.pair);
    drawWalk(canvas,state.pair,local.at);
    if (restoreFocus?.id===mountedId) {
      const {control}=restoreFocus;
      const match=control&&cave.querySelector(`[data-ice-cave="${control}"]:not(:disabled)`);
      (match||canvas).focus({preventScroll:true});
    }
    restoreFocus=null;
    if (local.steps.length) routeTimer=setTimeout(()=>followPath(state.pair.id),94);
    const step=name=>{clearTimeout(routeTimer);local.steps.length=0;return move(...commands[name]);};
    let pointer;
    canvas.onpointerdown=e=>{pointer={x:e.clientX,y:e.clientY};};
    canvas.onpointercancel=()=>{pointer=null;};
    canvas.onpointerup=e=>{
      if (!pointer) return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      pointer=null;
      if (Math.max(Math.abs(dx),Math.abs(dy))>=20) {
        step(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'));
      } else goto(canvas,e);
    };
    cave.onclick=e=>{
      const button=e.target.closest('button[data-ice-cave]');
      const command=button?.dataset.iceCave;
      if (!command || button.disabled) return;
      if (command==='scene') openScene();
      else if (Object.hasOwn(commands,command)) step(command);
      else void action(command,mountedId);
    };
    cave.onkeydown=e=>{
      const command=keys[e.key.toLowerCase()]||keys[e.key];
      if (!command || e.altKey || e.ctrlKey || e.metaKey || scene?.open) return;
      e.preventDefault();e.stopPropagation();step(command);
    };
    if (state.pair.readyAt>Date.now() && !state.pair.claimed?.[progress().profileId]) {
      interval=setInterval(()=>{
        const remaining=cave?.querySelector('.ice-cave-timer strong');
        if (!remaining) return;
        if (state.pair.readyAt>Date.now()) remaining.textContent=describeTime(state.pair.readyAt);
        else {clearInterval(interval);refreshActions();}
      },1000);
    }
  }

  window.addEventListener('pagehide',closeLink);
  window.IceExpeditionCave={render,mount,openScene,dispose};
})();

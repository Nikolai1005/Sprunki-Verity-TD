(() => {
  'use strict';

  const WIDTH = 900;
  const HEIGHT = 420;
  const LANES = [245, 450, 655];
  const CATCH_SECONDS = 21;
  const CATCH_Y = 337;
  const GIFT_TARGET = 5;
  const RUNES = [
    {name:'Звезда', glyph:'✦', color:'#ffe18e'},
    {name:'Снежинка', glyph:'❄', color:'#9ae9ff'},
    {name:'Луна', glyph:'☾', color:'#d3b6ff'}
  ];
  const CUES = {
    welcome: ['У пульта DJ Админити', '«Хранители, слышите меня? Изо льда мы достали золотую звезду. До ёлки её нужно донести тёплой. Включайте музыку, проверяем огни!»'],
    gifts: ['Дождь подарков', '«Снегопад разметал подарки по озеру! Вставайте на дорожку под коробкой и ловите. В пяти коробках хватит огоньков для звезды».'],
    cave: ['Руны подо льдом', '«Видите свет под озером? Спускайтесь в пещеру. Повторите узор из четырёх рун, чтобы согреть звезду».'],
    finale: ['Звезда на верхушке', '«Получилось, хранители! Несите звезду на площадь. Последний огонь зажжём у ёлки».']
  };
  const FINALE = [
    ['Звезда набрала силу', 'Админити поднимает звезду над ёлкой. Гирлянды зажигаются от нижних ветвей до самой верхушки.'],
    ['Верития зажигает огни', 'Над замёрзшим озером вспыхивает тихий салют. «Эти огни зажгли вы», — говорит Админити.'],
    ['До новой встречи', '«Спасибо, что пришли. Пусть у каждого в Веритии будет место у праздничной ёлки!»']
  ];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const snowfall = Array.from({length:48}, (_,i) => ({
    x:(i*113.37)%WIDTH, y:(i*61.73)%HEIGHT, r:1+i%4*.64, speed:13+(i%5)*8
  }));
  const palette = [['#d25778','#ffe2a4'], ['#69d1dd','#f2feff'], ['#9a82e8','#ead5ff'], ['#ffc168','#faedcf']];

  let dialog, canvas, context, body, score, notice, previousFocus, skyCanvas;
  let remainingTime, giftsCaught;
  let frame = 0, lastFrame = 0, time = 0, mode = 'stage', game = null, cave = null, finale = 0;
  let qualified = false, rewardBusy = false;
  let audio = null, musicToggle;
  let programme, programmeCue, programmeTime, rehearsalButton, hostMessage, brand;
  let opening = null, clockTimer = 0, hostTimer = 0, rehearsalOffset = null;
  let activeProfile = null, qualificationSave = null, hostFireworkAt = null;


  function rect(c,x,y,w,h,r,fill) {
    c.fillStyle=fill;
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,r);
    else c.rect(x,y,w,h);
    c.fill();
  }

  function circle(c,x,y,r,fill) {
    c.fillStyle=fill;
    c.beginPath();
    c.arc(x,y,r,0,Math.PI*2);
    c.fill();
  }

  function polygon(c,points,fill) {
    c.fillStyle=fill;
    c.beginPath();
    points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath();
    c.fill();
  }

  function gradient(c,x1,y1,x2,y2,stops) {
    const paint = c.createLinearGradient(x1,y1,x2,y2);
    stops.forEach(([pos,color])=>paint.addColorStop(pos,color));
    return paint;
  }

  function star(c,x,y,r,fill) {
    const points=Array.from({length:8},(_,i)=>{
      const angle=i*Math.PI/4-Math.PI/2, size=i%2 ? r*.24 : r;
      return [x+Math.cos(angle)*size,y+Math.sin(angle)*size];
    });
    polygon(c,points,fill);
  }

  function pines(c,y,color) {
    for(let i=0;i<15;i++){
      const x=22+i*63, s=34+(i*31)%51;
      polygon(c,[[x,y-s],[x-s*.36,y-s*.18],[x-s*.73,y],[x+s*.73,y],[x+s*.36,y-s*.18]],color);
    }
  }

  function drawSky(c) {
    c.fillStyle=gradient(c,0,0,0,HEIGHT,[[0,'#071328'],[.61,'#233355'],[1,'#5781a0']]);
    c.fillRect(0,0,WIDTH,HEIGHT);
    const glow=c.createRadialGradient(450,65,12,450,65,480);
    glow.addColorStop(0,'#528b9e6d');glow.addColorStop(1,'#528b9e00');
    c.fillStyle=glow;c.fillRect(0,0,WIDTH,HEIGHT);
    for(let i=0;i<39;i++){
      circle(c,(i*81.91+21)%WIDTH,16+(i*43.19)%173,1+i%3*.4,i%4===0?'#c6e9f9':'#7795b4');
    }
    c.save();
    c.translate(450,93);c.rotate(-.08);
    c.fillStyle=gradient(c,0,-42,0,39,[[0,'#7effd3aa'],[.55,'#50a8be44'],[1,'#6fb4e900']]);
    c.beginPath();c.moveTo(-475,35);c.bezierCurveTo(-266,-100,-10,-68,173,-13);
    c.bezierCurveTo(260,15,358,17,484,-33);c.lineTo(484,15);
    c.bezierCurveTo(395,50,270,54,160,23);c.bezierCurveTo(-31,-34,-226,-54,-475,73);c.fill();
    c.restore();
    circle(c,757,74,26,'#deefff');
    circle(c,766,63,24,'#1f3854');
    polygon(c,[[0,255],[157,125],[227,192],[312,102],[479,255],[565,206],[661,133],[790,236],[900,178],[900,420],[0,420]],'#2c4c6b');
    polygon(c,[[76,192],[157,125],[223,189],[184,177],[171,163],[144,177],[124,161]],'#87a7bd');
    polygon(c,[[240,179],[312,102],[416,201],[365,177],[330,161],[295,164],[276,148]],'#adc3ce');
    polygon(c,[[596,185],[661,133],[728,187],[674,172],[650,172],[644,160]],'#96b5c7');
    pines(c,277,'#1b3852');pines(c,302,'#142e47');
    polygon(c,[[0,278],[167,295],[359,270],[534,274],[712,293],[900,272],[900,420],[0,420]],
      gradient(c,0,270,0,HEIGHT,[[0,'#78a2be'],[1,'#2c5778']]));
    polygon(c,[[45,355],[421,280],[778,348],[697,420],[155,420]],'#7eaec2af');
    c.strokeStyle='#bed8e454';c.lineWidth=2;
    for(let i=0;i<6;i++){
      c.beginPath();c.moveTo(172+i*42,383+i*4);c.lineTo(334+i*59,339+i*6);c.stroke();
    }
  }

  function sky(c) {
    c.drawImage(skyCanvas,0,0);
  }

  function speaker(c,x,y) {
    rect(c,x,y,63,88,9,'#101e31');rect(c,x+5,y+5,53,77,6,'#233d57');
    circle(c,x+31,y+25,13,'#101d31');circle(c,x+31,y+25,6,'#738da7');
    circle(c,x+31,y+58,19,'#111f33');circle(c,x+31,y+58,10,'#495d83');
    circle(c,x+31,y+58,4,'#7de9ff');
  }

  function adminity(c,x,y,scale,bob=0) {
    c.save();c.translate(x,y+bob);c.scale(scale,scale);
    circle(c,0,2,46,'#241b39');circle(c,0,0,43,
      gradient(c,-30,-35,28,39,[[0,'#ffe3a0'],[1,'#efa452']]));
    circle(c,-26,11,7,'#f2a779');circle(c,26,11,7,'#f2a779');
    circle(c,-13,-6,4.2,'#271d37');circle(c,13,-6,4.2,'#271d37');
    c.strokeStyle='#4a2b34';c.lineWidth=3;c.lineCap='round';
    c.beginPath();c.moveTo(-12,8);c.quadraticCurveTo(0,24,12,8);c.stroke();
    c.strokeStyle='#4d2942';c.lineWidth=8;
    c.beginPath();c.arc(0,-1,44,Math.PI,Math.PI*2);c.stroke();
    rect(c,-50,-9,13,24,4,'#6ff2ef');rect(c,37,-9,13,24,4,'#6ff2ef');
    polygon(c,[[-43,-38],[-27,-65],[26,-65],[43,-38],[30,-32],[-30,-32]],'#6e2b51');
    polygon(c,[[-37,-41],[-24,-60],[22,-60],[36,-42]],'#d0586a');
    polygon(c,[[-34,-42],[-29,-50],[30,-50],[36,-42]],'#ffcc85');
    polygon(c,[[0,-59],[12,-47],[0,-35],[-12,-47]],'#75374b');
    polygon(c,[[0,-56],[9,-47],[0,-38],[-9,-47]],'#fff0b2');
    c.font='900 12px system-ui';c.fillStyle='#75374b';c.textAlign='center';c.textBaseline='middle';
    c.fillText('A',0,-46);
    c.restore();
  }

  function tree(c,x,y,size,lights) {
    c.save();c.translate(x,y);c.scale(size,size);
    rect(c,-5,-8,10,21,3,'#694559');
    polygon(c,[[0,-142],[-26,-96],[-18,-95],[-42,-56],[-30,-56],[-54,-16],[54,-16],[30,-56],[42,-56],[18,-95],[26,-96]],'#133b42');
    polygon(c,[[0,-139],[-14,-115],[10,-111],[22,-96],[28,-98]],'#71a7a1');
    polygon(c,[[-20,-79],[-41,-56],[-18,-64],[9,-63],[34,-59],[21,-73]],'#487e82');
    polygon(c,[[-28,-46],[-53,-16],[-29,-23],[9,-24],[52,-16],[35,-34]],'#477b80');
    if(lights){
      c.strokeStyle='#edcac5';c.lineWidth=1.6;
      c.beginPath();c.moveTo(-20,-94);c.quadraticCurveTo(0,-75,27,-83);c.moveTo(-37,-60);c.quadraticCurveTo(1,-31,39,-42);c.stroke();
      for(let i=0;i<17;i++){
        const by=-116+i*5.35, bx=Math.sin(i*2.4)*(by+128)*.37;
        circle(c,bx,by,3.4,['#ffb574','#9af6e0','#ee8d9d'][i%3]);
      }
      star(c,0,-147,11,'#ffe5a2');
    }
    c.restore();
  }

  function gift(c,x,y,index,size=1) {
    const [paper,ribbon]=palette[index%palette.length];
    c.save();c.translate(x,y);c.scale(size,size);
    rect(c,-19,-22,38,31,4,paper);rect(c,-22,-24,44,8,3,paper);
    rect(c,-3,-25,6,34,1,ribbon);
    c.strokeStyle=ribbon;c.lineWidth=2.5;
    c.beginPath();c.moveTo(0,-24);c.bezierCurveTo(-19,-20,-14,-37,-1,-25);
    c.bezierCurveTo(8,-39,16,-28,0,-24);c.stroke();
    c.restore();
  }

  function fireworks(c,age,subtle=false) {
    for(let i=0;i<3;i++){
      const step=motion.matches ? .68 : ((age+i*.61)%2.45)/2.45;
      if(step<.16)continue;
      const power=(step-.16)/.84, x=[160,680,806][i], y=[110,101,176][i];
      c.globalAlpha=(1-power)*(subtle ? .26 : .88);
      for(let ray=0;ray<14;ray++){
        const a=ray*Math.PI/7+i, radius=24+power*66;
        circle(c,x+Math.cos(a)*radius,y+Math.sin(a)*radius*.71,2.5-power,['#ffd680','#68edce','#f4a6e8'][i]);
      }
    }
    c.globalAlpha=1;
  }

  function snow(c,age) {
    for(const flake of snowfall){
      const drift=motion.matches ? 0 : age*flake.speed;
      const dx=motion.matches ? 0 : Math.sin(age*.8+flake.y)*9;
      circle(c,(flake.x+dx+WIDTH)%WIDTH,(flake.y+drift)%HEIGHT,flake.r,'#d5f2ff92');
    }
  }

  function stage(c,age) {
    sky(c);
    const pulse=motion.matches ? .35 : .24+Math.sin(age*6.9)*.12;
    c.globalAlpha=pulse;
    polygon(c,[[316,260],[100,56],[241,37],[415,247]],'#66d9f6');
    polygon(c,[[499,254],[657,28],[808,78],[576,261]],'#f69ab9');
    c.globalAlpha=1;
    const lit=opening?.phase!=='live'||opening.cue==='finale';
    tree(c,122,316,.92,lit);tree(c,782,329,1.3,lit);
    for(let i=0;i<2;i++){
      const edge=i?900:0, direction=i?-1:1;
      c.strokeStyle='#344158';c.lineWidth=2;
      c.beginPath();c.moveTo(edge,142);
      c.quadraticCurveTo(edge+direction*155,206,edge+direction*269,155);c.stroke();
      for(let lamp=0;lamp<8;lamp++){
        const t=.08+lamp*.115, a=1-t;
        const x=edge+direction*(2*a*t*155+t*t*269), y=a*a*142+2*a*t*206+t*t*155;
        const color=['#ffd68d','#7fe3f1','#f5afcb'][lamp%3];
        circle(c,x,y+5,8,color+'28');circle(c,x,y+5,3.2,color);
      }
    }
    c.fillStyle='#132c487a';c.beginPath();c.ellipse(451,330,255,47,0,0,Math.PI*2);c.fill();
    rect(c,255,284,390,45,13,'#152941');
    rect(c,279,280,343,8,4,'#9fd6fa');
    speaker(c,279,200);speaker(c,559,200);
    const bob=motion.matches ? 0 : Math.sin(age*6.9)*3;
    adminity(c,450,207,1.22,bob);
    rect(c,365,231,171,67,10,gradient(c,365,229,535,298,[[0,'#345c77'],[1,'#1a2d44']]));
    rect(c,377,245,147,7,3,'#a8e7f9');
    circle(c,405,272,11,'#152c46');circle(c,497,272,11,'#152c46');
    for(let i=0;i<12;i++){
      const h=motion.matches?4+i%4*2:4+Math.abs(Math.sin(age*7+i*.61))*9;
      rect(c,428+i*4,280-h,2,h,1,'#f6c2b6');
    }
    for(let i=0;i<6;i++){
      const x=[185,225,245,652,697,732][i], y=351+i%2*24;
      circle(c,x,y,14+i%3*3,['#2a5668','#3b577d','#766292'][i%3]);
      rect(c,x-10,y+14,20,8,4,['#e6a77f','#a2dde4','#ebb3ca'][i%3]);
    }
    if(lit)fireworks(c,age,true);
    if(opening?.phase==='live' && opening.cue!=='gifts')return;
    for(let i=0;i<4;i++){
      const y=motion.matches ? 142+i*31 : (age*(31+i*4)+i*91)%372-12;
      gift(c,[96,182,707,813][i],y,i,.49);
    }
  }

  function catchScene(c,age) {
    sky(c);
    for(const [i,lane] of LANES.entries()){
      const selected=i===game.lane;
      rect(c,lane-62,80,124,273,15,selected?'#89cde93f':'#15335257');
      rect(c,lane-45,CATCH_Y+1,90,18,9,selected?'#c3f2ffe0':'#759eb3bb');
    }
    for(const item of game.falling)gift(c,LANES[item.lane],item.y,item.color);
    adminity(c,game.playerX,CATCH_Y+28,.59);
    rect(c,game.playerX-31,CATCH_Y+3,62,9,4,'#f9dfad');
    fireworks(c,age,true);
  }

  function caveScene(c) {
    c.fillStyle=gradient(c,0,0,0,HEIGHT,[[0,'#071c37'],[.55,'#264a64'],[1,'#102a43']]);
    c.fillRect(0,0,WIDTH,HEIGHT);
    const light=c.createRadialGradient(450,191,4,450,191,304);
    light.addColorStop(0,'#b3f1ea85');light.addColorStop(1,'#a1eafe00');
    c.fillStyle=light;c.fillRect(0,0,WIDTH,HEIGHT);
    for(let i=0;i<14;i++){
      const x=i*70-8, h=39+(i*37)%105;
      polygon(c,[[x,-2],[x+42,-2],[x+24,h],[x+9,h*.52]],i%2?'#315d76':'#416e87');
    }
    polygon(c,[[0,420],[90,231],[166,310],[230,279],[360,420],[520,407],[682,276],[759,318],[850,221],[900,420]],'#183b56');
    for(let i=0;i<4;i++){
      star(c,105+i*229,248+(i%2)*32,12,'#9af0ffbb');
    }
    for(const [i,rune] of RUNES.entries()){
      const x=262+i*188, y=209;
      rect(c,x-59,y-68,118,151,15,'#152b48');
      rect(c,x-52,y-61,104,137,12,'#264d65');
      polygon(c,[[x,y-46],[x+34,y-21],[x+29,y+31],[x,y+55],[x-29,y+30],[x-34,y-21]],'#3d7193');
      c.font='700 43px system-ui';c.fillStyle=rune.color;c.textAlign='center';c.textBaseline='middle';
      c.fillText(rune.glyph,x,y+2);
    }
  }

  function finaleScene(c,age) {
    sky(c);
    tree(c,491,374,2.13,finale>0);
    adminity(c,277,288,.96);
    if(finale===0){
      const progress=motion.matches ? 1 : Math.min(age/2.5,1);
      star(c,293+198*progress,251-190*progress,19,'#ffe5a2');
    }
    if(finale>0)fireworks(c,age);
    for(let i=0;i<3;i++)gift(c,260+i*68,365+i%2*10,i,.72);
  }

  function synth(frequency,at,duration,volume,kind='triangle',fall=null) {
    if(!audio)return;
    const osc=audio.ctx.createOscillator();
    const envelope=audio.ctx.createGain();
    osc.type=kind;osc.frequency.setValueAtTime(frequency,at);
    if(fall)osc.frequency.exponentialRampToValueAtTime(fall,at+duration);
    envelope.gain.setValueAtTime(.0001,at);
    envelope.gain.exponentialRampToValueAtTime(volume,at+.014);
    envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(envelope).connect(audio.master);
    osc.onended=()=>{osc.disconnect();envelope.disconnect()};
    osc.start(at);osc.stop(at+duration+.014);
  }

  function music() {
    if(!audio?.enabled||audio.ctx.state!=='running')return;
    const now=audio.ctx.currentTime;
    if(audio.at<now)audio.at=now+.03;
    const sequence=[74,0,81,78,76,0,81,83,74,0,78,81,85,81,0,78];
    const bass=[38,38,35,35,31,31,33,33];
    while(audio.at<now+.115){
      const i=audio.step++, beat=i%8, note=sequence[i%sequence.length], at=audio.at;
      if(note)synth(440*2**((note-69)/12),at,.151,.09,'sine');
      if(beat%2===0)synth(440*2**((bass[Math.floor(i/4)%bass.length]-69)/12),at,.155,.105);
      if(beat===0||beat===4)synth(115,at,.125,.33,'sine',42);
      if(beat===2||beat===6)synth(334,at,.05,.051,'triangle',165);
      audio.at+=60/(mode==='finale'?107:130)/2;
    }
  }

  function showMusicControl() {
    const playing=Boolean(audio?.enabled);
    musicToggle.textContent=playing?'Выключить музыку':'Включить музыку';
    musicToggle.classList.toggle('wp-music-playing',playing);
  }

  async function toggleMusic() {
    if(audio?.enabled){
      audio.enabled=false;audio.master.gain.value=0;
    }else{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio){notice.textContent='Музыка недоступна в этом браузере.';return}
      if(!audio){
        const ctx=new Audio(), master=ctx.createGain();
        master.connect(ctx.destination);
        audio={ctx,master,enabled:false,step:0,at:0};
      }
      const current=audio;
      try{await current.ctx.resume()}catch{notice.textContent='Не удалось включить музыку.';return}
      if(!dialog.open||audio!==current)return;
      audio.enabled=true;audio.master.gain.value=.64;
      audio.at=audio.ctx.currentTime+.04;
    }
    showMusicControl();
  }

  function catchTick(dt) {
    game.seconds+=dt;
    const t=game.seconds;
    const pattern=[0,2,1,0,2,1,2,0,1,0,1,2];
    while(t>=game.nextGift&&game.nextGift<CATCH_SECONDS-2.7){
      const i=game.spawned++;
      game.falling.push({lane:pattern[i%pattern.length],y:-22,color:i});
      game.nextGift+=1.03;
    }
    const target=LANES[game.lane];
    game.playerX=motion.matches?target:game.playerX+(target-game.playerX)*(1-Math.exp(-dt*14));
    for(const item of game.falling){
      item.y+=dt*138;
      if(item.y>=CATCH_Y){
        item.done=true;
        if(item.lane===game.lane){
          game.score++;
          if(audio?.enabled)synth(755,audio.ctx.currentTime,.14,.12,'sine');
        }
      }
    }
    game.falling=game.falling.filter(item=>!item.done);
    updateScore();
    if(t>=CATCH_SECONDS){
      if(game.score>=GIFT_TARGET)qualify();
      mode='result';
      show();
      body.querySelector('button')?.focus();
    }
  }

  function updateScore() {
    const timeLabel=Math.max(0,Math.ceil(CATCH_SECONDS-game.seconds))+' с';
    const giftLabel=game.score>=GIFT_TARGET?game.score+' ✓':game.score+' / '+GIFT_TARGET;
    if(remainingTime.textContent!==timeLabel)remainingTime.textContent=timeLabel;
    if(giftsCaught.textContent!==giftLabel)giftsCaught.textContent=giftLabel;
  }

  function animate(stamp) {
    if(!dialog.open)return;
    const dt=lastFrame ? Math.min(.05,(stamp-lastFrame)/1000) : 0;
    lastFrame=stamp;
    if(!document.hidden){
      time+=dt;
      if(mode==='catch')catchTick(dt);
      music();
    }
    const c=context;
    if(mode==='catch')catchScene(c,time);
    else if(mode==='cave')caveScene(c);
    else if(mode==='finale')finaleScene(c,time);
    else stage(c,time);
    if(mode!=='cave')snow(c,time);
    if(hostFireworkAt!==null){
      const age=(performance.now()-hostFireworkAt)/1000;
      if(age>=3)hostFireworkAt=null;
      else fireworks(c,age,mode==='catch');
    }
    frame=requestAnimationFrame(animate);
  }

  function button(action,label,primary=false) {
    return '<button type="button" data-party-action="'+action+'"'+(primary?' class="wp-primary"':'')+'>'+label+'</button>';
  }

  function activity(action,icon,label,detail,primary=false) {
    return '<button type="button" class="wp-activity'+(primary?' wp-primary':'')+'" data-party-action="'+action+'">'+
      '<span class="wp-activity-icon" aria-hidden="true">'+icon+'</span><span><strong>'+label+'</strong><small>'+detail+
      '</small></span><span class="wp-chevron" aria-hidden="true">›</span></button>';
  }

  function profileKey() {
    const season=window.WinterProgress;
    if(season.preview)return 'preview-'+season.profileId;
    return typeof M!=='undefined' && M.fb?.uid ? 'online-'+M.fb.uid : 'local-vtd';
  }

  function saveQualification() {
    if(!qualificationSave){
      qualificationSave=Promise.resolve().then(()=>window.WinterProgress.qualifyParty())
        .finally(()=>{qualificationSave=null});
    }
    return qualificationSave;
  }

  function qualify() {
    qualified=true;
    if(rehearsalOffset!==null || activeProfile!==profileKey())return;
    const state=window.WinterProgress.getState();
    if(state.personal?.['party-spark-ready']||state.titles?.['party-spark'])return;
    saveQualification().then(result=>{
      if(!result?.ok && dialog.open && rehearsalOffset===null){
        notice.textContent=result?.message||'Прогресс пока не сохранён. У ёлки можно попробовать ещё раз.';
      }
    }).catch(()=>{
      if(dialog.open && rehearsalOffset===null)notice.textContent='Не удалось сохранить результат. У ёлки можно попробовать ещё раз.';
    });
  }

  function available(action) {
    if(opening?.phase!=='live')return true;
    if(action==='cave')return opening.cue==='cave'||opening.cue==='finale';
    if(action==='finale')return opening.cue==='finale';
    return true;
  }

  function syncProgramme() {
    clearTimeout(clockTimer);
    const season=window.WinterProgress;
    const now=Date.now()+(rehearsalOffset??0);
    const previous=opening;
    opening=season.opening(now);
    const live=opening.phase==='live';
    if(!live && opening.phase!=='replay' && (rehearsalOffset!==null || !season.preview || season.chapter()!=='holiday')){
      dialog.close();return;
    }
    const changed=previous?.cue!==opening.cue || previous?.phase!==opening.phase;
    programme.hidden=!live;
    rehearsalButton.hidden=!live||rehearsalOffset===null;
    if(live){
      const seconds=Math.max(0,Math.ceil((opening.nextAt-now)/1000));
      const following=season.opening(opening.nextAt).cue;
      const nextName=following?CUES[following][0]:'Открытие главы';
      programmeTime.textContent=nextName+' через '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    }
    if(changed){
      const active=document.activeElement, key=active?.dataset?.partyAction;
      if(previous?.phase==='live' && !live){
        hostFireworkAt=null;hostMessage.textContent='';
        if(mode==='stage' || mode==='result'){mode='finale';finale=0;time=0;}
        notice.textContent=rehearsalOffset===null?'Открыта глава «Сердце праздника».':'Репетиция завершена.';
      }
      show();
      if(key && !active.isConnected){
        (body.querySelector('[data-party-action="'+key+'"]')||body.querySelector('button'))?.focus({preventScroll:true});
      }
    }
    if(dialog.open && (live||!season.preview && opening.phase==='replay')){
      const wait=live?1000-(now%1000):Math.min(86400000,Math.max(1,opening.nextAt-now));
      clockTimer=setTimeout(syncProgramme,wait);
    }
  }

  function announce(text,effect) {
    if(!dialog?.open || rehearsalOffset!==null || window.WinterProgress.opening().phase!=='live')return false;
    const message=String(text??'').trim().slice(0,160);
    if(!message)return false;
    if(effect==='fireworks')hostFireworkAt=performance.now();
    hostMessage.textContent='Админити в эфире · '+message;
    clearTimeout(hostTimer);
    hostTimer=setTimeout(()=>{hostMessage.textContent=''},12000);
    return true;
  }

  function show() {
    const live=opening.phase==='live';
    brand.textContent=live?'Операция «Первая звезда»':'Новогодняя вечеринка';
    if(live){
      const index=Object.keys(CUES).indexOf(opening.cue)+1;
      const label=(rehearsalOffset===null?'Прямой эфир':'Репетиция')+' · '+
        (mode==='stage'?index+' из 4':CUES[opening.cue][0]);
      if(programmeCue.textContent!==label)programmeCue.textContent=label;
    }
    score.hidden=mode!=='catch';
    const rehearsal=rehearsalOffset!==null;
    const titleOwned=!rehearsal && Boolean(window.WinterProgress?.getState?.()?.titles?.['party-spark']);
    const titleReady=qualified&&!titleOwned&&!rehearsal;
    const finaleButton=available('finale')?button('finale','Смотреть финал',true):'';
    const caveButton=available('cave')?button('cave','Открыть пещеру'):'';
    let heading, description, controls='', detail='';
    switch(mode){
      case 'catch':
        updateScore();
        heading='Поймай подарки';
        description='Выбери дорожку под подарком. Нажми кнопку, коснись поля или используй стрелки ← →.';
        controls='<div class="wp-lanes" role="group" aria-label="Дорожки">'+LANES.map((_,i)=>
          '<button type="button" data-lane="'+i+'" aria-pressed="'+(i===game.lane)+'"><span aria-hidden="true">'+
          ['←','●','→'][i]+'</span>'+['Влево','В центр','Вправо'][i]+'</button>').join('')+'</div>';
        break;
      case 'result':
        heading='Поймано подарков · '+game.score;
        description=rehearsal?'Это пробный забег.':titleReady?'Ты собрал огоньки для титула «Искра праздника». Забери его в финале у ёлки.':
          titleOwned?'Можно попробовать ещё раз.':'Для титула нужно поймать '+GIFT_TARGET+' подарков за раунд или решить загадку в пещере.';
        controls='<div class="wp-actions">'+finaleButton+button('catch','Сыграть ещё раз',!finaleButton)+caveButton+
          button('stage','К выбору занятий')+'</div>';
        break;
      case 'cave':
        heading='Ледяная пещера';
        if(cave.done){
          description=rehearsal||titleOwned?'Ты зажёг все четыре руны.':'Ты зажёг руны. Забери титул «Искра праздника» в финале у ёлки.';
          controls='<div class="wp-actions">'+finaleButton+button('stage','К выбору занятий',!finaleButton)+'</div>';
        }
        else{
          description='Начни с первой руны слева. Нажимай руны в указанном порядке. На клавиатуре используй 1, 2 и 3.';
          controls='<ol class="wp-rune-path" role="list" aria-label="Последовательность рун">'+cave.sequence.map((v,i)=>
            '<li data-rune-state="'+(i<cave.position?'done':i===cave.position?'current':'pending')+'"'+
            (i===cave.position?' aria-current="step"':'')+'><span class="wp-rune-symbol" aria-hidden="true" style="--rune:'+RUNES[v].color+'">'+
            (i<cave.position?'✓':RUNES[v].glyph)+'</span><span class="wp-rune-name">'+RUNES[v].name+'</span></li>').join('')+'</ol>'+
            '<div class="wp-puzzle" role="group" aria-label="Руны">'+RUNES.map((r,i)=>
            '<button type="button" data-party-action="rune:'+i+'" aria-keyshortcuts="'+(i+1)+'"><span aria-hidden="true" style="--rune:'+r.color+'">'+r.glyph+
            '</span>'+r.name+'<kbd aria-hidden="true">'+(i+1)+'</kbd></button>').join('')+
            '</div><div class="wp-actions wp-return">'+button('stage','К выбору занятий')+'</div>';
        }
        break;
      case 'finale':
        [heading,description]=FINALE[finale];
        detail='<p class="wp-kicker">Финал у ёлки <span>·</span> сцена '+(finale+1)+' из '+FINALE.length+'</p>';
        if(finale<FINALE.length-1){
          controls='<div class="wp-actions">'+button('next','Следующая сцена',true)+button('stage','К выбору занятий')+'</div>';
        }else{
          const rewardHint=rehearsal?'Пробный финал. Титул можно заработать на вечеринке.':titleOwned?'Титул «Искра праздника» уже получен.':titleReady?
            'Титул «Искра праздника» готов к получению.':
            'Титул пока закрыт. Чтобы открыть его, поймай '+GIFT_TARGET+' подарков за раунд или реши загадку в пещере.';
          const chapterOpen=!rehearsal && opening.phase!=='live' && window.WinterProgress.chapter()==='holiday';
          controls='<p class="wp-reward-hint">'+rewardHint+'</p><div class="wp-actions">'+
            (titleReady?button('reward','Получить титул',true):'')+
            (chapterOpen?button('chapter','Открыть «Сердце праздника»',!titleReady):'')+
            (rehearsal && opening.phase==='replay'?button('close','Завершить репетицию',true):button('stage','К выбору занятий'))+'</div>';
        }
        break;
      default:
        heading='Праздник на замёрзшем озере';
        description=titleOwned?'Титул «Искра праздника» уже получен.':
          'Поймай '+GIFT_TARGET+' подарков за раунд или реши загадку в пещере. Затем забери титул «Искра праздника» у ёлки.';
        if(opening?.phase==='live'){
          [heading,description]=CUES[opening.cue];
        }
        controls='<div class="wp-activities">'+
          activity('catch','✧',opening?.cue==='welcome'?'Попробовать ловлю подарков':'Поймать подарки',CATCH_SECONDS+' сек. · три дорожки',!opening?.cue||['welcome','gifts'].includes(opening.cue))+
          (available('cave')?activity('cave','❄','Открыть ледяную пещеру','Загадка из четырёх рун',opening?.cue==='cave'):'')+
          (available('finale')?activity('finale','✦','Смотреть финал у ёлки','Сцена с Админити и салют',opening?.cue==='finale'):'')+'</div>';
    }
    body.innerHTML=detail+'<h2 id="wp-title">'+heading+'</h2><p class="wp-description">'+description+'</p>'+controls;
  }

  function chooseLane(index) {
    if(mode!=='catch')return;
    game.lane=Math.max(0,Math.min(LANES.length-1,index));
    body.querySelectorAll('[data-lane]').forEach(button=>{
      button.setAttribute('aria-pressed',String(Number(button.dataset.lane)===game.lane));
    });
  }

  function pressRune(index) {
    if(mode!=='cave'||cave.done)return;
    const active=document.activeElement;
    if(index===cave.sequence[cave.position]){
      cave.position++;
      notice.textContent=cave.position+' из '+cave.sequence.length+' рун';
      if(cave.position===cave.sequence.length){
        cave.done=true;
        qualify();
      }
      if(audio?.enabled)synth(520+cave.position*105,audio.ctx.currentTime,.22,.11,'sine');
    }else{
      cave.position=0;notice.textContent='Попробуй ещё раз, начиная с первой руны.';
    }
    show();
    if(active?.dataset.partyAction)body.querySelector('[data-party-action="'+active.dataset.partyAction+'"]')?.focus();
    if(cave.done)body.querySelector('button')?.focus();
  }

  async function reward() {
    if(rewardBusy||!qualified||activeProfile!==profileKey()||rehearsalOffset!==null||!available('finale'))return;
    rewardBusy=true;
    try{
      const season=window.WinterProgress;
      const state=season.getState();
      if(!state.personal?.['party-spark-ready'] && !state.titles?.['party-spark']){
        const proof=await saveQualification();
        if(!proof?.ok && !season.getState().personal?.['party-spark-ready']){
          if(dialog.open)notice.textContent=proof?.message||'Не удалось сохранить результат. Попробуй ещё раз.';
          return;
        }
      }
      if(activeProfile!==profileKey()||rehearsalOffset!==null)return;
      const result=await season.partyReward();
      if(dialog.open){
        notice.textContent=result?.message||'Спасибо за участие в празднике!';
        const button=body.querySelector('[data-party-action="reward"]');
        if(result?.ok&&button){
          button.disabled=true;
          button.textContent='Титул получен';
          body.querySelector('.wp-reward-hint').hidden=true;
          body.querySelector('[data-party-action="stage"]')?.focus({preventScroll:true});
        }
      }
    }catch{
      if(dialog.open)notice.textContent='Не удалось сохранить титул. Попробуй ещё раз.';
    }finally{rewardBusy=false}
  }

  function action(key) {
    if(key==='rehearsal-next'){
      if(rehearsalOffset===null||opening.phase!=='live')return;
      rehearsalOffset=opening.nextAt-Date.now();syncProgramme();return;
    }
    if(key==='chapter'){
      if(rehearsalOffset!==null || window.WinterProgress.chapter()!=='holiday')return;
      previousFocus=null;dialog.close();window.WinterUI.openHolidayFromParty();return;
    }
    if(!available(key))return;
    if(key==='close')return dialog.close();
    if(key==='music')return toggleMusic();
    if(key==='reward')return reward();
    if(key.startsWith('rune:'))return pressRune(Number(key.slice(5)));
    notice.textContent='';
    if(key==='catch'){
      mode='catch';
      game={lane:1,playerX:LANES[1],seconds:0,nextGift:.45,spawned:0,falling:[],score:0};
    }else if(key==='cave'){
      mode='cave';
      const rune=Math.floor(Math.random()*3);
      cave={sequence:[rune,(rune+2)%3,(rune+1)%3,rune],position:0,done:false};
    }else if(key==='finale'){
      mode='finale';finale=0;time=0;
    }else if(key==='next'){
      finale=Math.min(finale+1,FINALE.length-1);time=0;
    }else{
      mode='stage';
    }
    show();
    body.querySelector('button')?.focus();
  }

  function setup() {
    dialog=document.createElement('dialog');
    dialog.id='winter-party-dialog';
    dialog.setAttribute('aria-labelledby','wp-title');
    dialog.innerHTML='<div class="wp-header"><span class="wp-brand"><span aria-hidden="true">✦</span> <b>Новогодняя вечеринка</b></span>'+
      '<div class="wp-controls"><button type="button" data-party-action="music">Включить музыку</button>'+
      '<button type="button" data-party-action="close">К зимнему меню</button></div></div>'+
      '<div class="wp-stage"><canvas width="'+WIDTH+'" height="'+HEIGHT+'" aria-hidden="true"></canvas>'+
      '<output class="wp-score" aria-live="off" hidden><span><small>Время</small><b class="wp-time"></b></span>'+
      '<span><small>Поймано</small><b class="wp-caught"></b></span></output></div>'+
      '<div class="wp-programme" hidden><div><strong class="wp-cue" role="status"></strong><small class="wp-countdown" role="timer"></small></div>'+
      '<button type="button" data-party-action="rehearsal-next" hidden>Следующая часть репетиции</button></div>'+
      '<p class="wp-host-message" role="status"></p><div class="wp-content"><div class="wp-body"></div><p class="wp-status" role="status"></p></div>';
    document.body.append(dialog);
    canvas=dialog.querySelector('canvas');context=canvas.getContext('2d');
    skyCanvas=document.createElement('canvas');
    skyCanvas.width=WIDTH;skyCanvas.height=HEIGHT;
    drawSky(skyCanvas.getContext('2d'));
    brand=dialog.querySelector('.wp-brand b');
    programme=dialog.querySelector('.wp-programme');
    programmeCue=programme.querySelector('.wp-cue');programmeTime=programme.querySelector('.wp-countdown');
    rehearsalButton=programme.querySelector('button');hostMessage=dialog.querySelector('.wp-host-message');
    body=dialog.querySelector('.wp-body');score=dialog.querySelector('.wp-score');
    remainingTime=score.querySelector('.wp-time');giftsCaught=score.querySelector('.wp-caught');
    notice=dialog.querySelector('.wp-status');musicToggle=dialog.querySelector('[data-party-action="music"]');
    dialog.addEventListener('click',event=>{
      const target=event.target.closest('[data-party-action],[data-lane]');
      if(!target)return;
      if(target.dataset.lane!==undefined)chooseLane(Number(target.dataset.lane));
      else action(target.dataset.partyAction);
    });
    canvas.addEventListener('pointerdown',event=>{
      if(mode!=='catch')return;
      const bounds=canvas.getBoundingClientRect(), x=(event.clientX-bounds.left)/bounds.width*WIDTH;
      chooseLane(Math.round((x-LANES[0])/(LANES[1]-LANES[0])));
    });
    dialog.addEventListener('keydown',event=>{
      if(mode==='catch'&&['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();chooseLane(game.lane+(event.key==='ArrowLeft'?-1:1));
      }
      if(mode==='cave'&&!event.repeat&&['1','2','3'].includes(event.key)){
        event.preventDefault();pressRune(Number(event.key)-1);
      }
    });
    document.addEventListener('visibilitychange',()=>{if(dialog.open&&!document.hidden)syncProgramme()});
    dialog.addEventListener('close',()=>{
      clearTimeout(clockTimer);clearTimeout(hostTimer);
      hostFireworkAt=null;hostMessage.textContent='';
      cancelAnimationFrame(frame);frame=0;
      if(audio){
        audio.ctx.close().catch(()=>{});
        audio=null;
      }
      showMusicControl();
      if(previousFocus?.isConnected)previousFocus.focus();
    });
  }

  function open(options={}) {
    const season=window.WinterProgress;
    if(!season || typeof season.opening!=='function')return false;
    const slot=season.opening();
    const rehearsing=options.rehearse===true;
    if(rehearsing && !season.preview)return false;
    if(!rehearsing && slot.phase!=='live' && slot.phase!=='replay' && !(season.preview && season.chapter()==='holiday'))return false;
    if(!dialog)setup();
    if(dialog.open)return true;
    previousFocus=document.activeElement;
    rehearsalOffset=rehearsing?slot.startsAt-Date.now():null;
    activeProfile=profileKey();
    qualified=!rehearsing && Boolean(season.getState().personal?.['party-spark-ready']);
    opening=null;mode='stage';time=0;lastFrame=0;notice.textContent='';
    dialog.showModal();
    syncProgramme();
    body.querySelector('button')?.focus();
    frame=requestAnimationFrame(animate);
    return true;
  }

  window.WinterParty={open,announce};
})();

(() => {
  'use strict';

  const width=900, height=440, core={x:120,y:276}, coreMax=220;
  const stages=['Ворота базы','Зал Фонаря'];
  const enemies={
    scout:  {hp:52, speed:64, damage:6,  reach:42,  delay:.56, radius:17},
    brute:  {hp:94, speed:40, damage:12, reach:47,  delay:.92, radius:24},
    thrower:{hp:56, speed:52, damage:9,  reach:154, delay:.84, radius:19},
    boss:   {hp:1770,speed:45,damage:16,reach:68,delay:.95,radius:39}
  };
  // These are the same five recruits offered at the sleigh, with different roles in the assault.
  const recruits={
    verity: {damage:12,rate:.52,range:264,color:'#ffdb65'},
    lovity: {damage:8,rate:.66,range:258,color:'#ff9dbb'},
    cruelity:{damage:15,rate:.83,range:232,color:'#ff9c83'},
    pumpkinity:{damage:10,rate:.76,range:262,color:'#ffae68'},
    simonity:{damage:17,rate:.91,range:282,color:'#ffe987'}
  };
  const playable = (n,low,high) => Math.min(high,Math.max(low,Number.isFinite(n)?n:0));
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const number = n => Math.round(n*10)/10;
  function nearest(point, list, range) {
    let candidate=null, best=range;
    for(const entity of list) {
      if(entity.hp<=0)continue;
      const d=dist(point,entity);
      if(d<=best){candidate=entity;best=d;}
    }
    return candidate;
  }
  function approach(entity,target,speed,dt) {
    const d=dist(entity,target);
    if(d===0)return;
    const step=Math.min(1,speed*dt/d);
    entity.x+=(target.x-entity.x)*step;
    entity.y+=(target.y-entity.y)*step;
  }
  function waveRoster(wave) {
    const pattern=['scout','brute','scout','thrower','scout','brute','thrower'];
    const crowd=Array.from({length:3+Math.floor(wave/2)},(_,i)=>pattern[(i+2*wave)%pattern.length]);
    if(wave===5)crowd.push('brute');
    if(wave===10)return ['boss','scout','thrower','brute','scout'];
    return crowd;
  }

  function create(members=[]) {
    const party=new Map(), foes=[], effects=[];
    let coreHp=coreMax, wave=1, elapsed=0, queue=waveRoster(1), spawnIn=1.1;
    let pause=0, waiting=false, result=null, serial=0, bossMax=0, bossAwake=false;
    function setMembers(list) {
      if(result||!Array.isArray(list))return;
      const seen=new Set();
      for(const member of list.slice(0,2)) {
        const id=member?.id;
        if(typeof id!=='string'||!id||id.length>128||seen.has(id))continue;
        seen.add(id);
        if(party.has(id))continue;
        const y=218+(seen.size-1)*64;
        const team=[...new Set((Array.isArray(member.team)?member.team:[]).filter(key=>Object.hasOwn(recruits,key)))].slice(0,2);
        for(const key of ['verity','lovity'])if(team.length<2&&!team.includes(key))team.push(key);
        const hero={id,name:String(member.name||'Хранитель').slice(0,20),
          key:typeof member.key==='string' && /^[a-z0-9_]{1,32}$/i.test(member.key)?member.key:'verity',
          x:295,y,hp:110,cool:0,dx:0,dy:0,attack:false,revive:0,hurt:0,
          team:team.map((key,i)=>({key,x:248,y:y+(i?32:-32),cool:.2*i,shots:0}))};
        party.set(id,hero);
      }
      for(const id of party.keys())if(!seen.has(id))party.delete(id);
    }
    function input(id,value) {
      const hero=party.get(id);
      if(!hero || !value || result)return;
      const x=playable(value.x,-1,1),y=playable(value.y,-1,1),norm=Math.max(1,Math.hypot(x,y));
      hero.dx=x/norm;hero.dy=y/norm;
      if(value.attack===true)hero.attack=true;
    }
    function mark(kind,x,y,tx,ty,life) {
      if(effects.length>=24)effects.shift();
      effects.push({kind,x,y,tx,ty,t:life,life});
    }
    function spawn(kind) {
      const spec=enemies[kind];
      const count=Math.max(1,party.size);
      const scaling=1+(count-1)*.85;
      const hp=Math.round(spec.hp*scaling*(kind==='boss'?1:1.28+(wave-1)*.07));
      const id=++serial;
      const foe={id,kind,x:832,y:177+((id*71+wave*17)%204),hp,max:hp,cool:.6,
        warn:null,slow:0,burn:0,tick:0,hit:0,flare:4.2};
      foes.push(foe);
      if(kind==='boss')bossMax=hp;
    }
    function damage(foe,amount) {foe.hp=Math.max(0,foe.hp-amount);foe.hit=.13;}
    function actHero(hero,dt) {
      if(hero.hp<=0) {
        hero.attack=false;hero.revive-=dt;
        if(hero.revive>0)return;
        hero.hp=110;hero.x=242;hero.y=core.y;hero.hurt=1;
      }
      hero.x=playable(hero.x+hero.dx*212*dt,32,866);
      hero.y=playable(hero.y+hero.dy*212*dt,151,404);
      hero.hurt=Math.max(0,hero.hurt-dt);
      hero.cool=Math.max(0,hero.cool-dt);
      if(hero.attack&&hero.cool===0) {
        const target=nearest(hero,foes,140), angle=target?Math.atan2(target.y-hero.y,target.x-hero.x):0;
        hero.cool=.48;
        mark('swing',hero.x,hero.y,angle,0,.24);
        for(const foe of foes) {
          if(foe.hp>0 && dist(hero,foe)<=106+enemies[foe.kind].radius &&
            Math.cos(Math.atan2(foe.y-hero.y,foe.x-hero.x)-angle)>-.1)damage(foe,26);
        }
      }
      hero.attack=false;
      for(const [i,ally] of hero.team.entries()) {
        approach(ally,{x:Math.max(32,hero.x-44),y:playable(hero.y+(i?34:-34),147,410)},240,dt);
        ally.cool=Math.max(0,ally.cool-dt);
        if(ally.cool>0)continue;
        const spec=recruits[ally.key], foe=nearest(ally,foes,spec.range);
        if(!foe)continue;
        ally.shots++;
        const boosted=ally.key!=='lovity'&&hero.team.some(unit=>unit.key==='lovity');
        ally.cool=spec.rate*(boosted ? .85 : 1);
        damage(foe,spec.damage*(ally.key==='cruelity'&&ally.shots%4===0?2.45:1));
        if(ally.key==='lovity')foe.slow=1.2;
        if(ally.key==='pumpkinity'){if(!foe.burn)foe.tick=.5;foe.burn=2;}
        if(ally.key==='simonity'&&ally.shots%4===0){
          for(const other of foes.filter(o=>o!==foe&&o.hp>0&&dist(o,foe)<82).slice(0,3))damage(other,spec.damage*.5);
          mark('signal',foe.x,foe.y,64,0,.36);
        }
        mark(ally.key,ally.x,ally.y,foe.x,foe.y,.19);
      }
    }

    function impact(foe) {
      const {x,y,r,power,flare}=foe.warn;
      // Split the boss's flash between the sleigh and the marked player.
      // Moving out protects the player. Quickly defeating the boss protects the sleigh.
      if(flare) {
        coreHp=Math.max(0,coreHp-foe.warn.sleighDamage);
        mark('flare',core.x,core.y,58,0,.4);
      } else if(dist({x,y},core)<=r+16)coreHp=Math.max(0,coreHp-power);
      for(const hero of party.values()) {
        if(hero.hp<=0||hero.hurt>0||dist({x,y},hero)>r+12)continue;
        hero.hp=Math.max(0,hero.hp-power);hero.hurt=.4;
        if(!hero.hp)hero.revive=4;
      }
      mark(flare?'flare':'impact',x,y,r,0,.32);
      foe.warn=null;
    }

    function actEnemy(foe,dt) {
      if(foe.hp<=0)return;
      foe.hit=Math.max(0,foe.hit-dt);foe.slow=Math.max(0,foe.slow-dt);
      if(foe.burn>0){
        foe.burn=Math.max(0,foe.burn-dt);foe.tick-=dt;
        if(foe.tick<=0){foe.tick+=.5;damage(foe,3);}
        if(!foe.hp)return;
      }
      const spec=enemies[foe.kind], boss=foe.kind==='boss';
      if(boss&&!bossAwake&&foe.hp<=foe.max/2){
        bossAwake=true;queue.push('scout','thrower');foe.flare=Math.min(foe.flare,1);
      }
      if(foe.warn) {
        foe.warn.left-=dt;
        if(foe.warn.left<=0)impact(foe);
        return;
      }
      const target=nearest(foe,party.values(),boss?158:105)||core;
      if(boss){
        foe.flare-=dt;
        if(foe.flare<=0){
          const chosen=nearest(foe,party.values(),Infinity)||core;
          const time=bossAwake?1.12:1.55;
          foe.warn={x:chosen.x,y:chosen.y,r:bossAwake?84:70,power:bossAwake?24:20,
            sleighDamage:bossAwake?36:30,left:time,total:time,flare:true};
          foe.flare=bossAwake?4.7:6.4;return;
        }
      }
      foe.cool=Math.max(0,foe.cool-dt);
      if(dist(foe,target)>spec.reach) {
        approach(foe,target,spec.speed*(foe.slow>0?(boss ? .88 : .72):1),dt);
      }else if(!foe.cool){
        foe.warn={x:target.x,y:target.y,r:foe.kind==='thrower'?35:46,power:spec.damage,left:spec.delay,total:spec.delay,flare:false};
        foe.cool=boss?1.55:1.3;
      }
    }
    function beginNext() {
      wave++;waiting=false;pause=0;queue=waveRoster(wave);spawnIn=.55;
    }
    function step(dt) {
      if(!party.size||result||!Number.isFinite(dt)||dt<=0)return;
      dt=Math.min(.1,dt);
      elapsed+=dt;
      if(queue.length){
        spawnIn-=dt;
        if(spawnIn<=0){spawn(queue.shift());spawnIn=wave>=6 ? .82 : .97;}
      }
      for(const hero of party.values())actHero(hero,dt);
      for(const foe of foes)actEnemy(foe,dt);
      for(let i=foes.length-1;i>=0;i--)if(foes[i].hp<=0)foes.splice(i,1);
      for(let i=effects.length-1;i>=0;i--){effects[i].t-=dt;if(effects[i].t<=0)effects.splice(i,1);}
      if(coreHp<=0){result='lose';return;}
      if(foes.length||queue.length)return;
      if(wave===10){result='win';return;}
      if(!waiting){
        waiting=true;pause=wave===5?4.4:2;
        coreHp=Math.min(coreMax,coreHp+(wave===5?25:5));
        for(const p of party.values())if(p.hp>0)p.hp=Math.min(110,p.hp+15);
      }else if((pause-=dt)<=0)beginNext();
    }

    function snapshot() {
      const boss=foes.find(f=>f.kind==='boss');
      const stage=wave<=5?1:2;
      return {stage,stageName:stages[stage-1],wave:(wave-1)%5+1,totalWave:wave,
        coreHp,maxCoreHp:coreMax,remaining:foes.length+queue.length,bossHp:boss?.hp||0,bossMax,bossAwake,
        result,pause:waiting?number(Math.max(0,pause)):0,time:number(elapsed),
        players:[...party.values()].map(p=>({id:p.id,name:p.name,key:p.key,x:number(p.x),y:number(p.y),
          hp:p.hp,revive:p.hp<=0?Math.ceil(p.revive):0,hurt:p.hurt>0,
          team:p.team.map(a=>({key:a.key,x:number(a.x),y:number(a.y)}))})),
        enemies:foes.map(f=>({id:f.id,kind:f.kind,x:number(f.x),y:number(f.y),hp:f.hp,max:f.max,
          hit:f.hit>0,slow:f.slow>0,burn:f.burn>0,warn:f.warn?{x:number(f.warn.x),y:number(f.warn.y),r:f.warn.r,
            progress:number(1-f.warn.left/f.warn.total),flare:f.warn.flare}:null})),
        effects:effects.map(f=>({kind:f.kind,x:number(f.x),y:number(f.y),tx:number(f.tx),ty:number(f.ty),progress:number(1-f.t/f.life)}))};
    }
    setMembers(members);
    return {setMembers,input,step,snapshot};
  }

  const tau=Math.PI*2;
  const still=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const backgrounds=new Map();

  function circle(ctx,x,y,r,color,fill=false,lineWidth=2) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    if(fill) {
      ctx.fillStyle=color;
      ctx.fill();
    }else{
      ctx.strokeStyle=color;
      ctx.lineWidth=lineWidth;
      ctx.stroke();
    }
  }

  function meter(ctx,x,y,w,h,portion,fill) {
    ctx.fillStyle='#19282e';
    ctx.fillRect(x-w/2,y,w,h);
    ctx.fillStyle=fill;
    ctx.fillRect(x-w/2+2,y+2,(w-4)*playable(portion,0,1),h-4);
  }

  function backdrop(ctx,stage) {
    let image=backgrounds.get(stage);
    if(!image) {
      image=document.createElement('canvas');
      image.width=width;
      image.height=height;
      const c=image.getContext('2d');
      if(stage===1) {
        c.save();
        c.scale(1,.53);
        LanternArt.gateBackdrop(c);
        c.restore();
        const snow=c.createLinearGradient(0,164,0,height);
        snow.addColorStop(0,'#a8cdcd');
        snow.addColorStop(.5,'#c9e6d9');
        snow.addColorStop(1,'#93b7b9');
        c.fillStyle=snow;
        c.beginPath();
        c.moveTo(0,160);
        c.quadraticCurveTo(120,147,330,168);
        c.quadraticCurveTo(780,151,width,175);
        c.lineTo(width,height);
        c.lineTo(0,height);
        c.fill();
        c.lineWidth=7;
        for(const y of [185,408]) {
          c.strokeStyle='#e7f2e7';
          c.beginPath();c.moveTo(0,y);
          c.bezierCurveTo(180,y-25,650,y+28,width,y);
          c.stroke();
        }
        c.strokeStyle='#6b9b9d44';
        c.lineWidth=4;
        for(const y of [253,306]) {
          c.beginPath();c.moveTo(75,y);
          c.bezierCurveTo(305,y+60,620,y-45,width,y+20);
          c.stroke();
        }
      } else {
        LanternArt.background(c,3);
      }
      backgrounds.set(stage,image);
    }
    ctx.drawImage(image,0,0);
  }

  function warning(ctx,x,y,r,progress) {
    circle(ctx,x,y,r,'#ae202d44',true);
    circle(ctx,x,y,r,'#a53536',false,4);
    ctx.strokeStyle='#ffe996';ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(x,y,r-4,-Math.PI/2,tau*progress-Math.PI/2);ctx.stroke();
    circle(ctx,x,y,4,'#ffecb3',true);
  }

  function drawEffect(ctx,fx) {
    const p=still?.matches ? .5 : fx.progress;
    ctx.save();
    ctx.globalAlpha=Math.min(1,1.3-p);
    if(fx.kind==='swing') {
      ctx.strokeStyle='#fff4a8';ctx.lineWidth=7;
      ctx.beginPath();
      ctx.arc(fx.x,fx.y,68+p*29,fx.tx-1.42,fx.tx+1.42);
      ctx.stroke();
    }else if(fx.kind==='signal'||fx.kind==='impact'||fx.kind==='flare') {
      const color=fx.kind==='flare'?'#ffbf45':fx.kind==='impact'?'#f56948':'#fff79a';
      circle(ctx,fx.x,fx.y,fx.tx*(.4+p*.7),color,false,4);
    }else if(Object.hasOwn(recruits,fx.kind)){
      const color=recruits[fx.kind].color;
      const lead=Math.min(1,p+.45);
      const dx=fx.tx-fx.x,dy=fx.ty-fx.y;
      ctx.beginPath();ctx.moveTo(fx.x+p*dx,fx.y+p*dy);ctx.lineTo(fx.x+lead*dx,fx.y+lead*dy);
      ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();
      circle(ctx,fx.x+lead*dx,fx.y+lead*dy,4.5,'#fff7ca',true);
    }
    ctx.restore();
  }

  // Keep the two nameplates legible even when both heroes stand on the same spot.
  // This changes only the presentation. Hit tests and controls still use the real positions.
  function formation(ctx,players,localId) {
    ctx.font='bold 17px system-ui';
    const group=players.map(hero=>{
      const w=Math.min(158,14+ctx.measureText(hero.name).width);
      return {hero,w,color:hero.id===localId?'#ffda78':'#7ee3e6',offset:0,
        x:playable(hero.x,w/2+4,width-w/2-4),y:Math.max(79,hero.y-87)};
    });
    if(group.length===2){
      const [a,b]=group.sort((p,q)=>p.hero.x-q.hero.x);
      const vertical=Math.abs(a.hero.y-b.hero.y);
      if(vertical<48 && b.hero.x-a.hero.x<52){
        const halfGap=Math.sqrt(52**2-vertical**2)/2;
        const center=playable((a.hero.x+b.hero.x)/2,halfGap+26,width-halfGap-26);
        a.offset=Math.min(0,center-halfGap-a.hero.x);
        b.offset=Math.max(0,center+halfGap-b.hero.x);
      }
      if(vertical<140 && Math.abs(a.x-b.x)<(a.w+b.w)/2+12){
        const mid=playable((a.x+b.x)/2,a.w+8,width-b.w-8);
        a.x=mid-a.w/2-3;
        b.x=mid+b.w/2+3;
        a.y=b.y=Math.min(a.y,b.y);
      }
    }
    return group;
  }

  // Snapshots already include the recruit key and point of release. Match each
  // shot only once, even when both guardians chose the same two recruits.
  function recruitShots(group,effects) {
    const shots=new Map();
    for(const fx of effects){
      if(!Object.hasOwn(recruits,fx.kind))continue;
      let closest, gap=72; // travel during the shot plus interpolation
      for(const {hero} of group)if(hero.hp>0)for(const ally of hero.team){
        if(ally.key!==fx.kind || shots.has(ally))continue;
        const d=dist(ally,fx);
        if(d<gap){closest=ally;gap=d;}
      }
      if(closest)shots.set(closest,fx);
    }
    return shots;
  }

  function guardian(ctx,{hero,color,offset},shots) {
    ctx.save();
    ctx.translate(offset,0);
    if(hero.hp>0) {
      for(const ally of hero.team) {
        LanternArt.hero(ctx,ally.x,ally.y,16,ally.key,color,shots.get(ally));
      }
      LanternArt.hero(ctx,hero.x,hero.y,24,hero.key);
      circle(ctx,hero.x,hero.y,25,hero.hurt?'#f4745f':color,false,3);
    } else {
      circle(ctx,hero.x,hero.y,22,'#1b3939bb',true);
      ctx.fillStyle='#fff4cc';ctx.font='900 22px system-ui';ctx.fillText(String(hero.revive),hero.x,hero.y+1);
    }
    ctx.restore();
  }

  function nameplate(ctx,{hero,color,x,y,w}) {
    ctx.font='bold 17px system-ui';
    ctx.fillStyle='#102a31e8';ctx.fillRect(x-w/2,y,w,23);
    ctx.fillStyle=color;ctx.fillText(hero.name,x,y+12,w-8);
    meter(ctx,x,y+23,w,8,hero.hp/110,'#72e5a1');
  }

  function draw(canvas,state,localId) {
    const ctx=canvas.getContext('2d');
    ctx.save();
    ctx.scale(canvas.width/width,canvas.height/height);
    ctx.lineJoin='round';ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';
    backdrop(ctx,state.stage);
    if(state.stage===1)LanternArt.snow(ctx,state.time);
    LanternArt.sleigh(ctx,core.x,core.y,.66);
    meter(ctx,core.x,core.y+40,129,12,state.coreHp/coreMax,'#ffd56e');
    for(const enemy of state.enemies) {
      if(!enemy.warn)continue;
      const mark=enemy.warn;
      warning(ctx,mark.x,mark.y,mark.r,mark.progress);
      if(mark.flare)warning(ctx,core.x,core.y,60,mark.progress);
    }
    const group=formation(ctx,state.players,localId);
    const shots=recruitShots(group,state.effects);
    for(const unit of group)guardian(ctx,unit,shots);
    for(const enemy of state.enemies) {
      const r=enemies[enemy.kind].radius;
      if(enemy.kind==='boss' && state.bossAwake)circle(ctx,enemy.x,enemy.y,r+8,'#ff862b66',true);
      LanternArt.enemy(ctx,enemy.x,enemy.y,r,enemy.kind,state.time);
      if(enemy.hit||enemy.burn||enemy.slow) {
        circle(ctx,enemy.x,enemy.y,r+3,enemy.hit?'#fffbd1':enemy.burn?'#ed7137':'#70ddff',false,3);
      }
      if(enemy.kind!=='boss')meter(ctx,enemy.x,enemy.y-r-13,2*r+4,8,enemy.hp/enemy.max,'#ec7568');
    }
    for(const fx of state.effects)drawEffect(ctx,fx);
    for(const unit of group)nameplate(ctx,unit);
    if(state.bossHp>0) {
      ctx.fillStyle='#301d28ee';ctx.fillRect(263,15,374,60);
      ctx.fillStyle='#fff3d4';ctx.font='900 21px system-ui';
      ctx.fillText(state.bossAwake?'Санто-Фонарь · Ярость':'Санто-Фонарь',450,34);
      meter(ctx,450,52,342,13,state.bossHp/state.bossMax,state.bossAwake?'#ffbe56':'#eb6752');
    }else if(state.pause>0){
      const label=state.totalWave===5?'Дальше — Зал Фонаря':'Волна отбита';
      ctx.fillStyle='#132e32e0';ctx.fillRect(266,25,368,43);
      ctx.fillStyle='#ffeab9';ctx.font='900 23px system-ui';
      ctx.fillText(label+' · '+Math.ceil(state.pause),450,46);
    }
    ctx.restore();
  }

  window.LanternAssaultBattle=Object.freeze({create,draw});
})();

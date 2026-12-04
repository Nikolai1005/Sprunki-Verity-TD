(() => {
  'use strict';

  const WIDTH = 900, HEIGHT = 440;
  const WAVE_BREAK = 1.5;
  const FLOOR = {left:32, right:868, top:140, bottom:402};
  const TYPES = {
    scout:   {hp:42, speed:67, reach:36, damage:6, windup:.5, interval:1.55, radius:17},
    brute:   {hp:80, speed:39, reach:49, damage:11, windup:.9, interval:2, radius:24},
    thrower: {hp:40, speed:51, reach:170, damage:8, windup:.95, interval:2.5, radius:19},
    boss:    {hp:1580, speed:43, reach:72, damage:13, windup:1.05, interval:2.7, radius:36}
  };
  const TROOPS = {
    verity:    {color:'#ffdc60', reach:270, damage:1},
    lovity:    {color:'#ff9ab9', reach:270, damage:1},
    cruelity:  {color:'#ff9b80', reach:222, damage:.78},
    pumpkinity:{color:'#ffac5a', reach:248, damage:1},
    simonity:  {color:'#ffeb8a', reach:285, damage:.9}
  };
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const clamp = (n,low,high) => Math.max(low,Math.min(high,n));
  const nearest = (from,targets,range) => {
    let best=null, limit=range;
    for(const target of targets){
      if(target.hp<=0)continue;
      const d=distance(from,target);
      if(d<=limit){limit=d;best=target;}
    }
    return best;
  };
  function circle(ctx,x,y,r,color) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function ring(ctx,x,y,r,color,width=2) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function bar(ctx,x,y,width,ratio,color) {
    ctx.fillStyle='#192c34';ctx.fillRect(x-width/2,y,width,5);
    ctx.fillStyle=color;ctx.fillRect(x-width/2+1,y+1,(width-2)*clamp(ratio,0,1),3);
  }

  function start({canvas,house,team,onUpdate,onCue,onWin,onLose}) {
    const ctx=canvas.getContext('2d');
    const base=house===3;
    const waves=base?1:3;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const player={
      x:340,y:288,hp:120,maxHp:120,cool:0,hurt:0,
      key:typeof M!=='undefined' && M.fb?.fav || 'verity',
      name:typeof M!=='undefined' && M.fb?.nick || 'Ты'
    };
    const allies=team.slice(0,2).map((key,i)=>{
      const stats=TY[key]||TY.verity;
      const troop=TROOPS[key]||TROOPS.verity;
      return {key, color:troop.color, reach:troop.reach,
        damage:clamp(stats.dmg*troop.damage,5,28), interval:clamp(stats.rate,.4,1.35),
        x:player.x-65,y:player.y+(i?48:-48),cool:i*.16,shots:0,side:i?1:-1};
    });
    const boosted=allies.some(a=>a.key==='lovity');
    const keys=new Set();
    const stick={x:0,y:0};
    const enemies=[],effects=[];
    let queue=[],wave=0,spawnTimer=0,breakTime=0,heroStrike=false,reinforced=false;
    let alive=true,finished=false,frame=0,last=0,elapsed=0,hudTimer=0,hudKey='',blast=null;
    let banner=null;
    canvas.width=WIDTH;canvas.height=HEIGHT;

    function effect(kind,x,y,endX,endY,color,ttl,radius=0) {
      effects.push({kind,x,y,endX,endY,color,ttl,total:ttl,radius});
    }
    function showBanner(text,urgent=false) {
      banner={text,urgent,start:elapsed};
    }
    function strike() {
      if(player.cool>0 || !alive || finished)return;
      player.cool=.5;
      const target=nearest(player,enemies,145);
      const a=target?Math.atan2(target.y-player.y,target.x-player.x):0;
      effect('swing',player.x,player.y,a,0,'#fff0ad',.22,104);
      for(const enemy of enemies){
        if(enemy.hp<=0 || distance(player,enemy)>104+enemy.radius)continue;
        const bearing=Math.atan2(enemy.y-player.y,enemy.x-player.x);
        if(Math.cos(bearing-a)<-.1)continue;
        enemy.hp-=24;enemy.hit=.14;
        if(enemy.kind!=='boss' && distance(player,enemy)>1){
          enemy.x=clamp(enemy.x+Math.cos(bearing)*9,FLOOR.left,FLOOR.right);
          enemy.y=clamp(enemy.y+Math.sin(bearing)*9,FLOOR.top,FLOOR.bottom);
        }
      }
    }
    function spawn(kind) {
      const t=TYPES[kind], stageHp=base?1.12:1+house*.13+(wave-1)*.07;
      const hp=Math.round(t.hp*(kind==='boss'?1:stageHp));
      enemies.push({kind,...t,hp,maxHp:hp,x:kind!=='boss' && house>0 && Math.random()<.28?56:842,y:175+Math.random()*190,cool:1.1,
        attack:null,slow:0,burn:0,burnClock:0,hit:0,blastClock:4});
    }
    function beginWave() {
      wave++;
      if(base){queue=['boss','scout','thrower','scout','brute'];}
      else{
        const count=3+wave+house;
        const types=['scout','brute','thrower'];
        const preferred=types[Math.floor(Math.random()*types.length)];
        queue=Array.from({length:count},(_,i)=>i===0?preferred:types[Math.floor(Math.random()*types.length)]);
      }
      spawnTimer=.25;breakTime=0;
      showBanner(base?'Санто-Фонарь':'Волна '+wave+' из '+waves,base);
      onCue?.('wave');
    }
    function hitPlayer(dmg) {
      if(player.hurt>0)return;
      player.hp=Math.max(0,player.hp-dmg);player.hurt=.48;
      effect('ring',player.x,player.y,0,0,'#f16a60',.25,28);
    }
    function allyTurn(ally,dt) {
      const targetX=clamp(player.x-54,FLOOR.left,FLOOR.right), targetY=clamp(player.y+ally.side*48,FLOOR.top,FLOOR.bottom);
      const d=Math.hypot(targetX-ally.x,targetY-ally.y);
      if(d>1){
        const step=Math.min(d,235*dt)/d;
        ally.x+=(targetX-ally.x)*step;ally.y+=(targetY-ally.y)*step;
      }
      ally.cool=Math.max(0,ally.cool-dt);
      if(ally.cool>0)return;
      const enemy=nearest(ally,enemies,ally.reach);
      if(!enemy)return;
      ally.shots++;
      ally.cool=ally.interval*(boosted && ally.key!=='lovity' ? .85 : 1);
      const heavy=ally.key==='cruelity' && ally.shots%4===0;
      enemy.hp-=ally.damage*(heavy?2.5:1);enemy.hit=.13;
      effect('shot',ally.x,ally.y,enemy.x,enemy.y,ally.color,.18);
      if(heavy)effect('ring',enemy.x,enemy.y,0,0,ally.color,.3,36);
      if(ally.key==='lovity')enemy.slow=1.35;
      if(ally.key==='pumpkinity'){
        if(!enemy.burn)enemy.burnClock=.55;
        enemy.burn=2.2;
      }
      if(ally.key==='simonity' && ally.shots%4===0){
        effect('ring',enemy.x,enemy.y,0,0,ally.color,.32,87);
        let splashes=0;
        for(const other of enemies){
          if(other===enemy || other.hp<=0 || distance(other,enemy)>87)continue;
          other.hp-=ally.damage*.5;other.hit=.12;
          if(++splashes===3)break;
        }
      }
    }
    function enemyTurn(e,dt) {
      if(e.hp<=0)return;
      e.hit=Math.max(0,e.hit-dt);e.slow=Math.max(0,e.slow-dt);
      if(e.burn>0){
        e.burn=Math.max(0,e.burn-dt);e.burnClock-=dt;
        if(e.burnClock<=0){e.burnClock+=.55;e.hp-=3;}
        if(e.hp<=0)return;
      }
      if(e.kind==='boss'){
        if(!reinforced && e.hp<=e.maxHp/2){
          reinforced=true;
          queue.push('thrower','scout');
          effect('ring',e.x,e.y,0,0,'#ffb451',.65,68);
          showBanner('Подкрепление Фонаря!',true);
          onCue?.('reinforcements');
        }
        e.blastClock-=dt;
        if(e.blastClock<=0 && !blast){
          const hardened=e.hp<e.maxHp/2;
          blast={x:player.x,y:player.y,radius:hardened?94:78,left:1.45,total:1.45};
          e.blastClock=hardened?5:7;
          onCue?.('danger');
        }
      }
      if(e.attack){
        const aim=e.attack;
        aim.left-=dt;
        if(aim.left<=0){
          if(distance(aim,player)<=aim.radius)hitPlayer(e.damage);
          effect(e.kind==='thrower'?'shot':'ring',e.kind==='thrower'?e.x:aim.x,e.kind==='thrower'?e.y:aim.y,
            aim.x,aim.y,'#e76559',.22,aim.radius);
          e.attack=null;e.cool=e.interval;
        }
        return;
      }
      e.cool=Math.max(0,e.cool-dt);
      const d=distance(e,player);
      if(d>e.reach){
        const pace=e.speed*(e.slow>0?(e.kind==='boss' ? .84 : .55):1);
        const step=Math.min(d-e.reach,dt*pace)/d;
        e.x+=(player.x-e.x)*step;e.y+=(player.y-e.y)*step;
      }else if(e.cool===0){
        e.attack={x:player.x,y:player.y,radius:e.kind==='brute'?45:e.kind==='boss'?60:33,left:e.windup,total:e.windup};
      }
    }
    function updateHud() {
      const boss=enemies.find(e=>e.kind==='boss'&&e.hp>0);
      const model={wave,waves,hp:Math.ceil(player.hp),maxHp:player.maxHp,remaining:Math.max(0,enemies.length+queue.length),
        bossHp:boss?Math.ceil(boss.hp):0,bossMax:boss?.maxHp||0,house,danger:Boolean(blast),
        warning:blast?'Фонарь заряжается! Выйди из золотого круга.':breakTime>0?
          'До следующей волны '+String(Math.ceil(breakTime*2)/2).replace('.',',')+' с':''};
      const next=JSON.stringify(model);
      if(hudKey!==next){hudKey=next;onUpdate?.(model);}
    }
    function step(dt) {
      elapsed+=dt;
      let dx=stick.x + Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
      let dy=stick.y + Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'));
      const scale=Math.max(1,Math.hypot(dx,dy));
      player.x=clamp(player.x+dx/scale*214*dt,FLOOR.left,FLOOR.right);
      player.y=clamp(player.y+dy/scale*214*dt,FLOOR.top,FLOOR.bottom);
      player.cool=Math.max(0,player.cool-dt);player.hurt=Math.max(0,player.hurt-dt);
      if(heroStrike||keys.has('Space')||keys.has('KeyE'))strike();
      heroStrike=false;
      if(queue.length){
        spawnTimer-=dt;
        if(spawnTimer<=0){spawn(queue.shift());spawnTimer=base?2.2:1.3;}
      }
      allies.forEach(a=>allyTurn(a,dt));
      enemies.forEach(e=>enemyTurn(e,dt));
      if(blast){
        blast.left-=dt;
        if(blast.left<=0){
          if(distance(blast,player)<blast.radius)hitPlayer(24);
          effect('ring',blast.x,blast.y,0,0,'#ffd678',.45,blast.radius);
          blast=null;
        }
      }
      for(let i=enemies.length-1;i>=0;i--){
        if(enemies[i].hp<=0){
          effect('ring',enemies[i].x,enemies[i].y,0,0,'#fff2bf',.25,enemies[i].radius);
          enemies.splice(i,1);
        }
      }
      for(let i=effects.length-1;i>=0;i--){effects[i].ttl-=dt;if(effects[i].ttl<=0)effects.splice(i,1);}
      if(player.hp<=0){finish(false);return;}
      if(!enemies.length && !queue.length){
        if(wave===waves){finish(true);return;}
        if(breakTime===0){breakTime=WAVE_BREAK;player.hp=Math.min(player.maxHp,player.hp+14);}
        else if((breakTime-=dt)<=0){beginWave();}
      }
      hudTimer-=dt;
      if(hudTimer<=0){hudTimer=.09;updateHud();}
    }
    function zone(x,y,r,fraction,large) {
      const color=large?'#f8cb58':'#e57868';
      circle(ctx,x,y,r,large?'rgba(234,167,48,.20)':'rgba(224,74,57,.15)');
      ring(ctx,x,y,r,color,large?4:2);
      ring(ctx,x,y,Math.max(2,r*(1-fraction)),color,2);
    }
    function drawBanner() {
      if(!banner)return;
      const age=elapsed-banner.start;
      if(age>=2){banner=null;return;}
      ctx.save();
      const slide=motion?0:8*Math.max(0,1-age/.2);
      ctx.translate(WIDTH/2,36-slide);
      ctx.globalAlpha=motion?1:Math.min(1,(2-age)/.3);
      ctx.font='bold 34px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';
      const half=Math.ceil(ctx.measureText(banner.text).width/2)+27;
      ctx.fillStyle=banner.urgent?'#67283a':'#17463a';
      ctx.strokeStyle='#ffcf79';ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(-half+11,-23);ctx.lineTo(half-11,-23);ctx.lineTo(half,0);
      ctx.lineTo(half-11,23);ctx.lineTo(-half+11,23);ctx.lineTo(-half,0);ctx.closePath();
      ctx.fill();ctx.stroke();
      ctx.fillStyle='#ffefd1';ctx.fillText(banner.text,0,0);
      ctx.restore();
    }
    function draw() {
      const art=window.LanternArt;
      art.background(ctx,house);
      if(blast)zone(blast.x,blast.y,blast.radius,blast.left/blast.total,true);
      for(const e of enemies)if(e.attack)zone(e.attack.x,e.attack.y,e.attack.radius,e.attack.left/e.attack.total,false);
      for(const e of enemies){
        art.enemy(ctx,e.x,e.y,e.radius,e.kind,motion?0:elapsed,player.x<e.x?-1:1);
        if(e.hp<e.maxHp)bar(ctx,e.x,e.y-e.radius-9,Math.max(34,e.radius*1.8),e.hp/e.maxHp,'#f9a35a');
        if(e.burn)circle(ctx,e.x+e.radius*.85,e.y-3,4,'#ffb64f');
        if(e.slow)ring(ctx,e.x,e.y,e.radius+1,'#93e4eb');
      }
      for(const a of allies){
        art.hero(ctx,a.x,a.y,21,a.key);
        ring(ctx,a.x,a.y,22,'#76dfbc',2);
      }
      art.hero(ctx,player.x,player.y,24,player.key);
      ring(ctx,player.x,player.y,25,player.hurt>0?'#eb736c':'#ffdc68',3);
      ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const name=String(player.name).slice(0,18), w=ctx.measureText(name).width+14;
      ctx.fillStyle='#222e36';ctx.fillRect(player.x-w/2,player.y-51,w,17);
      ctx.fillStyle='#fff0c1';ctx.fillText(name,player.x,player.y-42);
      bar(ctx,player.x,player.y-32,40,player.hp/player.maxHp,'#7ae6a6');
      for(const f of effects){
        const phase=1-f.ttl/f.total;
        ctx.save();ctx.globalAlpha=Math.max(.15,1-phase);ctx.lineCap='round';
        if(f.kind==='shot'){
          const progress=Math.min(1,phase*1.35);
          const sx=f.x+(f.endX-f.x)*progress, sy=f.y+(f.endY-f.y)*progress;
          ctx.beginPath();ctx.moveTo(sx-(sx-f.x)*.22,sy-(sy-f.y)*.22);ctx.lineTo(sx,sy);
          ctx.strokeStyle=f.color;ctx.lineWidth=4;ctx.stroke();circle(ctx,sx,sy,4,f.color);
        }else if(f.kind==='swing'){
          ctx.beginPath();ctx.arc(f.x,f.y,f.radius*.76,f.endX-1.25,f.endX+1.25);
          ctx.strokeStyle=f.color;ctx.lineWidth=5;ctx.stroke();
        }else ring(ctx,f.x,f.y,Math.max(2,f.radius*(.2+.8*phase)),f.color);
        ctx.restore();
      }
      drawBanner();
    }
    function loop(stamp) {
      if(!alive || finished)return;
      const dt=last?Math.min(.06,(stamp-last)/1000):0;
      last=stamp;
      if(!document.hidden){step(dt);if(alive)draw();}
      if(alive&&!finished)frame=requestAnimationFrame(loop);
    }
    function clearInput() {keys.clear();stick.x=stick.y=0;heroStrike=false;last=0;}
    const validKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','Space','KeyE']);
    function keydown(event) {
      if(!validKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey)return;
      if(event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
      if(event.code==='Space' && event.target?.closest?.('button'))return;
      event.preventDefault();keys.add(event.code);
    }
    function keyup(event){keys.delete(event.code);}
    function stop() {
      if(!alive)return;
      alive=false;cancelAnimationFrame(frame);
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('keyup',keyup);
      window.removeEventListener('blur',clearInput);
      document.removeEventListener('visibilitychange',clearInput);
    }
    function finish(won) {
      if(finished)return;
      finished=true;updateHud();draw();stop();
      if(won)onWin?.();else onLose?.();
    }
    window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
    window.addEventListener('blur',clearInput);
    document.addEventListener('visibilitychange',clearInput);
    beginWave();updateHud();draw();frame=requestAnimationFrame(loop);
    return {
      input(x,y){stick.x=Number.isFinite(x)?clamp(x,-1,1):0;stick.y=Number.isFinite(y)?clamp(y,-1,1):0;},
      attack(){heroStrike=true;},
      heal(){
        if(!alive || finished || player.hp>=player.maxHp)return false;
        player.hp=Math.min(player.maxHp,player.hp+35);
        effect('ring',player.x,player.y,0,0,'#8de6bd',.4,40);
        updateHud();
        return true;
      },
      stop
    };
  }
  window.LanternBattle=Object.freeze({start});
})();

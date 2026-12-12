(() => {
  'use strict';
  const keys = {volt:'voltity',cash:'cashity',disco:'discolordity'};
  const farm = {income:[44,76,120], upgrades:[180,290]};
  const fieldHalf = 120;
  const discoColors = ['#ffab68','#a4ddff','#83ffcd','#fb9df3'];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const units = {
    voltity:{n:'Voltity',rar:'Legendary',limited:true,unlockTickets:1000,cost:380,dmg:28,rate:1.07,rng:113,col:'#7deaff',
      ability:'Цепная молния',d:'После попадания молния перескакивает на пять следующих врагов позади цели, по 36% урона. В фазе 2 вертикальный разряд бьёт цель и всех врагов от неё в сторону базы до следующего поворота на 200% базового урона. На горизонтальном участке остаётся цепь.'},
    cashity:{n:'Cashity',rar:'Epic',limited:true,unique:true,unlockTickets:800,cost:330,dmg:0,rate:1,rng:0,col:'#a8e470',
      ability:'Касса раунда',d:'Ферма без атаки. В конце каждой волны приносит владельцу 44 / 76 / 120 монет раунда. Улучшения стоят 180 и 290 монет. У Cashity и SantaFarmity один общий слот на команду.'},
    discolordity:{n:'Discolordity',rar:'Mythic',limited:true,unique:true,unlockTickets:1500,cost:520,dmg:26,rate:1.12,rng:107,col:'#fb92fd',
      ability:'Четыре такта',d:'По кругу: двойной урон, оглушение, отбрасывание обычной цели, усиливающий удар (+50%). Во второй фазе поле 6×6 клеток даёт другим Верити в нём +12% урона и −10% к интервалу атак, а врагов замедляет на 38%. Боссы меньше замедляются и оглушаются.'}
  };
  const fashion = {
    vaultgold:{n:'Рамка «Ключ от сейфа»',type:'fr',id:'vault',col:'#ffd276',unlockTickets:420,ability:'Рамка аватарки',d:'Золотое кольцо с голубой защёлкой.'},
    vaultneon:{n:'Ник «Неон сейфа»',type:'nc',id:'vault',col:'#9ff5e2',unlockTickets:300,ability:'Цвет ника',d:'Мятный неон для имени в профиле и списке игроков.'},
    vaulthalo:{n:'Свечение «Диско-кольцо»',type:'tw',id:'vault',col:'#fb92fd',unlockTickets:550,ability:'Свечение башен',d:'Розово-фиолетовое свечение для поставленных Верити.'}
  };
  const offers = Object.freeze({...units,...fashion});
  const level = tower => Math.max(1,Math.min(3,Number(tower.upgradeLevel)||1));
  const isFarm = key => key===keys.cash || key==='santafarmity';
  function farmConflict(key, towers) {
    return isFarm(key) && towers.some(tower => isFarm(tower.k));
  }
  function special(tower) {
    if(!isFarm(tower?.k))return null;
    const plan=tower.k===keys.cash?farm:LanternUnits.farm;
    const current=level(tower)-1;
    const text=current<2?'Доход: '+plan.income[current]+' → '+plan.income[current+1]+' 🪙 за волну':
      'Максимум · '+plan.income[2]+' 🪙 за волну';
    return {cost:plan.upgrades[current]||0,text};
  }

  function drawArt(c,key,p){
    const phase=p===2, color=units[key].col;
    c.save();c.translate(72,75);
    const shape=(points,fill,line='#211831',width=3)=>{
      c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
      c.fillStyle=fill;c.fill();c.strokeStyle=line;c.lineWidth=width;c.stroke();
    };
    const oval=(x,y,rx,ry,fill)=>{
      c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
    };
    oval(0,50,49,6,'#24213e47');
    if(phase){
      c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.ellipse(0,0,61,53,-.47,0,Math.PI*2);c.stroke();
      for(let i=0;i<7;i++){const a=i*2.399;oval(Math.cos(a)*59,Math.sin(a)*54,2.6,2.6,'#fbf6b4');}
    }
    const skin=c.createRadialGradient(-21,-24,4,0,8,58);
    skin.addColorStop(0,'#fff7cc');skin.addColorStop(.4,color);skin.addColorStop(1,phase?'#4f2b6b':'#26475b');
    oval(0,0,49,49,'#211831');oval(0,0,45,45,skin);
    for(const direction of [-1,1]){
      oval(direction*15,1,4.8,8,'#1b1932');oval(direction*15-1,-2,1.2,2,'#fff');
      oval(direction*30,12,5,2.6,phase?'#ff95cd':'#f9e6ac');
    }
    c.strokeStyle='#231932';c.lineWidth=4;c.lineCap='round';c.beginPath();c.moveTo(-16,17);
    c.quadraticCurveTo(0,phase?37:30,16,16);c.stroke();
    if(key===keys.volt){
      shape([[-38,-27],[-24,-48],[20,-48],[38,-26],[18,-20],[-18,-20]],'#253a62');
      shape([[-6,-64],[20,-61],[8,-46],[24,-46],[-11,-11],[-2,-36],[-19,-36]],phase?'#ffb76b':'#eeff9c');
    }else if(key===keys.cash){
      shape([[-37,-28],[-29,-51],[27,-51],[38,-28],[19,-21],[-20,-21]],'#2c6c57');
      shape([[-20,-50],[20,-50],[19,-30],[-20,-30]],'#f7d577');
      c.fillStyle='#75552f';c.font='900 18px system-ui';c.textAlign='center';c.fillText('₵',0,-34);
    }else{
      shape([[-43,-22],[-41,-47],[-19,-35],[0,-60],[18,-36],[41,-48],[43,-23]],'#624075');
      for(const [sx,sy] of [[-29,-34],[0,-44],[29,-34]])oval(sx,sy,6,6,'#fce586');
      shape([[-31,-7],[31,-7],[27,11],[8,11],[0,4],[-9,11],[-27,11]],'#191b39',color,2.8);
      c.strokeStyle='#fff0f5';c.lineWidth=2;c.beginPath();c.moveTo(-23,-2);c.lineTo(-13,-2);c.moveTo(12,-2);c.lineTo(22,-2);c.stroke();
    }
    c.restore();
  }

  function register(){
    for(const [key,unit] of Object.entries(units)){
      TY[key]=unit;RA[key]=unit.rar;EXU.push(key);
      MKNS[key]='лимитка лавки Adminity';
      for(const phase of [1,2]){
        const portrait=thCanvas(144,144),art=new Image(),id=key+phase;
        drawArt(portrait.getContext('2d'),key,phase);
        IMG[id]=portrait.toDataURL();art.src=IMG[id];IM[id]=art;
      }
    }
    for(const item of Object.values(fashion))COS[item.type].push([item.id,item.n,null,item.col]);
  }

  function effect(battle, entry) {
    const list=battle.adminityEffects ||= [];
    list.push({...entry,start:battle.ticketBattleTime || 0});
    if(list.length>36) list.shift();
  }

  function showZap(points,vertical=false) {
    effect(G,{kind:'zap',life:vertical?.46:.38,points,vertical});
    if(!G.coop?.g)return;
    for(let i=2;i<points.length;i++){
      const [a,b]=points[i-1],[c,e]=points[i];
      G.shots.push({a,b,c,e,t:vertical?.32:.22,col:'#b8f5ff'});
    }
  }

  function visible(enemy){return !enemy.dead&&!enemy.po&&!inv(enemy)}

  function chain(tower,start,point,damage){
    const following=G.en.filter(enemy=>enemy!==start&&visible(enemy)&&enemy.d<=start.d&&start.d-enemy.d<=280)
      .sort((a,b)=>b.d-a.d).slice(0,5);
    const points=[[tower.x,tower.y],point];
    for(const enemy of following){
      points.push(pos(enemy.d));
      hit(enemy,damage*.36);
    }
    showZap(points);
  }

  function volt(tower,target,damage,point,phaseTwo){
    const segment=phaseTwo&&segs.find(([a,b,len,start])=>a[0]===b[0]&&target.d>=start&&target.d<start+len);
    if(!segment){hit(target,damage);chain(tower,target,point,damage);return}
    // The battle engine already applies the shared phase bonus to the damage argument.
    const amount=damage*.8;
    const [, ,length,start]=segment, end=start+length;
    showZap([[tower.x,tower.y],point,pos(end)],true);
    hit(target,amount);
    for(const enemy of G.en.slice()){
      if(enemy!==target&&visible(enemy)&&enemy.d>=target.d&&enemy.d<=end)hit(enemy,amount);
    }
  }

  function disco(unit,target,damage,point){
    const beat=(unit.n-1)%4;
    hit(target,damage*[2,1,1,1.5][beat]);
    let control=false;
    if(!target.dead&&beat===1&&!(target.discoStunGuard>0)){
      target.stun=Math.max(target.stun||0,target.boss?.22:.9);
      target.discoStunGuard=target.boss?6:2.7;
      control=true;
    }
    if(!target.dead&&beat===2&&!target.boss&&!(target.discoPushGuard>0)){
      target.d=Math.max(0,target.d-22);
      target.orbitRevision=(target.orbitRevision||0)+1;
      target.discoPushGuard=2.5;
      control=true;
    }
    effect(G,{kind:'beat',life:.43,point,beat,control});
  }

  function attack(unit,target,damage,point,phaseTwo){
    if(unit.k===keys.volt)volt(unit,target,damage,point,phaseTwo);
    else if(unit.k===keys.disco)disco(unit,target,damage,point);
  }

  function getField(){
    if(!G||G.over)return null;
    return G.units.find(tower=>tower.k===keys.disco&&!tower.pastLock&&!tower.pastGuestLock&&!tower.iceLock&&
      !(tower.curse>0)&&((G.p2&&G.cool<=0)||tower.inf>0));
  }
  function inside(field,x,y){return Math.abs(field.x-x)<fieldHalf&&Math.abs(field.y-y)<fieldHalf}
  function boosts(tower){
    const field=getField();
    return field&&field!==tower&&inside(field,tower.x,tower.y);
  }
  function slow(enemy,dt){
    for(const key of ['discoStunGuard','discoPushGuard'])if(enemy[key]>0)enemy[key]=Math.max(0,enemy[key]-dt);
    const field=getField();
    return field&&inside(field,...pos(enemy.d))?(enemy.boss?.87:.62):1;
  }
  function draw(c){
    const field=getField();
    if(!field)return;
    const x=field.x-fieldHalf,y=field.y-fieldHalf;
    c.save();c.beginPath();c.rect(0,0,640,400);c.clip();
    const cell=(2*fieldHalf)/6;
    const beat=field.n || 0;
    for(let row=0;row<6;row++)for(let col=0;col<6;col++){
      c.fillStyle=discoColors[(row+col+beat)%discoColors.length]+'25';
      c.fillRect(x+col*cell+1,y+row*cell+1,cell-2,cell-2);
    }
    c.strokeStyle='#ffcbffa6';c.lineWidth=1.8;c.setLineDash([7,4]);c.strokeRect(x,y,2*fieldHalf,2*fieldHalf);
    c.restore();
  }
  function lightning(c,points,phase) {
    c.beginPath();
    c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++){
      const [ax,ay]=points[i-1], [bx,by]=points[i];
      const dx=bx-ax,dy=by-ay,length=Math.hypot(dx,dy)||1;
      for(let j=1,steps=Math.max(2,Math.ceil(length/19));j<steps;j++){
        const side=j%2 ? 1 : -1;
        const offset=side*Math.min(9,length*.14);
        c.lineTo(ax+dx*j/steps-dy*offset/length,ay+dy*j/steps+dx*offset/length);
      }
      c.lineTo(bx,by);
    }
    c.lineJoin='round';
    c.strokeStyle=phase?'#41dcff99':'#50aaff99';c.lineWidth=phase?8:5;c.stroke();
    c.strokeStyle='#e7ffff';c.lineWidth=phase?2.7:1.55;c.stroke();
  }
  function drawEffects(c,battle) {
    if(!battle.adminityEffects?.length)return;
    const now=battle.ticketBattleTime || 0;
    battle.adminityEffects=battle.adminityEffects.filter(entry=>now-entry.start<entry.life);
    const motion=reducedMotion.matches;
    c.save();
    for(const entry of battle.adminityEffects){
      const age=Math.max(0,now-entry.start)/entry.life;
      c.globalAlpha=1-age*.92;
      if(entry.kind==='zap')lightning(c,entry.points,entry.vertical);
      else if(entry.kind==='payment'){
        const [px,py]=entry.point,offset=motion?0:age*32;
        c.fillStyle='#f9c253';c.strokeStyle='#70461e';c.lineWidth=2;
        for(let i=0;i<3;i++){
          c.beginPath();c.ellipse(px+9*(i-1),py-19-offset-4*(i%2),5,6,0,0,Math.PI*2);c.fill();c.stroke();
        }
        c.textAlign='center';c.font='900 15px system-ui';c.fillStyle='#fff4a8';
        c.strokeText('+'+entry.amount,px,py-29-offset);c.fillText('+'+entry.amount,px,py-29-offset);
      }else{
        const [px,py]=entry.point,r=motion?20:11+age*18;
        c.strokeStyle=discoColors[entry.beat];c.lineWidth=3;
        if(entry.beat===1&&entry.control){
          c.strokeRect(px-r*.55,py-r*.45,r*.28,r*.9);
          c.strokeRect(px+r*.27,py-r*.45,r*.28,r*.9);
        }else if(entry.beat===2&&entry.control){
          c.beginPath();c.moveTo(px+r*.5,py-r*.6);c.lineTo(px-r*.2,py);c.lineTo(px+r*.5,py+r*.6);
          c.moveTo(px+r*.05,py-r*.6);c.lineTo(px-r*.65,py);c.lineTo(px+r*.05,py+r*.6);c.stroke();
        }else if(entry.beat===0||entry.beat===3){
          c.beginPath();c.arc(px,py,r,0,Math.PI*2);c.stroke();
          c.beginPath();
          for(let i=0;i<8;i++){
            const a=i*Math.PI/4,length=i%2?r*.38:r*.83;
            c[i===0?'moveTo':'lineTo'](px+Math.cos(a)*length,py+Math.sin(a)*length);
          }
          c.closePath();c.stroke();
        }else{c.beginPath();c.arc(px,py,r*.6,0,Math.PI*2);c.stroke();}
      }
    }
    c.restore();
  }
  function pay(battle){
    if(battle.guest||battle.adminTest||battle.cashPaidWave===battle.wave||battle.wave<1)return;
    battle.cashPaidWave=battle.wave;
    const tower=battle.units.find(unit=>isFarm(unit.k));
    if(!tower)return;
    const paired=battle.coop?.g || battle.iceExpedition?.pairId;
    // A disconnected guest's tower stays on the map. Its income never belongs to the host.
    if(tower.og&&!paired)return;
    const wallet=tower.og?'gc':'coins';
    const plan=tower.k===keys.cash?farm:LanternUnits.farm, tier=level(tower)-1;
    const amount=plan.income[tier];
    battle[wallet]+=amount;
    window.VerityMotion?.emit(battle,tower,[tower.x,tower.y-24],battle.p2||tower.inf>0);
    if(wallet==='coins'&&paired)battle.cashHostIncome=(battle.cashHostIncome||0)+amount;
    if(tower.k==='santafarmity')SpecialVerityEffects.emit(battle,'parcelPay',[tower.x,tower.y]);
    effect(battle,{kind:'payment',life:1.1,point:[tower.x,tower.y],amount});
  }
  function owned(profile,key){
    const cosmetic=fashion[key];
    return Boolean(cosmetic?profile.cos?.own?.[cosmetic.type+cosmetic.id]:profile.own[key]);
  }
  function setOwned(profile,key,value){
    const cosmetic=fashion[key];
    if(!cosmetic){if(value===undefined)delete profile.own[key];else profile.own[key]=value;return}
    profile.cos??={};profile.cos.own??={};
    if(value===undefined)delete profile.cos.own[cosmetic.type+cosmetic.id];
    else profile.cos.own[cosmetic.type+cosmetic.id]=value;
  }

  window.AdminityShop = {offers,units,fashion,register,attack,special,isFarm,farmConflict,pay,slow,draw,drawEffects,boosts,owned,setOwned};
})();

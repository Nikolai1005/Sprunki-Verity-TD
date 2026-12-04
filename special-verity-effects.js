(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetimes = {
    gum: 360, propeller: 250, bubble: 410, impact: 490, mimic: 440,
    iceHit: 270, iceBurst: 450, bomb: 470, magnet: 330,
    binary: 380, pumpkinBomb: 430, candyHit: 390, orbitRewind: 430, gingerStar: 560, parcelPay: 900,
    angelBomb: 650, speakerPulse: 360, freakLash: 1200, speedDash: 1500,
    remoteLaser: 270, remoteTeleport: 460, remoteBarrage: 650
  };
  const fullTurn = Math.PI * 2;
  const historyMs = 1300;

  // Only the new, timed attacks carry their age in co-op. A late snapshot
  // should show the remaining fire or tether without replaying the rush.
  const timedAttacks = new Set(['angelBomb','speakerPulse','freakLash','speedDash','remoteLaser','remoteTeleport','remoteBarrage']);
  const validPoint = point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);

  function lifespan(fx) {
    if (fx.kind === 'freakLash') {
      if (!fx.targets?.length) return 270;
      return Number.isFinite(fx.hold) ? Math.max(100, Math.min(1200, fx.hold * 1000)) : 1200;
    }
    return lifetimes[fx.kind];
  }

  function ageOf(battle,fx,now) {
    if (Number.isFinite(fx.battleStart) && Number.isFinite(battle.ticketBattleTime)) {
      return Math.max(0,(battle.ticketBattleTime-fx.battleStart)*1000);
    }
    return Math.max(0,(now-fx.started)*(fx.speed || 1));
  }

  function retained(battle,fx,now) {
    // The host sends a room snapshot every 500 ms. Short flashes must survive
    // between snapshots even after they have finished drawing locally.
    return now-fx.started<historyMs || ageOf(battle,fx,now)<lifespan(fx);
  }

  function emit(battle, kind, [px, py], details = {}) {
    if (!battle || !Object.hasOwn(lifetimes, kind)) return;
    const queue = battle.specialVerityEffects ||= [];
    if (queue.length >= 50) queue.shift();
    battle.specialVeritySeq=(battle.specialVeritySeq||0)+1;
    const fx={...details, id:battle.specialVeritySeq, kind, x:px, y:py, started:performance.now()};
    if (timedAttacks.has(kind) && Number.isFinite(battle.ticketBattleTime)) fx.battleStart=battle.ticketBattleTime;
    queue.push(fx);
  }

  function snapshot(battle) {
    const now=performance.now();
    const current=(battle.specialVerityEffects||[]).filter(fx=>retained(battle,fx,now)).slice(-16);
    if(current.length)return current.map(fx=>{
      const {started,battleStart,...record}=fx;
      if(timedAttacks.has(fx.kind)) {
        record.age=Math.round(ageOf(battle,fx,now));
        record.speed=battle.spd===2 ? 2 : 1;
      }
      return record;
    });
  }

  function receive(battle, records) {
    if(!Array.isArray(records))return;
    const queue=battle.specialVerityEffects ||= [];
    const now=performance.now();
    let head=battle.specialVerityReceived||0;
    for(const fx of records.slice(-16)){
      if(!fx||!Number.isSafeInteger(fx.id)||fx.id<=head||!Object.hasOwn(lifetimes,fx.kind)||
         !Number.isFinite(fx.x)||!Number.isFinite(fx.y))continue;
      const {id,kind,x,y}=fx;
      const candy=Number.isInteger(fx.candy)&&fx.candy>=0&&fx.candy<3?fx.candy:0;
      const radius=Number.isFinite(fx.radius)?Math.min(170,Math.max(1,fx.radius)):undefined;
      if(queue.length>=50)queue.shift();
      const speed = timedAttacks.has(kind) && fx.speed===2 ? 2 : 1;
      const duration=lifespan(fx);
      // A missed flash still gets one readable frame sequence on the guest.
      // Long-lived trails and holds keep their real remaining duration.
      const lastFrame=(kind==='speedDash' || kind==='freakLash' && fx.targets?.length) ? duration : duration*.68;
      const age=Number.isFinite(fx.age) ? (fx.age>=duration ? lastFrame : Math.max(0,fx.age)) : duration*.18;
      queue.push({id,kind,x,y,candy,radius,phase:fx.phase===true,small:fx.small===true,shield:fx.shield===true,
        from:validPoint(fx.from)?fx.from:undefined,targets:Array.isArray(fx.targets)?fx.targets.slice(0,8).filter(validPoint):undefined,
        route:kind==='speedDash' && validPoint(fx.route) ? fx.route : undefined,
        hold:kind==='freakLash' && Number.isFinite(fx.hold) ? fx.hold : undefined,
        speed,started:now-age/speed});
      head=id;
    }
    battle.specialVerityReceived=head;
  }

  function circle(ctx, px, py, radius, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.arc(px, py, Math.max(radius, .1), 0, fullTurn);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function line(ctx, color, width, ...points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  }

  function trail(ctx, fx, color, size, offset = 0) {
    const [sx,sy] = fx.from || [fx.x,fx.y];
    const distance = Math.hypot(fx.x-sx,fx.y-sy) || 1;
    const offsetX = (sy-fx.y)*offset/distance;
    const offsetY = (fx.x-sx)*offset/distance;
    line(ctx,color,size,[sx+offsetX,sy+offsetY],[fx.x+offsetX,fx.y+offsetY]);
  }

  function iceCrystal(ctx, radius) {
    const branch = radius*.28;
    for (let i=0;i<6;i++) {
      ctx.rotate(fullTurn/6);
      line(ctx,'#c7f7ff',1.8,[0,0],[radius,0]);
      line(ctx,'#e5ffff',1.35,[radius*.53,-branch],[radius*.73,0],[radius*.53,branch]);
    }
  }

  function ellipse(ctx,x,y,rx,ry,angle,fill,stroke,width=2) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,angle,0,fullTurn);
    if (fill) { ctx.fillStyle=fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
  }

  function angelBomb(ctx,fx,p) {
    const fall = 300 / lifetimes.angelBomb;
    const radius = fx.radius || 36;
    const still = reducedMotion.matches;
    if (p < fall) {
      const t = still ? .65 : p/fall;
      const height = (1-t*t)*Math.max(0,Math.min(62,fx.y-15));
      ellipse(ctx,fx.x,fx.y,10,3,0,'#61451c75','#fff3b27a',1);
      ctx.translate(fx.x,fx.y-height);
      for (const side of [-1,1]) {
        ctx.save();
        ctx.scale(side,1);
        ctx.beginPath(); ctx.moveTo(4,-2);
        ctx.quadraticCurveTo(13,-6,16,-14); ctx.quadraticCurveTo(18,-4,12,0);
        ctx.quadraticCurveTo(14,0,15,-1); ctx.quadraticCurveTo(12,5,6,5);
        ctx.closePath(); ctx.fillStyle='#fffcde'; ctx.fill();
        ctx.lineWidth=1.2; ctx.strokeStyle='#c89144'; ctx.stroke();
        ctx.restore();
      }
      circle(ctx,0,1,7,'#ffd56d','#a8622a',1.5);
      line(ctx,'#fffbea',1.5,[0,-3],[0,5]);
      line(ctx,'#fffbea',1.5,[-3,0],[3,0]);
      ellipse(ctx,0,-10,6,2,-.12,null,'#fff499',2);
    } else {
      const t = (p-fall)/(1-fall);
      const r = radius*(still ? .85 : .22+.78*t);
      ctx.globalAlpha *= 1-t*.88;
      circle(ctx,fx.x,fx.y,r,'#ffd97330','#ffe19a',2.4);
      for (let i=0;i<6;i++) {
        const a = i*fullTurn/6;
        line(ctx,'#fffae5',1.6,[fx.x+Math.cos(a)*r*.77,fx.y+Math.sin(a)*r*.77],
          [fx.x+Math.cos(a)*(r+2),fx.y+Math.sin(a)*(r+2)]);
      }
    }
  }

  function drawSpeaker(ctx,x,y) {
    ctx.fillStyle='#362718'; ctx.fillRect(x-7,y-14,14,23);
    ctx.strokeStyle='#e7b961'; ctx.lineWidth=1.6; ctx.strokeRect(x-7,y-14,14,23);
    circle(ctx,x,y-9,2,'#ffeeb1');
    circle(ctx,x,y+1,4.6,'#242b32','#ffe6a4',1.3);
    circle(ctx,x,y+1,1.7,'#d7ad64');
    ellipse(ctx,x,y-18,6,2,-.12,null,'#fee992',1.3);
  }

  function speakerPulse(ctx,fx,p) {
    const r=(fx.radius || 35)*(reducedMotion.matches ? .85 : .18+.82*p);
    ctx.globalAlpha *= 1-.82*p;
    circle(ctx,fx.x,fx.y,r,null,'#fff0bb',2.4);
    circle(ctx,fx.x,fx.y,r*.73,null,'#f3bb64',1.4);
    for(const [x,y] of fx.targets || []) circle(ctx,x,y,4,'#ffedd17a','#ffe5a7',1.2);
  }

  function freakLash(ctx,fx,p) {
    const [x,y]=fx.from || [fx.x,fx.y];
    const held=fx.targets?.[0];
    const still=reducedMotion.matches;
    // During a grab the tongue stays wrapped at the actual new road position.
    const reach=(held || still) ? 1 : Math.sin(Math.PI*(.1+.8*p));
    const shift=held ? (still ? 1 : Math.min(1,p*6)) : 0;
    const tx=x+(fx.x-x)*reach+((held?.[0] ?? fx.x)-fx.x)*shift;
    const ty=y+(fx.y-y)*reach+((held?.[1] ?? fx.y)-fx.y)*shift;
    ctx.globalAlpha *= 1-Math.max(0,(p-.8)*4);
    ctx.beginPath(); ctx.moveTo(x,y-2);
    ctx.quadraticCurveTo((x+tx)/2,(y+ty)/2+(held?3:7),tx,ty);
    ctx.strokeStyle=fx.phase?'#6a2854':'#874859'; ctx.lineWidth=6; ctx.stroke();
    ctx.strokeStyle=fx.phase?'#f587c8':'#ff91a9'; ctx.lineWidth=3.2; ctx.stroke();
    if (held) ellipse(ctx,tx,ty,8,4,-.23,null,'#ff97c7',2.8);
    else circle(ctx,tx,ty,3,'#ffacc1');
  }

  const dashShapes=new WeakMap();
  function dashShape(fx) {
    let shape=dashShapes.get(fx);
    if (shape) return shape;
    const home=fx.from || [fx.x,fx.y];
    let road=[home,[fx.x,fx.y]];
    if (fx.route && window.segs?.length && typeof window.pos==='function') {
      const last=window.segs[window.segs.length-1];
      const limit=last[3]+last[2];
      const distances=fx.route.map(d=>Math.max(0,Math.min(limit,d)));
      const [a,b]=distances;
      const bends=window.segs.filter(seg=>seg[3]>Math.min(a,b) && seg[3]<Math.max(a,b)).map(seg=>seg[0]);
      if (a>b) bends.reverse();
      road=[window.pos(a),...bends,window.pos(b)];
    }
    const route=fx.route ? [home,...road,home] : [...road,home];
    const legs=[];
    let length=0;
    for (let i=1;i<route.length;i++) {
      const [x,y]=route[i-1], dx=route[i][0]-x, dy=route[i][1]-y;
      const size=Math.hypot(dx,dy);
      if (size>0) legs.push({x,y,dx,dy,size,start:length});
      length+=size;
    }
    shape={road,legs,length};
    dashShapes.set(fx,shape);
    return shape;
  }

  function dashTime(fx) { return fx.route ? 650 : 300; }
  function dashing(battle,tower) {
    if (reducedMotion.matches || tower.k!=='speedity') return false;
    const now=performance.now();
    return !!battle.specialVerityEffects?.some(fx=>fx.kind==='speedDash' && fx.from?.[0]===tower.x &&
      fx.from[1]===tower.y && ageOf(battle,fx,now)<dashTime(fx));
  }

  function speedDash(ctx,fx,p) {
    const {road,legs,length}=dashShape(fx);
    const empowered=fx.phase;
    const moving=!reducedMotion.matches;
    ctx.save();
    ctx.globalAlpha *= (empowered?.85:.7)*(1-.9*p);
    if (empowered && road.length===2 && road[0][0]===road[1][0] && road[0][1]===road[1][1]) {
      circle(ctx,...road[0],8,'#fc6536','#ffce71',2);
    }
    line(ctx,empowered?'#f14b28':'#f7652d',empowered?9:5,...road);
    line(ctx,'#ffc554',empowered?3.5:2,...road);
    // Keep ember count independent of enemies and wave size.
    for(let i=1;i<road.length;i++) {
      const [x,y]=road[i-1], dx=road[i][0]-x, dy=road[i][1]-y;
      const count=Math.min(8,Math.floor(Math.hypot(dx,dy)/24));
      for(let j=1;j<=count;j++) {
        const t=j/(count+1), ex=x+dx*t, ey=y+dy*t;
        const h=(empowered?8:6)+(moving?Math.sin(p*8+i+j)*1.6:0);
        const lean=(i+j)%2 ? 2 : -1;
        ctx.beginPath(); ctx.moveTo(ex-3,ey+1);
        ctx.quadraticCurveTo(ex-4,ey-h*.4,ex+lean,ey-h);
        ctx.quadraticCurveTo(ex+lean-1,ey-h*.5,ex+2,ey-h*.55);
        ctx.quadraticCurveTo(ex+4,ey,ex+1,ey+1);
        ctx.closePath(); ctx.fillStyle=empowered?'#ff9b32':'#ffb03d'; ctx.fill();
        line(ctx,'#ffdf89',1.2,[ex,ey],[ex+lean*.5,ey-h*.45]);
      }
    }
    ctx.restore();
    const t=p*lifetimes.speedDash/dashTime(fx);
    if (!moving || t>=1 || !legs.length) return;
    const dist=t*length;
    const leg=legs.find(l=>l.start+l.size>=dist) || legs[legs.length-1];
    const f=Math.min(1,(dist-leg.start)/leg.size);
    const px=leg.x+leg.dx*f, py=leg.y+leg.dy*f;
    ctx.translate(px,py);
    if(leg.dx<0)ctx.scale(-1,1);
    const image=window.IM?.[fx.phase?'speedity2':'speedity1'];
    if(image?.complete && image.naturalWidth) ctx.drawImage(image,-18,-26,36,36);
    else {
      circle(ctx,0,-7,11,'#ff9d24','#b95420',1.6);
      ellipse(ctx,1,-9,10,3,0,'#9b512a','#ffe5aa',1.5);
    }
  }

  function portal(ctx,x,y,r,color) {
    ellipse(ctx,x,y,r*.54,r,-.22,'#171436dc',color,2.1);
    ellipse(ctx,x,y,r*.31,r*.72,-.22,null,'#c0dfff',1.1);
  }

  function remoteLaser(ctx,fx,p) {
    const target=[fx.x,fx.y], from=fx.from || target;
    ctx.globalAlpha *= 1-.8*p;
    if (fx.phase && fx.targets?.length===2) {
      line(ctx,'#76a3d8',1.5,from,target);
      line(ctx,'#418acd',6,...fx.targets);
      line(ctx,'#d9feff',2.3,...fx.targets);
    } else {
      line(ctx,'#4e9ecb',4.6,from,target);
      line(ctx,'#e1ffff',1.6,from,target);
    }
    circle(ctx,...target,3.8,'#ecfeff','#6bcff4',1.2);
  }

  function remoteTeleport(ctx,fx,p) {
    const target=fx.targets?.[0];
    const radius=reducedMotion.matches ? 10 : 6+5*Math.sin(Math.PI*p);
    ctx.globalAlpha *= 1-.5*p;
    portal(ctx,fx.x,fx.y,radius,'#be9eff');
    if(target) {
      ctx.setLineDash([3,5]);
      line(ctx,'#c6adff',1,[fx.x,fx.y],target);
      ctx.setLineDash([]);
      portal(ctx,...target,radius,'#7beeff');
    }
  }

  function remoteBarrage(ctx,fx,p) {
    const targets=fx.targets || [];
    const still=reducedMotion.matches;
    if(p<.65) portal(ctx,fx.x,fx.y,11,'#8de6ff');
    for(let i=0;i<targets.length;i++) {
      const [tx,ty]=targets[i];
      const start=(i%3)*.07;
      if(p<start)continue;
      const t=Math.min(1,(p-start)/.5);
      if(t<1 && !still) {
        const arc=Math.min(62,14+Math.hypot(tx-fx.x,ty-fx.y)*.25);
        const pointAt = f=>[fx.x+(tx-fx.x)*f,fx.y+(ty-fx.y)*f-Math.sin(Math.PI*f)*arc];
        const tip=pointAt(t);
        line(ctx,'#87dfff',2.5,pointAt(Math.max(0,t-.11)),tip);
        circle(ctx,...tip,3.2,'#fff1c4');
      } else {
        const t2=Math.max(0,(p-start-.5)/(.5-start));
        ctx.save();ctx.globalAlpha*=1-t2*.9;
        circle(ctx,tx,ty,(still?9:4+t2*13),'#8edbff35','#a0e9ff',1.8);
        ctx.restore();
      }
    }
  }

  const effects = {
    gum(ctx, fx, p) {
      trail(ctx, fx, '#ff92c9', 2);
      ctx.translate(fx.x,fx.y);
      for (let i=0;i<5;i++) {
        const a=i*fullTurn/5+p*.25;
        circle(ctx,Math.cos(a)*p*13,Math.sin(a)*p*12,4-p*2,'#ffb9e8','#ff78bd',1);
      }
    },
    propeller(ctx, fx, p) {
      trail(ctx,fx,'#ffdc62',2,3);
      trail(ctx,fx,'#fff5b0',1,-3);
      ctx.translate(fx.x,fx.y);
      ctx.rotate(p*fullTurn*2);
      for (let i=0;i<3;i++) {
        ctx.rotate(fullTurn/3);
        line(ctx,'#fff09a',3,[0,0],[12+p*7,0]);
      }
    },
    bubble(ctx, fx, p) {
      const radius = (fx.radius || 60)*(.35+.65*p);
      circle(ctx,fx.x,fx.y,radius,'#ffc4e238','#ffd3e9',2.5);
      circle(ctx,fx.x-radius*.34,fx.y-radius*.5,radius*.14,'#fff5f9b0');
      if(fx.shield) {
        for(let i=0;i<6;i++) {
          const a=i*fullTurn/6;
          const px=fx.x+Math.cos(a)*radius*.65,py=fx.y+Math.sin(a)*radius*.65;
          line(ctx,'#fff1c7',2,[px-3,py+4],[px,py-4],[px+3,py+1]);
        }
      }
    },
    impact(ctx, fx, p) {
      ctx.translate(fx.x,fx.y);
      const color=fx.phase?'#ddbbff':'#ffe69a';
      const size=60*(.23+.77*p);
      circle(ctx,0,0,size,null,color,3);
      for(let i=0;i<7;i++) {
        ctx.rotate(fullTurn/7);
        line(ctx,color,2,[size*.25,-2],[size*.63,4],[size,0]);
      }
    },
    mimic(ctx, fx, p) {
      ctx.translate(fx.x,fx.y);
      const size = 10 + p*(fx.radius || 103);
      circle(ctx,0,0,size,null,'#d4abff');
      ctx.rotate(.65);
      for(let i=0;i<4;i++) {
        ctx.rotate(fullTurn/4);
        line(ctx,'#f2dfff',1.8,[size-9,-6],[size+2,0],[size-9,6]);
      }
    },
    iceHit(ctx, fx, p) {
      trail(ctx,fx,'#c5f6ff',1.8);
      ctx.translate(fx.x,fx.y);
      ctx.rotate(p*.3);
      iceCrystal(ctx,7+p*7);
    },
    iceBurst(ctx, fx, p) {
      ctx.translate(fx.x,fx.y);
      circle(ctx,0,0,(fx.radius || 25)*(.25+.75*p),'#95e8ff28','#c9fcff',1.4);
      iceCrystal(ctx,14+p*13);
      if(fx.phase) {
        for(let i=0;i<6;i++) {
          ctx.rotate(fullTurn/6);
          ctx.translate(27+p*17,0);
          iceCrystal(ctx,5+p*4);
          ctx.translate(-(27+p*17),0);
        }
      }
    },
    bomb(ctx, fx, p) {
      ctx.translate(fx.x,fx.y);
      const radius=(fx.radius || 48)*(.2+.8*p);
      circle(ctx,0,0,radius,'#ffaa4940',fx.small?'#ffd062':'#ffb85b',2.5);
      for(let i=0;i<(fx.small?4:8);i++) {
        ctx.rotate(fullTurn/(fx.small?4:8));
        line(ctx,'#ffdf91',2,[radius*.86,0],[radius+6,-3]);
      }
      circle(ctx,0,0,Math.max(1,8*(1-p)),fx.small?'#ffcd72':'#fff0b8');
    },
    magnet(ctx, fx, p) {
      const from=fx.from || [fx.x,fx.y];
      for(const [i,target] of (fx.targets || [[fx.x,fx.y]]).entries()){
        const dx=target[0]-from[0],dy=target[1]-from[1];
        const d=Math.hypot(dx,dy)||1;
        const nx=-dy/d,ny=dx/d;
        for(let side of [-1,1]) {
          const color=side<0?'#99cbff':'#ff8b89';
          const sway=(5+3*Math.sin(p*fullTurn+i))*side;
          line(ctx,color,1.8,[...from],[from[0]+dx*.55+nx*sway,from[1]+dy*.55+ny*sway],target);
        }
        circle(ctx,target[0],target[1],5+p*11,null,'#eaf1ff',1.4);
      }
    },
    binary(ctx, fx, p) {
      for(let i=0;i<3;i++) {
        const light=Math.max(0,1-Math.abs(p-i*.28)*2);
        if(!light)continue;
        ctx.save();
        ctx.globalAlpha*=light;
        trail(ctx,fx,i%2?'#f0ffe9':'#6dff9f',2,(i-1)*8);
        ctx.fillStyle=i%2?'#efffed':'#89ffc1';
        ctx.font='bold 11px monospace';
        ctx.fillText(i%2?'0':'1',fx.x+10+(i-1)*6,fx.y-15-p*15);
        ctx.restore();
      }
    },
    pumpkinBomb(ctx, fx, p) {
      trail(ctx,fx,'#70ffa1',1.5);
      ctx.translate(fx.x,fx.y);
      const radius=(fx.radius || 60)*(.13+.87*p);
      circle(ctx,0,0,radius,'#70ff7f20','#ffc07a',2.2);
      const pumpkin = 13*(1-p*.55);
      circle(ctx,-pumpkin*.45,0,pumpkin*.8,'#ff9b56');
      circle(ctx,pumpkin*.45,0,pumpkin*.8,'#ff9b56');
      circle(ctx,0,0,pumpkin,'#ffb675','#ffc77c',1);
      ctx.fillStyle='#15372c';
      ctx.fillRect(-2,-pumpkin-5,4,6);
      ctx.fillRect(-pumpkin*.49,-2,4,3);
      ctx.fillRect(pumpkin*.20,-2,4,3);
    },
    candyHit(ctx,fx,p) {
      ctx.translate(fx.x,fx.y);
      const color = ['#b2ff85','#ff85b4','#ffc18f'][fx.candy];
      const size = 7+p*3;
      if(fx.phase) circle(ctx,0,0,8+42*p,null,color,1.5);
      if (fx.candy===0) {
        circle(ctx,0,0,size,color);
        line(ctx,color,2,[-size,0],[-size*1.7,-5],[-size*1.7,5],[-size,0]);
        line(ctx,color,2,[size,0],[size*1.7,-5],[size*1.7,5],[size,0]);
      } else if (fx.candy===1) {
        line(ctx,'#fff4ea',2,[0,0],[0,size*1.7]);
        circle(ctx,0,-3,size,color,'#fff4ea',1.4);
        circle(ctx,0,-3,size*.48,null,'#fff4ea',1.3);
      } else {
        ctx.fillStyle=color;
        ctx.fillRect(-size,-size*.66,size*2,size*1.32);
        line(ctx,'#a95930',1.4,[-size,0],[size,0]);
        line(ctx,'#a95930',1.4,[0,-size*.66],[0,size*.66]);
      }
    },
    gingerStar(ctx,fx,p) { LanternUnits.drawThrow(ctx,fx,reducedMotion.matches?.74:p); },
    parcelPay(ctx,fx,p) { LanternUnits.drawIncome(ctx,fx,p); },
    angelBomb, speakerPulse, freakLash, speedDash, remoteLaser, remoteTeleport, remoteBarrage,
    orbitRewind(ctx,fx,p) {
      trail(ctx,fx,'#9bfff1',3);
      ctx.translate(fx.x,fx.y);
      ctx.rotate(-p*2.7);
      circle(ctx,0,0,8+9*p,null,'#b3fff4');
      line(ctx,'#fff7c0',2,[0,-9],[0,0],[-6,3]);
    }
  };

  function draw(ctx,battle) {
    if (!battle) return;
    for (const tower of battle.units || []) {
      if (tower.k === 'godverity' && Array.isArray(tower.godSpeakers)) {
        ctx.save();
        for (const point of tower.godSpeakers.slice(0,2)) {
          if (validPoint(point)) drawSpeaker(ctx,...point);
        }
        ctx.restore();
      } else if (tower.k === 'nerdity' && tower.nerdCharging) {
        ctx.save();
        const charge=tower.nerdStatus || tower;
        const ratio=Math.max(0,Math.min(1,(charge.energy ?? tower.nerdEnergy ?? 0)/(charge.cap || 255)));
        portal(ctx,tower.x,tower.y-16,12+3*ratio,'#5de5ff');
        if (ratio>0) circle(ctx,tower.x,tower.y-16,1.3+2.2*ratio,'#e1ffff');
        ctx.restore();
      }
    }
    if (!battle.specialVerityEffects?.length) return;
    const now=performance.now();
    battle.specialVerityEffects=battle.specialVerityEffects.filter(fx=>retained(battle,fx,now));
    for(const fx of battle.specialVerityEffects){
      const progress=ageOf(battle,fx,now)/lifespan(fx);
      if(progress>=1)continue;
      ctx.save();
      ctx.lineCap='round';
      ctx.lineJoin='round';
      ctx.globalAlpha=timedAttacks.has(fx.kind) ? 1 : 1-progress*.85;
      effects[fx.kind](ctx,fx,reducedMotion.matches && !timedAttacks.has(fx.kind) ? .4 : progress);
      ctx.restore();
    }
  }

  window.SpecialVerityEffects={emit,draw,snapshot,receive,dashing};
})();

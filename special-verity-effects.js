(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetimes = {
    gum: 360, propeller: 250, bubble: 410, impact: 490, mimic: 440,
    iceHit: 270, iceBurst: 450, bomb: 470, magnet: 330,
    binary: 380, pumpkinBomb: 430, candyHit: 390, orbitRewind: 430, gingerStar: 560, parcelPay: 900,
    judgement: 420, scan: 320, lash: 320, slipstream: 180
  };
  const fullTurn = Math.PI * 2;
  const historyMs = 1300;

  function emit(battle, kind, [px, py], details = {}) {
    if (!battle || !Object.hasOwn(lifetimes, kind)) return;
    const queue = battle.specialVerityEffects ||= [];
    if (queue.length >= 50) queue.shift();
    battle.specialVeritySeq=(battle.specialVeritySeq||0)+1;
    queue.push({...details, id:battle.specialVeritySeq, kind, x:px, y:py, started:performance.now()});
  }

  function snapshot(battle) {
    const now=performance.now();
    const current=(battle.specialVerityEffects||[]).filter(fx=>now-fx.started<historyMs).slice(-16);
    if(current.length)return current.map(({started,...fx})=>fx);
  }

  function receive(battle, records) {
    if(!Array.isArray(records))return;
    const queue=battle.specialVerityEffects ||= [];
    const now=performance.now();
    const validPoint=point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite);
    let head=battle.specialVerityReceived||0;
    for(const fx of records.slice(-16)){
      if(!fx||!Number.isSafeInteger(fx.id)||fx.id<=head||!Object.hasOwn(lifetimes,fx.kind)||
         !Number.isFinite(fx.x)||!Number.isFinite(fx.y))continue;
      const {id,kind,x,y}=fx;
      const candy=Number.isInteger(fx.candy)&&fx.candy>=0&&fx.candy<3?fx.candy:0;
      const radius=Number.isFinite(fx.radius)?Math.min(170,Math.max(1,fx.radius)):undefined;
      if(queue.length>=50)queue.shift();
      queue.push({id,kind,x,y,candy,radius,phase:fx.phase===true,small:fx.small===true,shield:fx.shield===true,
        from:validPoint(fx.from)?fx.from:undefined,targets:Array.isArray(fx.targets)?fx.targets.slice(0,8).filter(validPoint):undefined,
        started:now-lifetimes[kind]*.18});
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
    judgement(ctx,fx,p) {
      trail(ctx,fx,'#fff2bb',fx.small?1.5:3);
      if(fx.small)return;
      for(const [x,y] of fx.targets || []) {
        line(ctx,'#ffcb64',2,[fx.x,fx.y],[x,y-12],[x,y]);
        circle(ctx,x,y,3+p*6,null,'#fff4c4',1.5);
      }
      ctx.beginPath();
      ctx.ellipse(fx.x,fx.y-15,12+p*5,4+p*2,-.18,0,fullTurn);
      ctx.strokeStyle='#ffe77e';ctx.lineWidth=2.5;ctx.stroke();
    },
    scan(ctx,fx,p) {
      trail(ctx,fx,fx.small?'#84cded':'#b8f5ff',fx.small?1:2.4);
      const gap=(fx.small?6:11)*(1-p*.45);
      ctx.translate(fx.x,fx.y);
      for(let i=0;i<4;i++){
        ctx.rotate(Math.PI/2);
        line(ctx,'#83ecff',2,[gap*.45,gap],[gap,gap],[gap,gap*.45]);
      }
      if(!fx.small)line(ctx,'#e1fbff',1.5,[-gap,0],[gap,0]);
    },
    lash(ctx,fx,p) {
      const [x,y]=fx.from || [fx.x,fx.y];
      const pull=.7+.3*Math.sin(p*Math.PI);
      const tip=[x+(fx.x-x)*pull,y+(fx.y-y)*pull];
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.quadraticCurveTo((x+tip[0])/2,(y+tip[1])/2+7*(1-p),...tip);
      ctx.strokeStyle=fx.phase?'#be7bab':'#f186a0';ctx.lineWidth=fx.small?3:4;ctx.stroke();
      circle(ctx,...tip,2.7,'#ffc1cd');
      for(const [tx,ty] of fx.targets || []) {
        ctx.beginPath();ctx.ellipse(tx,ty+3,7+p*4,3+p*2,0,0,fullTurn);
        ctx.strokeStyle='#f8b1ce';ctx.lineWidth=1.5;ctx.stroke();
      }
    },
    slipstream(ctx,fx,p) {
      const [x,y]=fx.from || [fx.x,fx.y];
      const front=Math.min(1,.2+p*1.7), back=Math.max(0,front-.32);
      const dx=fx.x-x,dy=fx.y-y;
      ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
      const length=Math.hypot(dx,dy);
      line(ctx,'#ffd77d',fx.small?2:3,[back*length,0],[front*length,0]);
      if(!fx.small) {
        for(const offset of [-3.5,3.5])
          line(ctx,'#ff9437',1.5,[back*length-4,offset],[front*length-3,offset*.45]);
      }
    },
    orbitRewind(ctx,fx,p) {
      trail(ctx,fx,'#9bfff1',3);
      ctx.translate(fx.x,fx.y);
      ctx.rotate(-p*2.7);
      circle(ctx,0,0,8+9*p,null,'#b3fff4');
      line(ctx,'#fff7c0',2,[0,-9],[0,0],[-6,3]);
    }
  };

  function draw(ctx,battle) {
    if (!battle?.specialVerityEffects?.length) return;
    const now=performance.now();
    battle.specialVerityEffects=battle.specialVerityEffects.filter(fx=>now-fx.started<historyMs);
    for(const fx of battle.specialVerityEffects){
      const progress=(now-fx.started)/lifetimes[fx.kind];
      if(progress>=1)continue;
      ctx.save();
      ctx.lineCap='round';
      ctx.lineJoin='round';
      ctx.globalAlpha=1-progress*.85;
      effects[fx.kind](ctx,fx,reducedMotion.matches?.4:progress);
      ctx.restore();
    }
  }

  window.SpecialVerityEffects={emit,draw,snapshot,receive};
})();

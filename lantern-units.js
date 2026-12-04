(() => {
  'use strict';

  const splash = {radii:[44, 54], targets:[2, 3], fraction:.45};
  const farm = {income:[30, 56, 85], festiveBonus:[10, 14, 20], upgrades:[155, 225]};
  const units = {
    gingerbreadity:{n:'Gingerbreadity',rar:'Epic',limited:true,cost:290,dmg:25,rate:1.10,rng:108,col:'#db9357',
      ability:'Взрывная глазурь',d:'Бросает пряничную звезду. Цель получает полный урон, до двух Шумов в радиусе 44 — ещё по 45%. Во второй фазе взрыв достаёт до трёх соседей в радиусе 54.'},
    santafarmity:{n:'SantaFarmity',rar:'Epic',limited:true,unique:true,cost:245,dmg:0,rate:1,rng:0,col:'#64af83',
      ability:'Праздничная ярмарка',d:'За завершённую волну приносит владельцу 30 / 56 / 85 монет раунда. Каждую четвёртую волну добавляет 10 / 14 / 20. Улучшения стоят 155 и 225. Фермы Cashity и SantaFarmity занимают один общий слот на команду.'}
  };

  function star(c, x, y, size, phase) {
    c.save();c.translate(x,y);
    const points=[];
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5-Math.PI/2, r=size*(i%2?.54:1);
      points.push([Math.cos(a)*r,Math.sin(a)*r]);
    }
    thPoly(c,points,phase?'#8f492e':'#c78047','#652f22',1.8);
    c.scale(.72,.72);
    thPoly(c,points,null,'#fff2d6',1.8);
    thEllipse(c,0,0,size*.14,size*.14,phase?'#69d6a5':'#d74447');
    c.restore();
  }

  function portrait(c, key, phase) {
    const second=phase===2, baker=key==='gingerbreadity';
    const ink='#33252e', cream='#fff3d4', green='#306d56', red='#bb414a';
    c.save();c.translate(72,79);c.lineJoin='round';c.lineCap='round';
    thEllipse(c,0,49,44,5,'#30213542');
    const skin=c.createRadialGradient(-14,-16,3,3,9,47);
    skin.addColorStop(0,baker?'#fabe82':'#ffdc96');
    skin.addColorStop(1,baker?'#b7673b':'#e79a57');
    thEllipse(c,0,3,43,43,ink);thEllipse(c,0,3,40,40,skin);
    if(baker){
      const shape=second?'M-41 -20 Q-67 -36 -48 -47 Q-60 -66 -38 -68 Q-23 -78 -10 -60 Q-2 -81 15 -71 Q33 -76 38 -62 Q61 -52 43 -35 L34 -17 Z':
        'M-39 -18 Q-61 -34 -44 -46 Q-48 -60 -31 -61 Q-18 -74 -6 -57 Q8 -70 21 -56 Q39 -62 47 -48 Q60 -32 38 -24 L33 -17 Z';
      const cap=new Path2D(shape);
      c.fillStyle=second?'#ffe9b6':'#fff7e2';c.fill(cap);c.lineWidth=3;c.strokeStyle=ink;c.stroke(cap);
      thPoly(c,[[-40,-27],[36,-31],[36,-16],[-36,-12]],second?red:green,ink,2.4);
      thPoly(c,[[-32,26],[-18,34],[0,30],[22,31],[34,23],[23,40],[-8,45],[-29,37]],cream,ink,2);
      star(c,30,-25,second?13:9,second);
      c.strokeStyle='#a97a53';c.lineWidth=2;
      for(const x of [-21,0,20]){
        c.beginPath();c.moveTo(x,-35);c.quadraticCurveTo(x-3,-42,x-1,-47);c.stroke();
      }
      if(second){
        // A striped piping bag and a second star distinguish the master confectioner in the field.
        thPoly(c,[[-31,27],[-52,15],[-61,5],[-44,3],[-32,14]],'#faf1ce',ink,2);
        thPoly(c,[[-52,15],[-56,10],[-45,4],[-41,8]],red);
        star(c,-29,26,10,true);
      }
      for(const sign of [-1,1]){
        for(let i=0;i<3;i++)thEllipse(c,sign*(24+i*3),13-(i%2)*2,1.3,1.3,'#894726');
      }
    }else{
      const sack=new Path2D('M-25 34 Q-50 47 -57 39 Q-68 25 -49 5 L-54 -3 L-38 -1 L-32 -5 Q-40 7 -31 14 Z');
      c.fillStyle=second?'#bd4554':'#93704a';c.fill(sack);c.strokeStyle=ink;c.lineWidth=2.7;c.stroke(sack);
      thPoly(c,[[-38,-29],[-27,-48],[-4,-61],[15,-57],[36,-39],[46,-34],[42,-23],[20,-34],[8,-35],[-5,-25]],red,ink,3);
      thPoly(c,[[-38,-30],[-12,-35],[26,-26],[35,-14],[17,-20],[-10,-22],[-37,-17]],cream,ink,2.4);
      thEllipse(c,45,-29,7,7,ink);thEllipse(c,45,-29,5.5,5.5,cream);
      thPoly(c,[[-33,18],[-18,21],[-7,19],[0,23],[9,19],[20,21],[33,17],[29,36],[16,39],[3,48],[-7,41],[-19,41],[-28,34]],cream,ink,2);
      thPoly(c,[[-32,33],[-14,41],[15,40],[31,32],[25,44],[33,51],[20,51],[12,45],[-11,47],[-32,40]],green,ink,2);
      thPoly(c,[[-51,27],[-47,16],[-44,21],[-40,14],[-36,25]],'#4d9565',ink,1.3);
      if(second){
        thPoly(c,[[14,-44],[29,-56],[28,-43],[39,-47],[35,-35],[25,-30]],green,ink,1.6);
        for(const [x,y] of [[22,-37],[27,-34],[20,-32]])thEllipse(c,x,y,2.4,2.4,'#f26c62');
        star(c,-28,-26,9,true);star(c,-48,23,9,false);
        thPoly(c,[[9,40],[16,39],[19,49],[7,49]],'#ffc553',ink,1.6);
        thEllipse(c,13,51,2,2,cream);
      }
    }
    for(const sign of [-1,1]){
      thEllipse(c,sign*14,1,4.7,7,ink);thEllipse(c,sign*14-1,-1,1.2,1.8,'#fffbe9');
    }
    c.beginPath();c.moveTo(-10,14);c.quadraticCurveTo(0,23,11,13);c.strokeStyle=ink;c.lineWidth=3;c.stroke();
    c.restore();
  }

  function register() {
    for(const [key,unit] of Object.entries(units)){
      TY[key]=unit; RA[key]=unit.rar; EXU.push(key);
      MKNS[key]='лимитированный Верити лавки Базы Фонаря';
      for(const phase of [1,2]){
        const canvas=thCanvas(144,144), image=new Image(), id=key+phase;
        portrait(canvas.getContext('2d'),key,phase);
        IMG[id]=canvas.toDataURL();image.src=IMG[id];IM[id]=image;
      }
    }
  }

  function attack(tower, target, damage, point, phaseTwo) {
    const phase=Number(Boolean(phaseTwo)), radius=splash.radii[phase], neighbors=[];
    // Select before impact so newborn splitters cannot be hit by their parent's explosion.
    for(const enemy of G.en){
      if(enemy===target||enemy.dead||enemy.po||inv(enemy))continue;
      const [x,y]=pos(enemy.d), distance=Math.hypot(x-point[0],y-point[1]);
      if(distance<=radius)neighbors.push({enemy,distance});
    }
    neighbors.sort((a,b)=>a.distance-b.distance||b.enemy.d-a.enemy.d);
    hit(target,damage);
    for(const {enemy} of neighbors.slice(0,splash.targets[phase]))hit(enemy,damage*splash.fraction);
    SpecialVerityEffects.emit(G,'gingerStar',point,{from:[tower.x,tower.y-7],radius,phase:Boolean(phase)});
  }

  function drawThrow(c,fx,p){
    if(p<.44){
      const u=p/.44, [x,y]=fx.from||[fx.x,fx.y];
      c.translate(x+(fx.x-x)*u,y+(fx.y-y)*u-19*Math.sin(Math.PI*u));c.rotate(u*3.1);
      star(c,0,0,8.5,fx.phase);
      return;
    }
    const u=(p-.44)/.56;
    c.translate(fx.x,fx.y);
    c.beginPath();c.arc(0,0,5+(fx.radius-5)*u,0,Math.PI*2);
    c.lineWidth=2.7-u;c.strokeStyle=fx.phase?'#ffe683':'#fff0c1';c.stroke();
    for(let i=0;i<8;i++){
      const angle=Math.PI*i/4+.2, distance=(6+(fx.radius-6)*u)*(.70+.1*(i%3));
      const x=Math.cos(angle)*distance,y=Math.sin(angle)*distance;
      if(i%3===0)star(c,x,y,4.8-u*1.8,fx.phase);
      else thEllipse(c,x,y,3.8-u,2.4,['#b96132','#fae5c4','#d64a50','#77bd77'][i%4],angle);
    }
  }

  function drawIncome(c,fx,p) {
    c.translate(fx.x,fx.y-15-17*p);
    for(let i=0;i<3;i++){
      const x=(i-1)*11,y=i%2*4;
      c.fillStyle=i%2?'#b94548':'#328368';c.fillRect(x-4,y-4,9,8);
      c.fillStyle='#ffdc7f';c.fillRect(x-1,y-4,2,8);c.fillRect(x-4,y-1,9,2);
    }
  }

  window.LanternUnits={units,farm,register,attack,drawThrow,drawIncome};
})();

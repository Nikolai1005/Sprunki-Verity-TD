(() => {
  'use strict';

  const W = 900, H = 440;
  const ink = '#182b34', gold = '#ffcb68', cream = '#fff2cd';
  const red = '#b54142', pine = '#1c6657';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const backdrops = new Map();
  const outlines = new Map();
  let sleighSprite;
  const houseColors = ['#b6554e', '#388375', '#c18e50'];

  function box(c,x,y,w,h,fill) {
    c.fillStyle=fill; c.fillRect(x,y,w,h);
  }
  function oval(c,x,y,rx,ry,fill) {
    c.fillStyle=fill;
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2); c.fill();
  }
  function path(c,d,fill,edge,width=2) {
    let p=outlines.get(d);
    if(!p){
      p=new Path2D(d);
      if(outlines.size>=256)outlines.delete(outlines.keys().next().value);
      outlines.set(d,p);
    }
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
  }
  function line(c,x,y,xx,yy,color,width=1) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(xx,yy);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function shade(c,y,h,top,bottom) {
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,top);g.addColorStop(1,bottom);return g;
  }
  function place(c,x,y,s,fn) {
    c.save();c.translate(x,y);c.scale(s,s);fn();c.restore();
  }
  function glint(c,x,y,r,color=cream) {
    place(c,x,y,r,()=>path(c,'M0 -1 Q.1 -.13 .8 0 Q.1 .14 0 1 Q-.1 .14 -.8 0 Q-.12 -.14 0 -1Z',color));
  }
  function halo(c,x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,'#ffd57f00');
    box(c,x-r,y-r,2*r,2*r,g);
  }
  function sky(c) {
    box(c,0,0,W,H,shade(c,0,H,'#102b39','#4e7777'));
    halo(c,716,67,140,'#fbd99d4d');
    oval(c,716,65,28,28,'#ffecb6');
    oval(c,730,56,22,22,'#476263');
    for(let i=0;i<38;i++){
      const x=(i*119+41)%W, y=(i*53+10)%173;
      if(i%7===0)glint(c,x,y,4,'#ffe6b7');
      else oval(c,x,y,1.3,1.3,'#d7e8d5');
    }
    path(c,'M0 184 Q85 128 168 165 T336 126 T502 142 T656 128 T900 119 V440 H0Z','#365e64');
    path(c,'M0 190 Q99 175 190 185 T351 166 T540 157 T694 181 T900 151 V440 H0Z','#294e52');
  }
  function ground(c,y=286) {
    c.save();c.translate(0,y-286);
    path(c,'M0 274 Q130 247 249 270 T482 262 T699 269 T900 260 V500 H0Z','#a5c7c4');
    path(c,'M0 306 Q151 278 290 299 T541 287 T900 292 V500 H0Z',shade(c,276,175,'#c7dcd5','#729f9f'));
    path(c,'M0 368 Q155 329 342 345 T644 330 T900 342 V380 Q784 353 661 356 T353 363 T0 393Z','#d4e4db');
    path(c,'M0 413 Q151 381 261 390 T527 381 T744 375 T900 365 V377 Q764 402 604 390 T330 409 T0 427Z','#8eb5b0');
    c.restore();
  }
  function stringLights(c,x,y,width,sag,n) {
    c.save();c.translate(x,y);
    path(c,'M0 0 Q'+width/2+' '+sag+' '+width+' 0',null,'#273b3e',2.4);
    for(let i=0;i<n;i++) {
      const t=(i+.5)/n, xx=t*width, yy=2*sag*t*(1-t);
      line(c,xx,yy,xx,yy+4,'#273b3e',1.8);
      oval(c,xx,yy+6,3,4.4,[gold,'#f5d6a4','#dd7574','#76d6a2'][i%4]);
    }
    c.restore();
  }
  function fir(c,x,y,s,decor=false) {
    place(c,x,y,s,()=>{
      box(c,-5,-16,10,19,'#78584a');
      path(c,'M0 -117 L-17 -83 L-10 -85 L-32 -54 L-22 -58 L-43 -22 L-31 -26 L-49 -7 Q-31 0 0 -6 Q24 0 49 -6 L32 -28 L41 -25 L23 -61 L30 -56 L13 -86 L18 -82Z','#174e48','#284b4b',2);
      path(c,'M0 -116 L-13 -87 L-3 -91 L5 -87 L14 -87Z M-17 -70 L-29 -55 L-15 -59 L-6 -54 L4 -61Z M-26 -45 L-40 -24 L-24 -28 L-15 -26 L-6 -34Z','#aed1bf');
      if(!decor)return;
      path(c,'M-15 -83 Q-2 -73 18 -77 M-27 -56 Q-5 -43 30 -51 M-37 -29 Q-6 -12 39 -24',null,'#e1bd78',2.5);
      [[-9,-78],[10,-78],[-22,-51],[-2,-49],[23,-50],[-27,-24],[-6,-20],[16,-20],[32,-23]].forEach(([a,b],i)=>{
        oval(c,a,b,3.8,4.5,[gold,red,'#f5ead7'][i%3]);
      });
      glint(c,0,-118,11,gold);
    });
  }
  function present(c,x,y,s,color=red,ribbon=gold) {
    place(c,x,y,s,()=>{
      path(c,'M-16 -23 L16 -23 L16 -1 L-16 -1Z',color,ink,1.4);
      box(c,-3,-23,6,22,ribbon);
      path(c,'M-18 -26 H18 V-20 H-18Z',color,ink,1.2);
      box(c,-3,-26,6,6,ribbon);
      path(c,'M0 -26 C-17 -24 -15 -41 -4 -31 L0 -26 C13 -43 19 -24 0 -26Z',null,ribbon,2.4);
    });
  }
  function cookie(c,x,y,s) {
    place(c,x,y,s,()=>{
      path(c,'M0 -18 L5 -9 L15 -11 L12 -2 L20 5 L9 8 L9 18 L0 13 L-9 18 L-9 8 L-20 5 L-12 -2 L-15 -11 L-5 -9Z','#ba743e','#76432e',2);
      path(c,'M0 -12 L4 -5 L10 -7 L8 -1 L13 3 L5 5 L5 11 L0 8 L-5 11 L-5 5 L-13 3 L-8 -1 L-10 -7 L-4 -5Z',null,cream,1.6);
      oval(c,0,1.5,2.6,2.6,red);
    });
  }
  function garland(c,x,y,s) {
    place(c,x,y,s,()=>{
      oval(c,0,0,12,12,pine);oval(c,0,0,7,7,'#624632');
      path(c,'M-8 -10 L0 -7 L7 -12 L8 -5 L1 -7 L-6 -4Z',red);
      for(const [a,b] of [[-8,-2],[6,5],[0,9]])oval(c,a,b,2,2,gold);
    });
  }
  function treesBehind(c) {
    for(let i=0;i<13;i++)fir(c,i*79+(i%2)*14,248+(i%3)*8,.4+((i*3)%7)*.07);
  }
  function lamps(c,x,y,s) {
    place(c,x,y,s,()=>{
      box(c,-3,-75,6,76,'#35463e');box(c,-8,-3,16,5,ink);
      halo(c,0,-79,26,'#ffcf6f93');
      path(c,'M-8 -88 L-6 -73 L6 -73 L9 -88Z','#ffe4a1',ink,2);
      path(c,'M-12 -89 L0 -100 L12 -89Z','#8a5845',ink,2);
      line(c,0,-87,0,-74,ink,1.5);
    });
  }
  function windowBox(c,x,y,lit) {
    box(c,x,y,21,28,'#e1b686');
    box(c,x+2,y+2,17,23,lit?'#ffcd72':'#263748');
    box(c,x+9,y+1,3,25,'#84583f');box(c,x+1,y+13,18,2,'#84583f');
    if(!lit) line(c,x-1,y+20,x+22,y+9,'#795b51',3);
  }
  function cottage(c,x,y,s,color,lit) {
    place(c,x,y,s,()=>{
      oval(c,0,4,87,9,'#43686b55');
      box(c,31,-115,11,45,'#69473e');box(c,29,-116,15,4,'#f2e9d8');
      path(c,'M-68 -73 L-11 -105 L67 -73 V0 H-68Z',color,ink,2);
      path(c,'M28 -61 L67 -74 V0 L28 0Z','#865f49');
      for(let i=0;i<5;i++)line(c,-65,-53+i*12,28,-53+i*12,'#402f2b38',1.5);
      path(c,'M-82 -64 L-21 -121 L22 -117 L81 -64 L32 -59 L-19 -103 L-69 -59Z','#664c43',ink,3);
      path(c,'M-82 -68 L-23 -125 L23 -120 L79 -69 L55 -70 L46 -77 L40 -74 L23 -94 L-21 -113 L-65 -69Z','#f4f3e5');
      path(c,'M-23 -118 L28 -70 L30 -63Z','#b4c9c4');
      windowBox(c,-57,-48,lit);windowBox(c,38,-42,lit);
      path(c,'M-20 0 V-38 Q-7 -61 8 -38 V0Z','#573e36',ink,2);
      garland(c,-6,-29,.58);
      box(c,-24,-1,35,3,'#e9ecdb');oval(c,2,-14,2,2,gold);
      if(!lit){
        line(c,-21,-14,6,-24,'#9b7955',4);
        path(c,'M-3 -50 L4 -56 L12 -49 L5 -42Z','#292f39',gold,1.3);
      }
    });
  }
  function plaza(c) {
    sky(c);treesBehind(c);ground(c);
    // Snow-covered, striped arena barrier behind the sleigh.
    path(c,'M36 263 Q314 180 620 229 L644 256 Q314 218 46 295Z','#c65649',ink,2.5);
    for(let i=0;i<12;i++){
      const x=65+i*48,y=254-34*Math.sin((i+1)*Math.PI/14);
      line(c,x,y,x+12,y+17,i%2?pine:'#ffe2a1',8);
    }
    path(c,'M35 263 Q314 180 621 229',null,'#f9f0d7',7);
    fir(c,55,263,1.35,true);fir(c,836,267,1.48,true);
    cottage(c,721,245,.94,red,true);
    stringLights(c,0,24,290,111,12);stringLights(c,585,14,315,84,12);
    lamps(c,138,284,.86);lamps(c,635,256,.74);
    present(c,117,322,.91,pine);present(c,86,329,.68,red);present(c,769,302,.93,red);
    present(c,806,314,.74,pine);present(c,828,306,.63,'#d49c49','#fff1d2');
    // The snow-covered landing rink follows the arc of the striped grandstand.
    oval(c,424,347,240,24,'#729a94');oval(c,424,344,239,23,'#f3eed5');
    oval(c,424,344,228,20,'#76a093');oval(c,424,343,213,17,'#d1e4d7');
    oval(c,433,350,189,12,'#446d6c44');
  }
  function paintSleigh(c,x,y,s) {
    place(c,x,y,s,()=>{
      // The rear bench sits behind Adminity; the curved side panel is in front.
      path(c,'M-101 13 Q-113 -25 -101 -46 Q-84 -61 -79 -34 L-63 7Z','#793f41',ink,4);
      present(c,-93,-12,1,red);present(c,-80,-32,.75,pine);present(c,-112,-6,.62,'#be9b52','#fff1cc');
      if(typeof apAdminity==='function')apAdminity(c,-16,-41,42,0,.26,false,false);
      else {
        oval(c,-16,-41,35,35,'#f4b65d');
        path(c,'M-55 -62 L-40 -86 H7 L23 -63Z',red,ink,3);
        glint(c,-16,-73,8,gold);oval(c,-26,-46,3,5,ink);oval(c,-6,-46,3,5,ink);
        path(c,'M-32 -33 Q-16 -17 0 -33',null,ink,2.5);
      }
      line(c,-65,30,-61,47,'#d8a54e',6);line(c,50,24,56,45,'#d8a54e',6);
      path(c,'M-112 47 Q-105 55 -88 54 L66 48 Q109 47 125 23 Q130 14 122 13',null,'#654635',8);
      path(c,'M-112 45 Q-105 53 -88 52 L66 46 Q109 45 125 21 Q130 12 122 11',null,gold,5);
      path(c,'M-107 -15 Q-87 1 -76 -2 Q-56 -12 -42 0 Q-20 11 2 4 L58 0 Q87 -2 89 -36 Q108 -37 100 -13 Q91 20 57 29 L-60 37 Q-94 39 -107 -15Z',shade(c,-25,68,'#d75b4b','#8e353d'),ink,3.5);
      path(c,'M-105 -14 Q-89 -2 -77 -3 Q-54 -12 -43 0 Q-21 10 1 4 L60 -1 Q82 -4 88 -33',null,gold,4.5);
      path(c,'M-84 17 Q-49 10 -16 17 Q18 22 58 11',null,'#ffc980',2);
      glint(c,-11,16,11,gold);
      path(c,'M24 -15 Q82 -8 104 -35',null,'#92704f',2);
      oval(c,94,-37,4.5,4.5,gold);
    });
  }
  function sleigh(c,x,y,s) {
    if(!sleighSprite) {
      sleighSprite=document.createElement('canvas');
      sleighSprite.width=486;sleighSprite.height=276;
      const art=sleighSprite.getContext('2d');
      art.scale(1.75,1.75);art.lineCap='round';art.lineJoin='round';
      paintSleigh(art,135,97,1);
    }
    c.drawImage(sleighSprite,x-135*s,y-97*s,sleighSprite.width/1.75*s,sleighSprite.height/1.75*s);
  }
  // The roof centres also locate the keyboard/touch controls over the map.
  const houseSites = Object.freeze([{x:178,y:214},{x:448,y:135},{x:714,y:247}].map(Object.freeze));

  function treeCrown(c,x,y,size,lights=false) {
    place(c,x,y,size,()=>{
      oval(c,4,6,25,24,'#30565157');
      for (let i=0;i<8;i++) {
        c.rotate(Math.PI/4);
        path(c,'M-12 -4 L-3 -26 L3 -20 L9 -22 L12 1Z','#247361','#24544c',1);
        path(c,'M-5 -19 L-3 -26 L3 -20 L6 -21 L2 -15Z','#d4e5cd');
      }
      oval(c,0,0,11,11,'#459276');
      if(lights) {
        for(const [a,b,color] of [[-12,-9,gold],[13,7,red],[-8,14,'#ffe9b9']])oval(c,a,b,2.8,2.8,color);
        glint(c,0,0,7,gold);
      }
    });
  }

  function roof(c,site,index,lit) {
    place(c,site.x,site.y,1,()=>{
      oval(c,6,8,90,54,'#476d6540');
      box(c,-80,-49,160,103,'#654c39');
      path(c,'M-88 -53 H84 V49 H-88Z',houseColors[index],ink,3);
      path(c,'M-88 -53 H84 L55 -6 H-57Z','#d6e5d6',ink,2);
      path(c,'M-88 49 L-57 -6 H55 L84 49Z',houseColors[index],'#663e37',2);
      for(let x=-52;x<63;x+=17)line(c,x,0,x+2,37,'#ffffff28',2);
      path(c,'M-86 48 q13 -6 22 0 t19 -1 t22 -1 t23 0 t23 0 t27 1 t26 -1',null,'#f1efe3',5);
      box(c,-43,-35,19,21,'#704e45');box(c,-46,-39,23,9,'#eedcc1');
      box(c,15,12,25,17,'#513e32');box(c,18,14,19,12,lit?'#ffe09a':'#41636c');
      if(lit)halo(c,27,19,38,'#f8cb6740');
      if(index===0)cookie(c,4,-21,.64);
      if(index===1)treeCrown(c,7,-22,.57);
      if(index===2){
        oval(c,4,-23,14,14,gold);oval(c,4,-23,11,11,'#f4e3ba');
        line(c,4,-23,4,-31,ink,2);line(c,4,-23,11,-20,ink,2);
      }
    });
  }

  function village(c,count) {
    box(c,0,0,W,H,shade(c,0,H,'#b5dacf','#6ba3a0'));
    path(c,'M-14 112 Q180 31 353 57 T650 56 T930 23',null,'#e1efda',31);
    path(c,'M-25 388 Q149 365 178 269 C231 221 333 250 401 192 S544 166 601 235 Q675 317 747 305 T930 387',null,'#659794',46);
    path(c,'M-25 388 Q149 365 178 269 C231 221 333 250 401 192 S544 166 601 235 Q675 317 747 305 T930 387',null,'#e9eedb',39);
    c.save();c.setLineDash([6,12]);
    path(c,'M-25 388 Q149 365 178 269 C231 221 333 250 401 192 S544 166 601 235 Q675 317 747 305 T930 387',null,'#bf985f',3);c.restore();
    for(const [x,y,size] of [[28,57,1.3],[70,32,.8],[82,92,.73],[235,45,1.12],[304,99,.8],[342,39,1.05],[570,89,.85],[615,38,1.2],[674,75,.9],[826,65,1.33],[863,106,.83],[43,266,.9],[72,305,.66],[292,318,.83],[352,364,1.3],[559,329,.98],[617,373,.72],[864,319,1.15],[873,243,.84]]) {
      treeCrown(c,x,y,size);
    }
    for (const [i,site] of houseSites.entries()) {
      roof(c,site,i,i<count);
      if(i<count)present(c,site.x+69,site.y+44,.64,pine);
    }
  }

  function fortress(c,x,y,s) {
    place(c,x,y,s,()=>{
      oval(c,0,4,219,16,'#203c4244');
      for(const a of [-143,143]){
        path(c,'M'+(a-30)+' 0 L'+(a-24)+' -99 H'+(a+23)+' L'+(a+32)+' 0Z','#456258',ink,2.5);
        path(c,'M'+(a-37)+' -96 L'+a+' -149 L'+(a+36)+' -96Z','#894241',ink,3);
        path(c,'M'+(a-37)+' -100 L'+a+' -152 L'+(a+22)+' -120 L'+(a+7)+' -125 L'+a+' -135 L'+(a-24)+' -101Z','#e7e9d5');
        box(c,a-3,-74,6,21,'#efc477');
      }
      path(c,'M-145 -68 H-129 V-76 H-103 V-66 H-82 V-82 H86 V-69 H104 V-78 H130 V-65 H146 V0 H-145Z','#486759',ink,2.5);
      path(c,'M-61 0 V-99 L0 -144 L60 -99 V0Z','#356255',ink,3);
      path(c,'M-75 -99 L-2 -154 L76 -99 L64 -93 L0 -137 L-65 -92Z','#d4dfca',ink,2);
      path(c,'M-23 0 V-56 Q0 -88 23 -56 V0Z','#192e32',gold,3);
      for(const a of [-36,36]){box(c,a-3,-62,6,21,'#fac177');}
      lantern(c,0,-111,.57,true);
      path(c,'M-3 -151 V-186 L26 -176 L0 -166',red,ink,2.5);
    });
  }
  function lantern(c,x,y,s,lit=true) {
    place(c,x,y,s,()=>{
      path(c,'M-10 -24 Q0 -43 10 -24',null,ink,4);
      path(c,'M-17 -21 L-11 13 L0 22 L12 13 L18 -21Z',lit?'#ffcd71':'#42504a',ink,3);
      path(c,'M-20 -20 L-12 -27 H12 L20 -20Z','#48604d',ink,2);
      line(c,-4,-19,-2,16,'#665640',2);line(c,5,-19,3,16,'#665640',2);
      if(lit)glint(c,0,-1,8,'#fff5b5');
    });
  }
  function base(c) {
    sky(c);treesBehind(c);ground(c,296);
    fir(c,45,282,1.1);fir(c,877,306,1.48);
    fortress(c,455,317,1.44);
    path(c,'M443 316 H465 Q523 350 631 354 Q722 363 799 440 H564 Q572 410 502 385 Q435 363 443 316Z','#b7c8ad');
    lamps(c,263,330,.83);lamps(c,648,327,.83);
    present(c,90,337,.91,red);present(c,126,341,.78,pine);
  }
  function flight(c) {
    sky(c);
    for(let i=0;i<5;i++){
      const x=i*212-32, y=195+19*Math.sin(i*2);
      path(c,'M'+x+' '+y+' q47 -57 80 -25 q38 -48 88 -10 q29 -10 67 18Z','#648582');
    }
    path(c,'M0 313 L130 229 L214 281 L322 207 L467 292 L554 229 L702 294 L780 216 L900 254 V440 H0Z','#416461');
    path(c,'M73 265 L129 226 L173 255 L161 254 L129 243 L112 257 L108 253Z M265 248 L322 205 L378 239 L346 225 L337 231 L322 218 L305 232 L299 228Z','#a7c7bc');
    for(let i=0;i<14;i++)fir(c,9+i*73,349+14*Math.sin(i*2.7),.38+(i%4)*.1);
    fortress(c,720,326,.65);
    ground(c,377);
    cottage(c,67,399,.46,red,true);cottage(c,126,401,.37,pine,true);fir(c,194,420,.58);
  }
  function houseInterior(c,index) {
    const timber=['#b57752','#638378','#9b804e'][index];
    box(c,0,0,W,H,'#263b3b');
    box(c,14,14,872,412,timber);
    for(let y=21,row=0;y<426;y+=27,row++) {
      line(c,15,y,885,y,'#2c393f4a',2);
      for(let x=45+(row%3)*78;x<886;x+=205)line(c,x,y,x,Math.min(y+27,425),'#2c393f3b',2);
    }
    // A flat rug and the walls on all four sides establish a true overhead play area.
    const rug=['#974f43','#366658','#726148'][index];
    box(c,116,75,668,291,'#35443f36');box(c,111,70,668,291,rug);
    c.strokeStyle='#d9b677';c.lineWidth=3;c.strokeRect(118,77,654,277);
    c.setLineDash([6,9]);c.lineWidth=1.5;c.strokeRect(124,83,642,265);c.setLineDash([]);
    for(const x of [142,748])for(const y of [100,333])glint(c,x,y,10,'#ecd29b80');
    c.save();c.globalAlpha=.35;
    if(index===0)cookie(c,445,216,1.75);
    if(index===1)treeCrown(c,445,216,1.55);
    if(index===2){
      oval(c,445,216,34,34,'#c6ad72');oval(c,445,216,28,28,rug);
      line(c,445,216,445,195,cream,3);line(c,445,216,460,222,cream,3);
    }
    c.restore();
    for(const x of [0,879]){
      box(c,x,0,21,440,'#704b3a');box(c,x+3,4,12,433,'#9b7955');
      for(const y of [147,277]){
        box(c,x,y-19,21,40,'#23393a');line(c,x,y-19,x+21,y-19,'#ffcc7c',3);
        line(c,x,y+21,x+21,y+21,'#ffcc7c',3);
      }
    }
    for(const y of [0,421]){
      box(c,0,y,W,19,'#70513b');box(c,0,y+3,W,10,'#9a8057');
      for(const x of [240,658]){box(c,x-20,y,40,19,'#323f39');box(c,x-19,y+6,38,5,'#c9ddca');}
    }
    treeCrown(c,48,42,1.18,true);present(c,78,48,.65,red);
    for(const [x,y] of [[38,395],[850,45],[853,398]]) {
      oval(c,x,y,8,8,ink);oval(c,x,y,5,5,'#ffd583');halo(c,x,y,30,'#ffd55f59');
    }
  }

  function baseInterior(c) {
    const wood='#3b4c42';
    box(c,0,0,W,H,shade(c,0,H,wood,'#384b46'));
    for(let x=0;x<W;x+=94){box(c,x,0,6,136,'#293c36a6');}
    for(let y=22;y<130;y+=32){box(c,0,y,W,3,'#263b3946');}
    for(const x of [180,425,665]){
      box(c,x-30,20,60,67,'#b9996b');box(c,x-26,24,52,57,'#28464b');
      path(c,'M'+(x-22)+' 77 Q'+x+' 57 '+(x+23)+' 76 V82 H'+(x-22)+'Z','#99bcb5');
      box(c,x-2,24,4,59,'#967956');box(c,x-26,49,53,4,'#967956');
    }
    box(c,0,104,W,32,'#384c40');box(c,0,111,W,3,'#aa996c');
    box(c,0,134,W,306,shade(c,134,306,'#6c7770','#384f51'));
    for(let i=0;i<11;i++) line(c,125+i*64,134,-74+i*99,440,'#2c49382e',2);
    for(const y of [162,203,260,337,432])line(c,0,y,W,y,'#2b453738',2);
    path(c,'M87 176 L801 176 L884 399 L15 399Z','#594b4c6b');
    path(c,'M87 176 L801 176 L884 399 L15 399Z',null,'#d89f666c',2);
    path(c,'M94 181 L796 181 L876 393 L23 393Z',null,'#f7ddb439',1.5);
    lantern(c,51,75,1.26);lantern(c,855,75,1.26);
    path(c,'M58 0 V38 L79 55 L101 36 V0Z',red,gold,2);
    path(c,'M803 0 V36 L826 54 L848 37 V0Z',red,gold,2);
    stringLights(c,0,3,440,59,17);stringLights(c,440,3,460,55,18);
  }
  function hearth(c,index,lit) {
    const wood=houseColors[index];
    box(c,0,0,W,H,shade(c,0,H,'#304f4c',wood));
    for(let y=10;y<280;y+=32)line(c,0,y,W,y,'#1b393a42',3);
    box(c,0,277,W,163,shade(c,277,163,'#927b61','#504e46'));
    path(c,'M64 324 H710 L861 440 H0Z','#a14e45','#c69b6b',4);
    path(c,'M85 331 H707 L817 424 H13Z',null,'#edc173',2);
    for(const x of [110,315]){
      box(c,x,56,102,148,'#8e6e50');box(c,x+7,63,88,133,shade(c,63,133,'#173440','#648180'));
      path(c,'M'+(x+8)+' 167 Q'+(x+41)+' 142 '+(x+96)+' 173 V196 H'+(x+8)+'Z','#a4c7bc');
      box(c,x+46,59,6,139,'#b08d61');box(c,x+6,122,91,5,'#b08d61');box(c,x-5,196,111,7,'#d6b17c');
    }
    stringLights(c,0,14,W,111,24);
    if(lit)halo(c,619,192,185,'#ffda8059');
    fir(c,614,328,2.13,lit);
    if(lit){present(c,574,345,1.4,red);present(c,642,346,1.0,pine);present(c,679,343,.74,'#c9954e','#ffefd7');}
    else {path(c,'M547 332 Q606 314 668 335 Q611 349 547 332Z',null,'#ffe1a075',2.5);}
    present(c,85,306,1,pine);present(c,57,315,.8,red);
  }
  function shop(c) {
    sky(c);ground(c);fir(c,75,282,1.3,true);fir(c,825,299,1.12,true);
    box(c,219,121,464,187,'#553e37');box(c,235,141,432,120,'#354c3b');
    for(const x of [261,428,596]){box(c,x,132,5,134,'#9c7353');}
    for(const x of [236,661]){box(c,x,124,13,212,'#7c5642');box(c,x+1,133,3,196,'#c19160');}
    path(c,'M203 122 L264 64 H641 L700 122Z',red,ink,3);
    for(let i=0;i<10;i++){
      const x=205+i*49, top=264+i*37;
      if(i%2===0)path(c,'M'+x+' 122 L'+top+' 64 h36 L'+(x+49)+' 122Z','#f2e3bf');
      path(c,'M'+x+' 122 h49 v9 q-24 22 -49 0Z',i%2===0?'#ead9b9':red,ink,1.5);
    }
    path(c,'M260 62 H642 L651 70 L632 75 L610 71 L578 76 L554 69 L499 75 L461 70 L435 74 L378 69 L346 75 L307 70 L248 76Z','#f7f3df');
    stringLights(c,237,147,428,32,14);
    box(c,228,252,452,69,red);box(c,219,248,467,11,'#ebc493');
    box(c,231,263,445,5,'#ecc078');box(c,228,309,452,7,'#742f33');
    for(const x of [290,390,490,590])glint(c,x,289,12,'#edba76');
    present(c,330,244,1.4,pine);present(c,358,246,.9,red);
    cookie(c,431,225,1.04);cookie(c,467,229,.93);lantern(c,584,222,.83);
    present(c,700,342,1.2,pine);present(c,740,351,1,red);present(c,720,314,.69,'#d7ae5b');
    lamps(c,144,332,1.08);lamps(c,781,322,.89);
  }
  function cached(key,paint) {
    let image=backdrops.get(key);
    if(!image){
      image=document.createElement('canvas');image.width=W;image.height=H;
      const c=image.getContext('2d');c.lineJoin='round';c.lineCap='round';
      paint(c);
      if(backdrops.size>=8)backdrops.delete(backdrops.keys().next().value);
      backdrops.set(key,image);
    }
    return image;
  }
  function snow(c,t) {
    const age=motion.matches?0:t;
    c.fillStyle='#f9faec85';c.beginPath();
    for(let i=0;i<29;i++){
      const x=(i*127+13+age*(2+i%4))%W, y=(i*73+11+age*(12+i%7))%H;
      const r=i%5===0?1.65:1;
      c.moveTo(x+r,y);c.arc(x,y,r,0,Math.PI*2);
    }
    c.fill();
  }
  function gateBackdrop(c) {
    c.drawImage(cached('base',base),0,0);
  }
  function background(c,house) {
    const index=Math.max(0,Math.min(3,Number(house)|0));
    c.drawImage(cached('arena'+index,ctx=>index===3 ? baseInterior(ctx) : houseInterior(ctx,index)),0,0);
  }
  function maskEyes(c,color) {
    path(c,'M-12 -2 L-3 0 Q-4 5 -10 4Z M13 -2 L4 0 Q5 5 11 4Z',color);
  }
  function enemy(c,x,y,r,kind,t=0,face=-1) {
    c.save();c.translate(x,y);c.scale((face>0?-1:1)*r/24,r/24);
    c.lineCap='round';c.lineJoin='round';
    const bob=motion.matches?0:Math.sin(t*7+x*.026);
    oval(c,0,20,19,3.5,'#132b385c');
    c.translate(0,bob);
    if(kind==='boss'){
      path(c,'M-14 -14 Q-23 -9 -26 18 L-12 16 L0 25 L14 16 L25 19 Q24 -4 14 -14Z',red,ink,2);
      path(c,'M-18 -14 L-15 9 L0 19 L15 9 L18 -14Z',shade(c,-16,32,'#ffd57b','#d28441'),ink,2.4);
      path(c,'M-19 -16 L-14 -23 H12 L19 -15 L13 -11 H-13Z','#365e4d',ink,2);
      path(c,'M-15 -23 Q0 -45 15 -31 L22 -22 L14 -23 L9 -29 Q1 -25 -4 -22Z',red,ink,2);
      path(c,'M-14 -24 L12 -25 L15 -20 L-16 -19Z','#f7ebd8');oval(c,21,-21,4,4,cream);
      maskEyes(c,ink);
      path(c,'M-7 6 L-2 8 L1 5 L6 7 L10 3',null,ink,1.7);
      box(c,-15,14,30,3.4,ink);box(c,-3,13,6,4.8,gold);
    }else if(kind==='brute'){
      path(c,'M-16 -15 L-7 -21 H9 L18 -14 L20 -2 L16 14 L7 20 H-9 L-19 13 L-21 -2Z','#ad6b42',ink,2.6);
      path(c,'M-14 -13 L-7 -17 H8 L15 -11 M-15 10 L-8 15 L5 16 L12 10',null,cream,2.3);
      maskEyes(c,ink);oval(c,0,7,2.4,2.4,red);
      path(c,'M-23 -4 L-17 -6 L-16 7 L-22 8Z M16 -5 L22 -7 L24 7 L17 8Z','#99633f',ink,1.6);
    }else if(kind==='thrower'){
      path(c,'M-17 -12 Q0 -24 17 -10 L20 9 Q14 22 -2 18 Q-23 18 -17 -12Z','#9a4a4b',ink,2);
      path(c,'M-19 -9 Q-11 -23 2 -23 Q11 -24 17 -16 L21 -9 Q3 -14 -19 -5Z','#b96563',ink,2);
      path(c,'M-14 -7 Q0 -16 14 -6 L9 3 L-9 5Z','#283845');maskEyes(c,cream);
      cookie(c,-18,8,.45);line(c,-4,12,10,9,gold,2.3);
    }else{
      oval(c,0,1,17,16,'#446e58');
      path(c,'M-18 -2 Q-15 -15 2 -24 Q13 -20 17 -1 L13 11 Q9 18 2 19 L-13 12Z',pine,ink,2);
      path(c,'M-14 -3 Q0 -11 14 -5 L11 4 Q0 8 -12 5Z','#253b3c');maskEyes(c,cream);
      path(c,'M-12 11 Q3 15 15 8',null,red,3);
      oval(c,3,-23,3.1,3.1,gold);
    }
    c.restore();
  }
  // Keep the recruit's pose and its outline together. Only the canvas moves.
  function recruitPose(c,x,y,r,key,shot) {
    const t=motion.matches ? .5 : shot.progress;
    const pulse=motion.matches ? 0 : Math.sin(Math.PI*t);
    const aim=Math.atan2(shot.ty-shot.y,shot.tx-shot.x);
    const dx=Math.cos(aim), dy=Math.sin(aim);
    c.translate(x,y);
    c.save();
    c.globalAlpha*=Math.min(1,(1-t)*3);
    c.lineCap='round';
    if(key==='lovity'){
      c.translate(dx*r*.72,-r-6-t*9);
      path(c,'M0 6 C-13 -2 -5 -10 0 -5 C5 -10 13 -2 0 6Z','#ff8eb2',cream,1.6);
    }else if(key==='pumpkinity'){
      c.translate(dx*r*.8,-r-4-t*7);
      path(c,'M0 -9 Q7 -1 5 4 Q0 11 -5 4 Q-7 0 -5 -4 L-3 -1Z','#ff9045',cream,1.4);
      oval(c,0,3,2.5,3,'#ffec93');
    }else{
      c.rotate(aim);
      if(key==='verity')glint(c,r+5+t*8,0,9,cream);
      if(key==='cruelity'){
        for(const side of [-1,1])line(c,-r-9-t*7,side*7,-r+1,side*5,'#ffb18e',3.4);
      }
      if(key==='simonity'){
        c.strokeStyle='#ffe483';c.lineWidth=2.8;
        for(const gap of [4,11]){
          c.beginPath();c.arc(0,0,r+gap+t*12,-.69,.69);c.stroke();
        }
      }
    }
    c.restore();
    const spring=r*pulse;
    if(key==='verity')c.translate(-dx*spring*.26,-dy*spring*.26);
    if(key==='lovity'){c.translate(0,-spring*.42);c.rotate(-dx*pulse*.12);}
    if(key==='cruelity'){
      c.translate(dx*spring*.42,dy*spring*.42);
      c.scale(1+pulse*.12,1-pulse*.07);
    }
    if(key==='pumpkinity'){c.translate(dx*spring*.14,-spring*.24);c.rotate(dx*pulse*.32);}
    if(key==='simonity')c.scale(1+pulse*.1,1+pulse*.1);
    c.translate(-x,-y);
  }
  function hero(c,x,y,r,key,outline,shot) {
    c.save();
    if(shot && shot.progress>=0 && shot.progress<1)recruitPose(c,x,y,r,key,shot);
    const sprite=typeof IM!=='undefined'&&IM[key+'1'];
    if(sprite?.complete && sprite.naturalWidth>0) {
      c.drawImage(sprite,x-r,y-r,r*2,r*2);
    }else{
      const unit=typeof TY!=='undefined'&&TY[key];
      oval(c,x,y,r,r,ink);oval(c,x,y,r*.89,r*.89,unit?.col||'#d99757');
      oval(c,x-r*.28,y-r*.12,r*.09,r*.12,ink);oval(c,x+r*.23,y-r*.12,r*.09,r*.12,ink);
      c.beginPath();c.arc(x,y+r*.11,r*.25,0,Math.PI);c.strokeStyle=ink;c.lineWidth=Math.max(1,r*.07);c.stroke();
    }
    if(outline){
      c.beginPath();c.arc(x,y,r+1,0,Math.PI*2);c.strokeStyle=outline;c.lineWidth=2;c.stroke();
    }
    c.restore();
  }
  // Draw cinematic scenes in a 900 × 440 design space. All playfield rendering uses that same coordinate system.
  function draw(canvas,scene,t=0,options={}) {
    const c=canvas.getContext('2d');
    const age=motion.matches?0:Math.max(0,t), house=Math.min(2,Math.max(0,Number(options.house)|0));
    const delivered=Math.min(3,Math.max(0,Number(options.delivered)|0));
    c.save();c.scale(canvas.width/W,canvas.height/H);c.lineJoin='round';c.lineCap='round';
    if(scene==='houses') {
      c.drawImage(cached('village'+delivered,ctx=>village(ctx,delivered)),0,0);
      if(delivered<3)glint(c,houseSites[house].x+52,houseSites[house].y-35,8+Math.sin(age*2)*2,gold);
    }else if(scene==='gift'){
      const lit=Boolean(options.lit)||delivered>house;
      c.drawImage(cached('hearth'+house+lit,ctx=>hearth(ctx,house,lit)),0,0);
      if(lit)glint(c,616,76,15+2*Math.cos(age*2.5),cream);
    }else if(scene==='flight'){
      c.drawImage(cached('flight',flight),0,0);
      const travel=motion.matches?.63:Math.min(age/4,1);
      const x=135+365*travel, y=239-77*Math.sin(travel*2);
      for(let i=1;i<10;i++)glint(c,x-62-i*11,y+20+i*.9+4*Math.sin(i*.65),Math.max(1.7,4.5-i*.22),'#ffe9ac');
      sleigh(c,x,y,.81);
    }else if(scene==='base'){
      gateBackdrop(c);
      enemy(c,453,321,42,'boss',age);
    }else if(scene==='shop'){
      c.drawImage(cached('shop',shop),0,0);
      glint(c,432,205,5+1.5*Math.cos(age*2),cream);
    }else{
      c.drawImage(cached('plaza',plaza),0,0);
      const travel=motion.matches?1:1-Math.pow(1-Math.min(age/2.5,1),3);
      sleigh(c,-125+555*travel,298+Math.sin(age*3)*1.25,1.2);
    }
    if(scene!=='gift')snow(c,age);
    c.restore();
  }

  // The menu keeps one still illustration across timer ticks and difficulty-menu redraws.
  function departureCard(canvas) {
    const c=canvas.getContext('2d');
    if (!c) return;
    c.save();
    c.scale(canvas.width/480,canvas.height/256);
    c.lineJoin='round'; c.lineCap='round';
    box(c,0,0,480,256,shade(c,0,256,'#123c48','#178377'));
    halo(c,360,64,100,'#ffcb6852');
    oval(c,364,55,26,26,'#ffe9a7');
    for(let i=0;i<32;i++) {
      const x=(i*67+23)%480, y=(i*43+21)%152;
      if(i%6===0)glint(c,x,y,4.5,'#fff4c8');
      else oval(c,x,y,1.3,1.3,'#c7e9df');
    }
    path(c,'M0 164 Q75 109 148 140 T282 117 T480 107 V256 H0Z','#1d625d');
    path(c,'M0 189 Q109 151 220 165 T371 148 T480 145 V256 H0Z','#174e4c');
    for(let i=0;i<11;i++)fir(c,i*49,183+(i%3)*6,.23+(i%4)*.06);
    fortress(c,353,171,.47);
    path(c,'M0 207 Q132 160 272 185 T480 172 V256 H0Z','#abe3d9');
    path(c,'M0 221 Q89 188 208 198 T393 193 T480 193 V256 H0Z','#d4f1de');
    fir(c,472,214,.66,true);
    oval(c,189,233,111,8,'#75b6ac');
    sleigh(c,189,175,1.03);
    present(c,343,236,.76,red);present(c,368,231,.59,pine);
    stringLights(c,0,2,480,36,14);
    c.restore();
  }

  window.LanternArt=Object.freeze({draw,background,gateBackdrop,sleigh,enemy,hero,snow,departureCard,houseSites});
})();

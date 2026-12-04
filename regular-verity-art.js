/* The case portraits are shared by inventory icons, player avatars and tower sprites. */
(() => {
  'use strict';

  const ink = '#201d27';

  function shape(c, outline, fill, stroke, width = 3) {
    const path = new Path2D(outline);
    if (fill) { c.fillStyle = fill; c.fill(path); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
  }

  function orb(c, light, skin, shade) {
    const fill = c.createRadialGradient(-15,-23,2,1,1,50);
    fill.addColorStop(0,light);
    fill.addColorStop(.58,skin);
    fill.addColorStop(1,shade);
    thEllipse(c,0,49,39,5,'#211d302a');
    thEllipse(c,0,0,47,47,ink);
    thEllipse(c,0,0,44.5,44.5,fill);
  }

  function eyes(c) {
    thEllipse(c,-14,-7,4.7,8,ink,-.05);
    thEllipse(c,15,-7,4.7,8,ink,.05);
  }

  function glint(c,x,y,size,fill) {
    thPoly(c,[[x,y-size],[x+size*.22,y-size*.22],[x+size,y],
      [x+size*.22,y+size*.22],[x,y+size],[x-size*.22,y+size*.22],
      [x-size,y],[x-size*.22,y-size*.22]],fill);
  }

  function god(c,second) {
    orb(c,'#fff','#fffefa',second?'#f3d9a1':'#dedee8');
    eyes(c);
    if (!second) {
      shape(c,'M-27 13 C-15 28 11 31 27 10 M-29 16 L-25 11 M25 8 L29 12',null,ink,2.4);
      return;
    }
    const grin = 'M-29 9 Q-2 28 29 8 Q23 37 2 38 Q-18 37 -29 9 Z';
    shape(c,grin,'#fffefa',ink);
    c.save();
    c.clip(new Path2D(grin));
    shape(c,'M-24 23 Q2 40 27 20 M-15 17 L-13 33 M-3 19 L-2 39 M10 18 L10 37 M21 15 L19 32',null,ink,1.8);
    c.restore();
    c.save();
    c.rotate(-.07);
    c.beginPath(); c.ellipse(0,-39,33,8,0,0,Math.PI*2);
    c.strokeStyle = '#533816'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = '#ffdb46'; c.lineWidth = 4.5; c.stroke();
    c.restore();
    glint(c,32,-45,6,'#ffe689');
  }

  function lens(c,x,y) {
    thEllipse(c,x,y,8,6,'#8bdfff',-.32);
    thEllipse(c,x,y,5.5,3.8,'#143c5c',-.32);
    thEllipse(c,x,y,2,1.6,'#e6ffff');
  }

  function nerd(c,second) {
    orb(c,'#d7f8ff','#91c9ef','#3373aa');
    shape(c,'M-30 14 Q-11 38 12 28 Q24 24 29 12',null,ink,4);
    thEllipse(c,-30,14,2.8,2.4,ink); thEllipse(c,29,12,2.8,2.4,ink);
    const frames = 'M-39 -19 Q-23 -24 -5 -20 L-5 -3 Q-6 4 -14 5 L-29 5 Q-35 5 -37 -1 Z M5 -20 Q23 -23 39 -18 L36 -1 Q35 5 29 5 L14 5 Q6 5 6 0 Z';
    shape(c,frames,second?'#96f1ff88':'#ddf5ff55');
    eyes(c);
    shape(c,frames,null,'#1d2434',4.2);
    shape(c,'M-44 -13 L-39 -17 M-5 -14 Q0 -17 5 -14 M39 -17 L44 -13',null,'#1d2434',4.5);
    shape(c,'M-32 -16 L-24 -17 M11 -17 L20 -18',null,'#e7fcff',1.8);
    if (second) {
      shape(c,'M-30 -3 L-26 -7 L-22 -3 L-17 -10',null,'#31bcca',1.9);
      shape(c,'M37 -14 Q49 -17 48 -3 L45 1',null,'#2d4d70',3);
      lens(c,29,-6);
    }
    c.save(); c.translate(second?34:38,second?29:32); c.rotate(-.36);
    if (!second) c.scale(.72,.72);
    shape(c,'M-17 -9 L-9 -16 L11 -16 L18 -9 L18 9 L9 16 L-10 16 L-17 9 Z','#25546e','#172a42',3);
    shape(c,'M-13 4 Q1 -15 13 -4 Q2 12 -13 4 Z',null,'#64f8ff',2.4);
    thEllipse(c,0,0,5,5,'#d9ffff');
    if (second) { glint(c,18,-16,5,'#92ffff'); glint(c,-18,14,3.5,'#a6ffff'); }
    c.restore();
  }

  function freak(c,second) {
    orb(c,'#ffe673','#ffcc1e','#e29a15');
    if (second) {
      shape(c,'M-32 -10 Q-20 -24 -7 -12 Q-12 -2 -23 -4 Z M7 -12 Q20 -23 32 -9 L24 -5 Q14 -2 7 -12 Z',ink);
      thEllipse(c,-18,-12,1.6,1.6,'#fff');
      thEllipse(c,20,-11,1.6,1.6,'#fff');
      shape(c,'M-21 25 Q-19 8 -5 7 C9 4 21 15 24 27 Q-1 23 -21 25 Z',ink);
      return;
    }
    for (const sign of [-1,1]) {
      const x = sign*16;
      thEllipse(c,x,-6,12.5,14,'#5e3b18',sign*.17);
      thEllipse(c,x,-7,11,12.3,'#fff9e9',sign*.17);
      thEllipse(c,x+1,-6,5.1,6.1,'#97552c');
      thEllipse(c,x+1,-6,2.9,4,ink);
      thEllipse(c,x,-8,1.6,1.7,'#fff');
    }
    shape(c,'M-32 -24 Q-24 -38 -8 -21 Q-5 -16 -12 -18 Q-24 -27 -32 -24 Z M8 -21 Q23 -39 31 -28 L34 -22 Q24 -27 13 -17 Q7 -14 8 -21 Z',ink);
    shape(c,'M-30 10 Q-6 26 31 7 Q29 31 11 36 Q-14 40 -30 10 Z','#401c24',ink,2.7);
    shape(c,'M-8 22 C-5 16 1 17 4 19 C10 15 17 18 18 22 L21 39 C21 55 6 57 1 46 Z','#f56f88','#863b4b',2.5);
    shape(c,'M4 23 Q8 30 9 40',null,'#cf4f6c',1.8);
  }

  function speed(c,second) {
    const fin = second?'#ffde5d':'#ffb239';
    shape(c,'M-23 -29 L-54 -38 L-44 -23 L-61 -24 L-49 -12 L-63 -10 L-37 -2 Z',fin,'#965225',2.3);
    if (second) {
      shape(c,'M-29 12 L-62 7 L-49 17 L-58 20 L-30 25 Z','#ffc648','#965225',2);
      shape(c,'M-59 -1 L-43 0 M-61 27 L-48 28',null,'#f8b23b',2.8);
    }
    orb(c,'#ffd079','#ff9828','#c15512');
    shape(c,'M-43 -13 Q-1 -24 43 -13 L44 -4 Q0 -16 -44 -3 Z','#915029','#663b24',2);
    const visor = 'M-39 -17 Q-35 -24 -20 -24 Q-3 -22 5 -23 Q29 -25 39 -18 Q43 -11 37 0 Q33 7 11 7 Q6 7 3 2 Q0 -1 -3 3 Q-5 8 -16 7 Q-35 6 -39 -1 Z';
    shape(c,visor,second?'#ffc354':'#eea345');
    eyes(c);
    shape(c,visor,null,second?'#82431d':'#9e572a',3.3);
    shape(c,'M-33 -17 Q-26 -21 -16 -20 M12 -20 Q26 -22 32 -18',null,'#ffdea2',2);
    shape(c,'M-28 15 Q-5 33 25 15 Q7 40 -12 32 Q-23 27 -28 15 Z',ink);
    if (second) {
      shape(c,'M24 -15 L14 -3 L20 -4 L16 4 L30 -10 L24 -9 Z','#fff7a4');
      shape(c,'M-38 -9 L-45 -6 L-42 -14',null,'#fcdf88',2);
    }
  }

  const portraits = {godverity:god, nerdity:nerd, freakity:freak, speedity:speed};
  function register() {
    for (const [key,draw] of Object.entries(portraits)) {
      for (const phase of [1,2]) {
        const canvas = thCanvas(144,144);
        const c = canvas.getContext('2d');
        c.translate(74,70);
        c.scale(1.13,1.13);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        draw(c,phase === 2);
        const sprite = key+phase;
        IMG[sprite] = canvas.toDataURL();
        const image = new Image();
        image.src = IMG[sprite];
        IM[sprite] = image;
      }
    }
  }
  window.RegularVerityArt = {register};
})();

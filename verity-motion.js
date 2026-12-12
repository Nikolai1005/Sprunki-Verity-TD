/* One visual action per tower. No projectile here applies damage, chooses a
   target, or consumes the battle's random numbers. Distances are canvas pixels. */
(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const battles = new WeakMap();
  const tau = Math.PI * 2;
  const ink = '#292237', white = '#fff9dc';

  // Body motion / delivery / emblem / highlight. "cast" accompanies a projectile
  // or an area effect already drawn by the character's own ability renderer.
  const styles = {
    verity:          ['kick','dart','star','#ffcf33'],
    lovity:          ['hop','arc','heart','#ff789d'],
    cruelity:        ['lunge','cut','claw','#ff6548'],
    lord:            ['rise','ray','crown','#ffc32a'],
    bossity:         ['rise','call','horns','#cd96ff'],
    simonity:        ['rock','pulse','signal','#ffea53'],
    monster:         ['lunge','cast','claw','#ffab5d'],
    pumpkinity:      ['toss','arc','pumpkin','#ff922b'],
    sadity:          ['nod','arc','drop','#62bbff'],
    moggity:         ['snap','ray','eye','#7df599'],
    falsity:         ['kick','pulse','push','#83ffce'],
    galaxity:        ['orbit','spiral','planet','#cd9bff'],
    demonity:        ['sink','spiral','rune','#b278ff'],
    batv:            ['flutter','cast','wing','#b4a1ef'],
    ghostv:          ['float','drift','ghost','#b9efff'],
    vamp:            ['lunge','dart','fang','#ff5071'],
    jack:            ['toss','arc','flame','#ffb33a'],
    phonk:           ['rock','pulse','note','#e783ff'],
    skel:            ['toss','cast','bone','#fff2c3'],
    reaper:          ['sweep','cast','moon','#a1ffc2'],
    orbity:          ['orbit','spiral','clock','#7ae7ff'],
    cadentity:       ['snap','ray','beat','#ff9ed2'],
    glitch:          ['glitch','code','pixel','#71ff83'],
    fwall:           ['slam','code','brick','#ff9538'],
    virusv:          ['wobble','drift','spore','#c2ff4a'],
    hacker:          ['glitch','code','bracket','#4affba'],
    obesity:         ['slam','pulse','stone','#ffd785'],
    gumity:          ['wobble','cast','bubble','#fc89d7'],
    manip:           ['orbit','spiral','mask','#d699ff'],
    byehw:           ['toss','arc','candy','#ff96e2'],
    fx_sweet:        ['hop','drift','heart','#ffe186'],
    fx_mood:         ['rock','arc','drop','#b7a3ff'],
    fx_liar:         ['lunge','cut','push','#ff82bd'],
    fx_phant:        ['flutter','drift','wing','#c6dcff'],
    fx_abyss:        ['sink','spiral','planet','#af65ff'],
    fx_dracul:       ['lunge','dart','bone','#ff635b'],
    fx_glitchk:      ['glitch','code','pumpkin','#a5ff37'],
    fx_loveexe:      ['glitch','code','heart','#ff68ee'],
    busity:          ['kick','pulse','horn','#ffcc44'],
    pressity:        ['slam','ground','bolt','#f0f9ff'],
    freezity:        ['snap','cast','snow','#99edff'],
    bombity:         ['toss','cast','spark','#ffb23a'],
    magnetity:       ['pull','pull','magnet','#79cfff'],
    hackol:          ['toss','code','pumpkin','#ffad35'],
    vexe:            ['snap','code','cross','#ff445d'],
    pumpkity:        ['toss','cast','seed','#ffac41'],
    turkeyity:       ['hop','cast','plume','#ff9469'],
    cranberrity:     ['wobble','cast','berry','#ff628a'],
    pieity:          ['toss','cast','slice','#ffcf70'],
    cornucopity:     ['rise','cast','grain','#ffe290'],
    harvestity:      ['sweep','cast','leaf','#ffba45'],
    turkinity:       ['flutter','cast','plume','#ffcd88'],
    hacketurkity:    ['glitch','cast','plume','#70ffc3'],
    prismity:        ['orbit','ray','prism','#72edff'],
    polarity:        ['pull','spiral','poles','#8ccbff'],
    metronity:       ['rock','pulse','beat','#a1fdda'],
    voltity:         ['glitch','cast','bolt','#92f7ff'],
    cashity:         ['hop','payout','coin','#ffda52'],
    discolordity:    ['orbit','pulse','disc','#ff74c9'],
    gingerbreadity:  ['toss','cast','cookie','#ffc773'],
    santafarmity:    ['toss','payout','parcel','#ff595d'],
    speedity:        ['lunge','cast','speed','#ff932f'],
    freakity:        ['lunge','cast','splash','#ff77ac'],
    godverity:       ['rise','call','halo','#ffe74a'],
    nerdity:         ['kick','cast','scope','#82deff'],
    frostity:        ['sweep','cast','snow','#b4fbff'],
    glacierity:      ['slam','cast','peaks','#75d4ff'],
    ancientfrostlord:['rise','cast','eye','#85f7ff'],
    ancientmamontity:['sweep','cast','tusk','#d5faff'],
    raidverity:      ['kick','cast','shard','#96ff61'],
    chronosity:      ['rock','spiral','clock','#ffdf77'],
    futurity:        ['float','ray','hourglass','#77ffff'],
    '1x1xty':        ['sweep','cast','cross','#77ff6b']
  };
  const supports = key => Object.hasOwn(styles,key);

  function emit(battle,u,point,phase) {
    if (!battle || battle.over || !u || !supports(u.k) || !point ||
        !Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;
    let active=battles.get(battle);
    if (!active) battles.set(battle,active=new Map());
    // At high game speed a new hit can supersede an old one. Keep only the
    // latest pose for each tower, even for a burst or several targets.
    const sx=u.x, sy=u.y-8;
    const dx=point[0]-sx, dy=point[1]-sy;
    const duration=(styles[u.k][1]==='payout'?580:Math.min(370,Math.max(240,(u.cd||.6)*800))) /
      Math.min(1.6,Math.sqrt(Math.max(1,battle.spd||1)));
    active.set(u,{cx:u.cx,cy:u.cy,sx,sy,dx,dy,angle:Math.atan2(dy,dx),phase:!!phase,
      start:performance.now(),duration,order:u.n||0});
    if (!battle.guest) window.VerityMotionSync?.record(battle,u,point,!!phase);
  }

  // This transform wraps only the tower artwork and its cosmetic skin.
  // Its grid cell, selection ring, target and hit box stay still.
  function pose(ctx,battle,u) {
    const e=battles.get(battle)?.get(u);
    if (!e || reduced.matches || u.cx!==e.cx || u.cy!==e.cy || !supports(u.k)) return false;
    const t=Math.max(0,(performance.now()-e.start)/e.duration);
    if (t>=1) return false;
    const force=e.phase?1.18:1, side=e.dx<0?-1:1;
    const impulse=Math.sin(Math.PI*(1-(1-t)**3))*force;
    const lift=Math.sin(t*Math.PI)*force;
    const swing=Math.sin(t*tau)*(1-t)*force;
    let reach=0, up=0, tilt=0, stretch=0, slide=0;
    switch(styles[u.k][0]){
      case 'kick':   reach=-4.5*impulse;tilt=-.15*swing;stretch=-.12*impulse;break;
      case 'lunge':  reach=8*impulse;tilt=.25*impulse;stretch=.11*swing;break;
      case 'toss':   up=4*lift;tilt=.35*swing;reach=2.8*impulse;break;
      case 'hop':    up=7*lift;stretch=.13*impulse;tilt=.13*swing;break;
      case 'rise':   up=6*lift;stretch=.12*lift;slide=1.6*swing;break;
      case 'rock':   tilt=.36*swing;up=3*impulse;slide=3*swing;break;
      case 'nod':    tilt=.22*lift;up=-3*impulse;stretch=-.09*impulse;break;
      case 'snap':   reach=3.5*impulse;tilt=.18*impulse;stretch=.16*swing;break;
      case 'orbit':  tilt=.23*swing;slide=4*swing;up=4*lift;break;
      case 'sink':   up=-4*lift;tilt=-.3*swing;stretch=-.18*impulse;break;
      case 'flutter':up=4*lift+2*swing;tilt=.2*Math.sin(t*tau*2)*lift;break;
      case 'float':  up=6*lift;slide=-3*lift;tilt=-.18*lift;break;
      case 'sweep':  tilt=.46*swing;reach=4*lift;up=2*impulse;break;
      case 'glitch': slide=Math.sin(t*tau*3)*4*impulse;stretch=.13*swing;break;
      case 'slam':   up=-5*impulse+2*lift;stretch=-.22*impulse;break;
      case 'wobble': stretch=.24*swing;reach=3*lift;up=2*impulse;break;
      case 'pull':   reach=-6*lift;stretch=.12*impulse;tilt=-.2*lift;break;
    }
    const px=u.x, py=u.y-7;
    ctx.save();
    ctx.translate(px+side*slide+Math.cos(e.angle)*reach,py-up+Math.sin(e.angle)*reach);
    ctx.rotate(side*tilt);
    ctx.scale(1/(1+stretch),1+stretch);
    ctx.translate(-px,-py);
    return true;
  }

  // Hand-drawn silhouettes, in a 14 px box. Compile only the ones in this match.
  const shapes = {
    star:'M0-7L2-2 7 0 2 2 0 7 -2 2 -7 0 -2-2Z',
    heart:'M0 6C-13-2-4-10 0-4C4-10 13-2 0 6Z',
    claw:'M-7 4L-3-7 -4 3Z M-3 6L2-7 0 5Z M2 6L7-5 5 5Z',
    crown:'M-7-4L-3 0 0-6 3 0 7-4 5 5H-5Z',
    horns:'M-7-6Q-6-2-2-3H2Q6-2 7-6L6 0 3 5H-3L-6 0Z',
    signal:'M-6 0L-3-3V3Z M-2-4Q2 0-2 4H0Q4 0 0-4Z M2-6Q7 0 2 6H4Q10 0 4-6Z',
    pumpkin:'M-1-4L0-7H3L1-4C10-6 9 8 0 5C-9 8-10-6-1-4Z',
    drop:'M0-7Q5-1 5 2A5 5 0 0 1-5 2Q-5-1 0-7Z',
    eye:'M-7 0Q0-9 7 0Q0 9-7 0Z',
    push:'M-7-5L0 0-7 5V2L-4 0-7-2Z M0-5L7 0 0 5V2L3 0 0-2Z',
    planet:'M-5 0A5 5 0 1 1 5 0A5 5 0 1 1-5 0Z',
    rune:'M0-7L6 1 0 7-6 1Z M0-3L-2 1 0 3 2 1Z',
    wing:'M-8-4Q-4-6 0 0Q4-6 8-4Q5-2 6 2Q1 1 0 5Q-1 1-6 2Q-5-2-8-4Z',
    ghost:'M-5 6V-1A5 5 0 1 1 5-1V6L2 3 0 6-2 3Z',
    fang:'M-6-4H6L4 6 1-1H-1L-4 6Z',
    flame:'M0 6C-6 6-7 0-4-3L-2 0Q1-4-1-8C7-3 7 6 0 6Z',
    note:'M-2-5L6-7V2A3 3 0 1 1 4-1V-4L0-3V4A3 3 0 1 1-2 1Z',
    bone:'M-4-2C-7-7-10-1-7 0C-10 3-5 6-4 2H4C5 6 10 3 7 0C10-1 7-7 4-2Z',
    moon:'M5-6A7 7 0 1 0 5 6Q-4 0 5-6Z',
    clock:'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1-6 0Z',
    beat:'M-7-1H-4L-2-6 1 2 3-3 5-1H7V1H4L3 0 1 6-2-1-3 1H-7Z',
    pixel:'M-7-5H2V-2H-7Z M-2-1H7V2H-2Z M-5 3H4V6H-5Z',
    brick:'M-7-5H-1V-1H-7Z M1-5H7V-1H1Z M-4 1H4V5H-4Z',
    spore:'M-7 0L-4-2-5-5-2-4 0-7 2-4 5-5 4-2 7 0 4 2 5 5 2 4 0 7-2 4-5 5-4 2Z',
    bracket:'M-2-5L-7 0-2 5V2L-4 0-2-2Z M2-5L7 0 2 5V2L4 0 2-2Z',
    stone:'M-7 1L-4-5 3-6 7 0 4 5-5 5Z',
    bubble:'M-5 1A5 5 0 1 1 5 1A5 5 0 1 1-5 1Z M3-5A2 2 0 1 1 7-5A2 2 0 1 1 3-5Z',
    mask:'M-7-4L0-2 7-4Q7 6 0 2Q-7 6-7-4Z',
    candy:'M-3-1L-7-4V4L-3 1Q0 7 3 1L7 4V-4L3-1Q0-7-3-1Z',
    horn:'M-7-2H-3L3-6V6L-3 2H-7Z M5-4Q9 0 5 4L4 2Q6 0 4-2Z',
    bolt:'M1-7L-6 1H-1L-3 7 6-2H1L4-7Z',
    snow:'M0-7V7 M-6-3.5L6 3.5 M-6 3.5L6-3.5 M0-4L3-2 3 2 0 4-3 2-3-2Z',
    spark:'M0-8L2-3 6-5 4-1 8 1 3 2 4 7 0 4-5 7-4 2-8 0-3-2-5-6-1-3Z',
    magnet:'M-6-5H-2V1A2 2 0 1 0 2 1V-5H6V1A6 6 0 1 1-6 1Z',
    cross:'M-4-6L0-2 4-6 6-4 2 0 6 4 4 6 0 2-4 6-6 4-2 0-6-4Z',
    seed:'M-6 5Q-8-5 6-6Q7 6-6 5Z',
    plume:'M-6 6L-4-2Q-2-8 6-6L5 0 1 1 3 2Z',
    berry:'M-1-4Q-2-8 4-7L2-4A5 5 0 1 1-1-4Z',
    slice:'M-7 3L3-6Q7-4 7 3L-6 5Z',
    grain:'M0 7V0 M0 3Q-6 3-6-2Q0-2 0 3Q0-2 6-2Q6 3 0 3M0-1Q-5-5 0-8Q5-5 0-1Z',
    leaf:'M-6 6Q-9-5 7-6Q5 7-6 6Z',
    prism:'M0-7L7 5H-7Z',
    poles:'M-7 0L-3-5 1 0-3 5Z M1 0L4-5 7 0 4 5Z',
    coin:'M-5 0A5 7 0 1 1 5 0A5 7 0 1 1-5 0Z',
    disc:'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1-6 0Z',
    cookie:'M0-7L2-3 7-2 4 2 4 6 0 4-4 6-4 2-7-2-2-3Z',
    parcel:'M-6-3H6V6H-6Z M0-3C-10-5-3-11 0-3C3-11 10-5 0-3Z',
    speed:'M-7-5H7L2-2H-4Z M-5 0H5L0 3H-7Z',
    splash:'M-7 2Q-5-3-2 0C-3-8 5-8 3-1Q8-4 6 3L1 6Z',
    halo:'M-7 0A7 4 0 1 1 7 0A7 4 0 1 1-7 0Z M-4 0A4 1.5 0 1 0 4 0A4 1.5 0 1 0-4 0Z',
    scope:'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1-6 0Z M-4 0A4 4 0 1 0 4 0A4 4 0 1 0-4 0Z',
    peaks:'M-7 6L-5-3-3 0 0-7 3 1 6-4 7 6Z',
    tusk:'M-7-5Q-5 4 0 2Q5 4 7-5Q7 6 0 6Q-7 6-7-5Z',
    shard:'M-3-7L6 1 0 7-6 0Z',
    hourglass:'M-5-6H5Q5-2 1 0Q5 2 5 6H-5Q-5 2-1 0Q-5-2-5-6Z'
  };
  const compiled = new Map();
  function line(c,x,y,tx,ty,color,width) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(tx,ty);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function dot(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=color; c.fill();
  }
  function emblem(c,name,color,turn) {
    if (!compiled.has(name)) compiled.set(name,new Path2D(shapes[name]));
    const path=compiled.get(name);
    c.strokeStyle=ink;c.lineWidth=name==='snow'?3:2.5;c.stroke(path);
    c.fillStyle=color;c.fill(path,'evenodd');
    if(name==='snow'){c.strokeStyle=white;c.lineWidth=1.5;c.stroke(path);}
    else if(name==='planet'){
      c.beginPath();c.ellipse(0,0,8,2.4,-.48,0,Math.PI);c.strokeStyle=white;c.lineWidth=1.7;c.stroke();
    }else if(name==='clock'){
      line(c,0,0,Math.sin(turn)*4,-Math.cos(turn)*4,ink,1.4);
      line(c,0,0,-2,-1,ink,1.4);
    }else if(name==='coin'||name==='parcel'){
      line(c,0,-4,0,5,white,2);
      if(name==='parcel')line(c,-5,0,5,0,white,2);
    }else if(name==='mask'||name==='pumpkin'||name==='ghost'||name==='horns'){
      dot(c,-2.5,-.4,1.1,ink);dot(c,2.5,-.4,1.1,ink);
    }else if(name==='eye'||name==='spore'||name==='disc'){
      dot(c,0,0,2.4,ink);dot(c,.6,-1,.9,white);
    }else if(name==='heart'||name==='drop'||name==='berry'||name==='bubble')dot(c,-2,-1.7,1.5,white);
    else if(name==='prism'||name==='shard'||name==='leaf'||name==='plume')line(c,-3,3,2,-3,white,1.3);
    else if(name==='cookie'){dot(c,-2,0,1.2,ink);dot(c,2,1.5,1.2,ink);}
  }

  const oriented = new Set(['push','signal','horn','speed','claw','bracket','tusk']);
  const spinning = new Set(['star','candy','planet','stone','bone','rune','bolt','snow','spark','cross','shard','disc','cookie','hourglass']);
  const disco=['#ff648f','#fce966','#76fff3','#ce90ff'];

  function paint(c,u,e,t,simple) {
    // At draw time copied abilities and fusions have their own identities again.
    const [,delivery,name,highlight]=styles[u.k];
    const color=u.k==='discolordity'?disco[(e.order+3)%4]:highlight;
    const accent=e.phase?'#ffcd79':white;
    const casting=delivery==='cast'||delivery==='call'||(u.k==='verity'&&e.phase);
    const payout=delivery==='payout', ground=delivery==='ground';
    const dx=e.dx,dy=e.dy, angle=e.angle;
    const length=Math.hypot(dx,dy), cos=Math.cos(angle), sin=Math.sin(angle);
    const quiet=reduced.matches;
    if (quiet) t=.4; // Freeze arcs, spirals and flecks too.
    const travel=Math.min(1,t/.65), lift=Math.sin(travel*Math.PI);
    const finish=Math.max(0,(t-.65)/.35);
    const amount=quiet?1:1-(1-t)**2;
    let px=e.sx,py=e.sy,rot=0;
    if (payout||delivery==='call') {
      px+=u.x>613?-13:13;
      py+=(e.sy<28?1:-1)*(12+18*amount);
      rot=quiet?0:Math.sin(t*tau)*.18;
    } else if (ground) {
      px+=dx;py+=dy;
    } else if (casting) {
      const push=18+11*amount;
      px+=cos*push;py+=sin*push;
    } else {
      // Start the projectile at the edge of the portrait.
      const offset=Math.min(.4,16/Math.max(1,length));
      const f=quiet?.78:offset+(1-offset)*travel;
      const curve=delivery==='spiral'?Math.sin(tau*travel)*9:
        delivery==='drift'?lift*11*(e.order%2?1:-1):0;
      px+=dx*f-sin*curve;
      py+=dy*f+cos*curve-(delivery==='arc'?lift*Math.min(26,length*.27):0);
    }
    if (!quiet && !simple) {
      if (oriented.has(name)) rot=angle;
      else if(spinning.has(name)) rot=travel*Math.PI;
      else rot=Math.sin(t*tau)*.15;
    }
    c.save();
    c.globalAlpha*=quiet?.76:1-t**3;
    c.lineJoin='round';c.lineCap='round';
    if (!quiet && !simple) {
      if (delivery==='ray'||delivery==='code'||delivery==='pull') {
        c.save();c.translate(e.sx,e.sy);c.rotate(angle);
        const start=Math.min(15,length*.4),end=length;
        if(delivery==='ray'){
          line(c,start,0,end,0,ink,4);line(c,start,0,end,0,color,2.4);
          line(c,start,0,end,0,white,.85);
        }else if(delivery==='pull'){
          const radius=Math.min(13,length*.22);
          for(const side of [-1,1]){
            c.beginPath();c.moveTo(start,0);
            c.quadraticCurveTo(length/2,radius*side,end,0);
            c.strokeStyle=side>0?color:'#ff848a';c.lineWidth=1.6;c.stroke();
            const p=1-travel;
            dot(c,start+(end-start)*p,2*p*(1-p)*radius*side,2.2,white);
          }
        }else{
          const step=(end-start)/6;
          for(let i=0;i<6;i++) {
            const offset=((i+Math.floor(t*8))%3-1)*3;
            line(c,start+i*step,offset,start+(i+.72)*step,offset,i%2?color:white,i%2?2.8:1.6);
          }
        }
        c.restore();
      }else if(delivery==='pulse'){
        c.save();c.translate(e.sx,e.sy);c.rotate(angle);
        for(let i=0;i<(e.phase?3:2);i++){
          const r=length*travel-9*i;
          if(r<6)continue;
          c.beginPath();c.arc(0,0,r,-Math.min(.65,12/r),Math.min(.65,12/r));
          c.strokeStyle=i===0?color:accent;c.lineWidth=i===0?3:1.6;c.stroke();
        }
        c.restore();
      }else if(delivery==='cut'){
        c.save();c.translate(e.sx+dx,e.sy+dy);c.rotate(angle);
        const size=10+8*travel;
        c.beginPath();c.arc(-6,0,size,-1.25,1.25);
        c.strokeStyle=color;c.lineWidth=3.5*(1-t);c.stroke();
        c.beginPath();c.arc(-6,0,size-3,-1,1);c.strokeStyle=white;c.lineWidth=1.6;c.stroke();
        c.restore();
      }else if(!casting&&!payout&&!ground && travel<1){
        const tail=Math.min(16,length*travel*.62);
        const tx=px-cos*tail,ty=py-sin*tail;
        line(c,tx,ty,px,py,color,3.8);line(c,tx,ty,px,py,white,1.3);
        if(delivery==='spiral'||e.phase){
          dot(c,tx-4*sin,ty+4*cos,1.6,accent);
          dot(c,tx+4*sin,ty-4*cos,1.6,color);
        }
      }
      if(ground||payout||delivery==='call'){
        c.beginPath();c.ellipse(e.sx,e.sy+14,11+14*amount,4+4*amount,0,0,tau);
        c.strokeStyle=color;c.lineWidth=2*(1-t)+.3;c.stroke();
      }
      // A few hand-placed flecks, without using gameplay randomness.
      if(e.phase || finish>0 || payout || ground) {
        const radius=7+9*(casting||payout||ground?amount:finish);
        for(let i=0;i<(e.phase?5:3);i++) {
          const a=angle+i*tau/(e.phase?5:3)+.45;
          const vx=Math.cos(a),vy=Math.sin(a);
          line(c,px+vx*radius,py+vy*radius,px+vx*(radius+3),py+vy*(radius+3),i%2?color:accent,1.6);
        }
      }
    }
    // A restrained alternative keeps the symbol readable without moving the unit.
    c.translate(px,py);c.rotate(rot);
    const size=(e.phase?1.12:1)*(quiet?.86:1-.4*finish)*(simple?.84:1);
    c.scale(size,size);
    emblem(c,name,color,quiet?0:tau*t);
    c.restore();
  }

  function draw(ctx,battle) {
    const active=battles.get(battle);
    if (!active?.size) return;
    const now=performance.now();
    const simple=active.size>18;
    for(const [u,e] of active) {
      const elapsed=(now-e.start)/e.duration;
      if (elapsed>=1 || e.cx!==u.cx || e.cy!==u.cy || !battle.units.includes(u) || !supports(u.k)) {
        active.delete(u);
        continue;
      }
      paint(ctx,u,e,Math.max(0,elapsed),simple);
    }
  }

  window.VerityMotion=Object.freeze({supports,emit,pose,draw});
})();

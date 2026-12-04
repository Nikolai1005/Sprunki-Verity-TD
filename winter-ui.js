(() => {
  'use strict';

  const labels = {
    winter: ['Пробуждение льда', '1–13 декабря', 'Под озером Админити нашёл следы древних Верити. Кто просыпается во льду?'],
    holiday: ['Сердце праздника', '14 декабря – 10 января', 'Направляй праздничную энергию в золотую звезду на верхушке ёлки.'],
    closed: ['Зимний архив', '1 декабря – 10 января', 'Рассмотри находки, собранные за зимние главы.']
  };
  const areas = {tree: 'Ёлка', workshop: 'Подарки', station: 'Станция', amber: 'Магазин янтаря', museum: 'Музей'};
  const returnLabels = {station:'Вернуться на станцию', tree:'Вернуться к ёлке', workshop:'Вернуться в мастерскую'};
  const areaIcons = {station: '❄', amber: '◆', museum: '◇', tree: '✦', workshop: '🎁'};
  const rarities = {common: '#a9edf6', rare: '#88a8ff', epic: '#c6adff', legendary: '#ffda8c', mythic: '#ff9fd4', secret: '#84edc7'};
  const artifactArt = ['coins', 'crown', 'staff', 'mechanism', 'heart', 'crystal'];
  const difficulties = {easy:'Лёгкая', medium:'Средняя', hard:'Сложная', insane:'Инсейн'};
  const ru = new Intl.NumberFormat('ru-RU');
  const plurals = new Intl.PluralRules('ru-RU');
  const fmt = value => ru.format(Number(value) || 0);
  const shards = value => fmt(value) + ' ' + ({one:'осколок',few:'осколка',many:'осколков',other:'осколка'})[plurals.select(value)];
  const safe = value => esc(String(value ?? ''));
  const canvas = (scene, cls = '', data = '') =>
    '<canvas width="' + (scene === 'icon' ? 144 : 960) + '" height="' + (scene === 'icon' ? 128 : 390) +
    '" aria-hidden="true" class="' + cls + '" data-winter-art="' + scene + '" data-drawing="' + data + '"></canvas>';
  const preview = window.WINTER_PREVIEW === true;
  let dashboard, sceneDialog, entryButtons = [], tab = 'station', museumOwner, busy = false, sceneStep = 0;
  let battleMode='easy', battleMap, journey=null, chapterSelection='winter', storyChapter='holiday';

  function path(c, fill, points, outline = '') {
    c.beginPath();
    for (const [i, [x, y]] of points.entries()) i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (outline) {
      c.strokeStyle = outline;
      c.stroke();
    }
  }

  function ellipse(c, x, y, rx, ry, color) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function fade(c, x, y, radius, color) {
    const glow = c.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'transparent');
    c.fillStyle = glow;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function star(c, x, y, size, color) {
    const points = Array.from({length:10}, (_, i) => {
      const angle = i * Math.PI / 5 - Math.PI / 2;
      const radius = i % 2 === 0 ? size : size * .45;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    });
    path(c, color, points);
  }

  function crystal(c, x, y, scale, color = '#a4f3fb', slate = '#385a82') {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    path(c, slate, [[-38,0],[-36,-48],[-11,-90],[24,-113],[54,-67],[45,-15],[8,8]]);
    path(c, color, [[-36,-48],[-11,-90],[24,-113],[8,-57],[-12,-23]]);
    path(c, '#e9fdffb9', [[-11,-90],[24,-113],[8,-57],[-12,-23]]);
    path(c, color, [[24,-113],[54,-67],[45,-15],[8,8],[8,-57]], '#bdedff95');
    path(c, '#456eaaa1', [[8,-57],[45,-15],[8,8],[-38,0],[-12,-23]]);
    c.restore();
  }

  function pine(c, x, y, size, lit = false, level = 1) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fillStyle = '#35454f';
    c.fillRect(-5, -7, 10, 14);
    for (const [row, width, yTop] of [[0, 43, -65], [1, 33, -88], [2, 23, -109], [3, 13, -126]]) {
      const bottom = yTop + 64;
      path(c, lit ? '#245557' : '#20384c', [[0,yTop],[-width,bottom],[-12,bottom+4],[width,bottom-3]]);
      path(c, lit ? '#89bcb6' : '#91bbc9', [[0,yTop+1],[-width*.72,bottom-6],[-1,bottom-1],[width*.71,bottom-10],[0,yTop+1]]);
      path(c, '#e4f6f4b7', [[0,yTop+1],[-width*.72,bottom-6],[-3,bottom-4],[width*.3,bottom-10],[3,yTop+12]]);
      if (lit && row < level) {
        for (let i = -3; i <= 3; i++) {
          const bx = i * width / 4.2;
          const by = bottom - 4 - Math.abs(i) * 3;
          const col = (i + row + 4) % 2 ? '#ffda81' : '#ed8c8a';
          fade(c, bx, by, 12, '#ffbf754b');
          ellipse(c, bx, by, 2.7, 2.7, col);
        }
      }
    }
    if (lit) {
      fade(c, 0, -123, 47, '#ffdf907a');
      star(c, 0, -125, 11 + level, '#fff0aa');
    }
    c.restore();
  }

  function fireworks(c) {
    for (const [x,y,color] of [[390,91,'#94f7d0'],[704,76,'#ffda91'],[815,120,'#f7a6bf']]) {
      fade(c,x,y,56,color+'88');
      for(let i=0;i<9;i++) {
        const angle=i*Math.PI*2/9;
        star(c,x+Math.cos(angle)*36,y+Math.sin(angle)*36,7,color);
      }
    }
  }

  function cabin(c, x, y, size, level, lit) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    path(c, '#182c47', [[-91,0],[-88,-55],[-2,-66],[76,-50],[84,-2],[-12,18]]);
    path(c, '#5183a2', [[-91,-46],[-40,-112],[13,-104],[82,-48],[30,-35],[-41,-52]]);
    path(c, '#c5e8eb', [[-90,-47],[-40,-111],[13,-104],[82,-48],[31,-37],[18,-44],[-41,-57],[-53,-50]]);
    path(c, '#729fbd', [[-41,-113],[14,-105],[81,-48],[26,-60]]);
    path(c, '#6187a0', [[-88,-46],[-40,-55],[-13,-1],[-72,9]]);
    path(c, '#83a8b6', [[-41,-53],[30,-39],[74,-47],[79,0],[-11,16]]);
    path(c, '#274259', [[12,-30],[40,-33],[45,7],[18,11]]);
    for (const p of [[-68,-25],[55,-22]]) {
      fade(c, p[0], p[1], 26, lit ? '#ffd98980' : '#6ee9ff66');
      c.fillStyle = '#26394b';
      c.fillRect(p[0]-9,p[1]-11,18,22);
      c.fillStyle = lit ? '#ffdd99' : '#85eaff';
      for (const dx of [-6,1]) for (const dy of [-8,1]) c.fillRect(p[0]+dx,p[1]+dy,5,7);
    }
    if (level > 1) {
      path(c, '#67869c', [[36,-72],[38,-143],[62,-142],[62,-74]]);
      path(c, '#d3edf2', [[33,-141],[50,-165],[66,-140]]);
      path(c, '#b5edf7', [[39,-129],[60,-129],[60,-115],[39,-115]]);
    }
    if (level > 2) {
      c.strokeStyle = '#8bbbd0';
      c.lineWidth = 2;
      for (const [ax, ay] of [[96,-25],[100,-53],[91,-71]]) {
        c.beginPath();c.moveTo(88,0);c.lineTo(ax,ay);c.lineTo(116,0);c.stroke();
      }
      fade(c, 91, -71, 21, '#94edff95');
      ellipse(c, 91, -71, 3.5, 3.5, '#c2fcfd');
    }
    if (level > 3) {
      c.strokeStyle = '#6af0e8';
      c.lineWidth = 4;
      c.beginPath();c.ellipse(-33,-87,77,24,.17,0,Math.PI*2);c.stroke();
    }
    if (level > 4) {
      crystal(c,-101,1,.46,'#b0ffff');
      crystal(c,108,5,.38,'#94ffe2');
    }
    c.restore();
  }

  function adminity(c, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    ellipse(c, 0, 5, 32, 8, '#10274466');
    ellipse(c, 0, -33, 31, 36, '#5a2735');
    ellipse(c, 0, -38, 27, 29, '#ffd77e');
    ellipse(c, -15, -37, 3.3, 5.6, '#39252f');
    ellipse(c, 13, -38, 3.3, 5.6, '#39252f');
    c.strokeStyle='#623142';c.lineWidth=3;
    c.beginPath();c.arc(0,-35,16,.16,Math.PI-.27);c.stroke();
    path(c, '#673044', [[-32,-57],[-21,-78],[22,-84],[31,-64],[29,-57]]);
    path(c, '#e46f5f', [[-27,-58],[-19,-74],[22,-79],[28,-65],[26,-58]]);
    path(c, '#fbe2a2', [[-9,-62],[-2,-73],[8,-65],[0,-56]]);
    c.fillStyle='#ffa584';c.fillRect(-31,-57,62,4);
    path(c, '#b05c61', [[-23,-17],[27,-20],[30,-11],[-21,-5],[-33,-11]]);
    c.restore();
  }

  function landscape(c, chapter, level = 1, mode = 'hero') {
    c.clearRect(0,0,960,390);
    const holiday = chapter === 'holiday';
    let seed = 5103;
    const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const sky = c.createLinearGradient(0,0,20,390);
    sky.addColorStop(0, holiday ? '#131d3c' : '#142647');
    sky.addColorStop(.54, holiday ? '#466974' : '#326788');
    sky.addColorStop(1, holiday ? '#b38577' : '#75b9cd');
    c.fillStyle=sky;c.fillRect(0,0,960,390);
    fade(c,778,96,125,holiday ? '#ffdea072' : '#bafafa61');
    ellipse(c,778,96,33,33,holiday ? '#fff0b3' : '#c0eff5');
    for(let i=0;i<63;i++) {
      const x=random()*960,y=random()*223,r=random()*1.5;
      ellipse(c,x,y,r,r,'#cee9f6a5');
    }
    c.save();
    c.lineWidth=15;
    for (const offset of [0,24,49]) {
      c.strokeStyle=holiday ? '#d2f0db20' : '#9bfce42f';
      c.beginPath();c.moveTo(70,52+offset);c.bezierCurveTo(420,10+offset,420,215+offset,940,23+offset);c.stroke();
    }
    c.restore();
    path(c, '#2f506d', [[0,250],[95,134],[154,174],[272,84],[356,140],[449,88],[569,198],[657,97],[747,165],[831,111],[960,179],[960,320],[0,320]]);
    path(c, '#507f97', [[0,241],[130,171],[219,186],[271,86],[307,109],[232,204],[371,201],[450,87],[489,117],[431,195],[560,228],[658,98],[625,173],[711,194],[832,111],[881,141],[960,215],[960,333],[0,333]]);
    path(c, '#a2c7d1', [[271,85],[308,109],[292,143],[278,128],[245,156],[225,173]]);
    path(c, '#a2c7d1', [[657,97],[706,137],[694,153],[675,144],[647,167],[623,181]]);
    path(c, '#b2d5da', [[832,111],[881,140],[867,184],[851,156],[815,180],[790,167]]);
    path(c, '#385d78', [[0,270],[165,219],[303,260],[437,229],[557,260],[689,208],[820,226],[960,205],[960,390],[0,390]]);
    for(let i=0;i<28;i++)pine(c, i*36+(random()-.5)*17,257+random()*28,.22+random()*.32);
    path(c, '#7eb4c5', [[0,305],[220,296],[357,303],[470,273],[600,294],[730,250],[837,263],[960,253],[960,390],[0,390]]);
    path(c, '#b6e1e5', [[0,320],[196,302],[337,306],[463,288],[608,308],[719,265],[937,261],[960,286],[960,390],[0,390]]);
    path(c, '#73a4c0', [[49,388],[198,343],[357,345],[524,315],[651,336],[595,349],[453,387],[391,390]]);
    path(c, '#c2f7f366', [[181,370],[255,349],[380,355],[454,337],[521,325],[608,336],[508,351],[422,368],[312,370],[248,386]]);
    c.strokeStyle='#e2ffff88';
    for(let i=0;i<9;i++) {
      const x=110+random()*360,y=345+random()*39;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+40+random()*45,y-5);c.stroke();
    }
    const anchor = mode==='detail' ? 470 : 674;
    if (holiday) {
      if (level>=5) fireworks(c);
      fade(c,anchor,225,181,'#bbf3af48');
      fade(c,anchor,289,134,'#ffd19057');
      ellipse(c,anchor,332,130,22,'#4b777c77');
      if (level>0) pine(c,anchor,331,1.87,true,Math.min(4,level));
      else pine(c,anchor,332,1.78);
      cabin(c,anchor+196,340,.67,2,true);
      for (const [dx,dy,col] of [[-90,7,'#b64a5d'],[-57,10,'#518f97'],[58,8,'#ab682c'],[89,4,'#ac6278']]) {
        c.fillStyle=col;c.fillRect(anchor+dx,320+dy,22,19);
        c.fillStyle='#ffd998';c.fillRect(anchor+dx+9,320+dy,3,19);
        c.fillRect(anchor+dx,325+dy,22,3);
      }
    } else if (mode === 'detail') {
      ellipse(c,anchor,330,182,28,'#4b7f9a66');
      cabin(c,anchor,311,1.35,level,false);
      crystal(c,anchor+212,348,.73);
      crystal(c,anchor-172,343,.43,'#bbfaf7');
      if (level>2) adminity(c,anchor-105,351,.59);
    } else {
      fade(c,anchor+6,226,142,'#7adce787');
      path(c,'#2d566f',[[anchor-101,316],[anchor-100,204],[anchor-74,157],[anchor-4,119],[anchor+71,171],[anchor+108,233],[anchor+119,315]]);
      path(c,'#80aab6',[[anchor-101,204],[anchor-74,157],[anchor-4,119],[anchor+71,171],[anchor+29,165],[anchor,144],[anchor-48,188],[anchor-55,309],[anchor-103,316]]);
      path(c,'#122e49',[[anchor-58,307],[anchor-56,215],[anchor-33,181],[anchor-1,159],[anchor+48,197],[anchor+66,235],[anchor+74,312]]);
      crystal(c,anchor+22,311,1.08,'#77e7f9');
      crystal(c,anchor-38,314,.64,'#b6fafe');
      crystal(c,anchor+102,312,.54,'#9ad4ee');
      adminity(c,anchor-104,326,.7);
      cabin(c,anchor+192,337,.63,1,false);
    }
    for(let i=0;i<53;i++) {
      const x=random()*960,y=80+random()*307,r=.6+random()*2;
      ellipse(c,x,y,r,r,'#e5f9f3a5');
    }
    pine(c,910,363,.76);pine(c,58,365,.54);
  }

  function icon(c, type, color) {
    const {width,height}=c.canvas;
    c.clearRect(0,0,width,height);
    c.save();
    c.translate(width/2,height/2);
    const scale=Math.min(width,height)/153;
    c.scale(scale,scale);
    fade(c,0,0,71,color+'75');
    if(type==='gift') {
      path(c,'#70466d',[[-50,-22],[37,-26],[53,-7],[39,42],[-41,40]]);
      path(c,color,[[-57,-29],[42,-33],[55,-14],[46,0],[-51,-3]]);
      path(c,'#f9d58c',[[-10,-31],[13,-32],[20,39],[-4,40]]);
      path(c,'#f9d58c',[[-13,-31],[-44,-56],[-27,-66],[0,-45],[29,-65],[41,-54],[15,-32]]);
    } else if(type==='coins') {
      ellipse(c,0,7,56,47,'#6d89a8');ellipse(c,0,-2,54,46,color);ellipse(c,0,-2,44,36,'#203a5a');
      star(c,0,-2,26,color);
    } else if(type==='crown') {
      path(c,color,[[-45,37],[-53,-39],[-27,-25],[-10,0],[1,-52],[12,-51],[29,-4],[45,-27],[56,-26],[45,38]]);
      path(c,'#344469',[[-38,17],[44,14],[41,28],[-41,31]]);
      star(c,2,9,16,'#effcff');
    } else if(type==='mechanism') {
      for(let i=0;i<8;i++){c.save();c.rotate(i*Math.PI/4);c.fillStyle=color;c.fillRect(-12,-56,24,25);c.restore()}
      ellipse(c,0,0,48,48,'#c6c6cb');ellipse(c,0,0,34,34,'#354262');ellipse(c,0,0,15,15,color);
    } else if(type==='heart') {
      path(c,color,[[-51,-9],[-31,-40],[-5,-27],[15,-42],[47,-34],[55,-4],[31,26],[1,52],[-28,25]]);
      path(c,'#f8eaffcb',[[-50,-8],[-31,-39],[-5,-25],[0,33],[-25,13]]);
      path(c,'#57598c94',[[15,-40],[47,-33],[54,-3],[1,51],[11,6]]);
    } else {
      crystal(c,0,42,.91,color,'#647aa4');
      if(type==='staff') {
        path(c,'#8297cc',[[-32,60],[-45,51],[22,-18],[34,-8]]);
        ellipse(c,21,-13,13,13,color);
      } else {
        crystal(c,-38,30,.44,color,'#647aa4');
        crystal(c,42,38,.39,color,'#647aa4');
      }
    }
    c.restore();
  }

  function drawArt(container) {
    container.querySelectorAll('canvas[data-winter-art]').forEach(node => {
      const c = node.getContext('2d');
      if(!c)return;
      const {winterArt, drawing} = node.dataset;
      if (winterArt === 'icon') {
        const [type,color] = drawing.split('|');
        icon(c,type,color);
      } else {
        const [chapter,level] = drawing.split('|');
        landscape(c,chapter,Number(level),winterArt);
      }
    });
  }

  function earnSummary(chapter) {
    const api = window.WinterProgress;
    const isHoliday=chapter==='holiday';
    return '<details class="winter-summary winter-earn" data-winter-panel="earn"><summary>Награды на других сложностях</summary>' +
      '<table><thead><tr><th scope="col">Сложность</th><th scope="col">Обычная карта</th><th scope="col">Снежная</th></tr></thead><tbody>' +
      Object.entries(difficulties).map(([mode,name]) => {
        const rewardFor=map=>isHoliday?fmt(api.awardFor(mode,map,chapter))+' энергии':shards(api.awardFor(mode,map,chapter));
        return '<tr><th scope="row">'+name+'</th><td>+'+rewardFor('meadow')+'</td><td>+'+rewardFor('snow')+'</td></tr>';
      }).join('') + '</tbody></table></details>';
  }

  function ownedCount(state) {
    return window.WinterProgress.artifacts.filter(item=>state.artifacts[item.id]).length;
  }

  function expeditionFinds() {
    return [...window.WinterProgress.artifacts].sort((a,b)=>a.level-b.level||Number(Boolean(b.unit))-Number(Boolean(a.unit)));
  }

  function expeditionGuide(state, finds, canResearch) {
    const rewards=[];
    let needed=0;
    for(const item of finds) {
      const restored=Boolean(state.artifacts[item.id]);
      if(!restored)needed+=item.cost;
      if(!item.unit)continue;
      rewards.push({item, restored, owned:Boolean(M.own[item.unit]), missing:Math.max(0,needed-state.shards)});
    }
    const next=rewards.find(row=>!row.owned&&!row.restored);
    const summary=next?TY[next.item.unit].n+(next.missing?' · ещё '+shards(next.missing):' · осколков хватает'):'Все три Верити получены';
    return '<details class="winter-unit-guide" data-winter-panel="unit-guide"><summary>'+
      (next?pic(next.item.unit,1,53):'')+'<span><small>'+ (next?'Следующий Верити':'Верити экспедиции') +'</small><strong>'+safe(summary)+'</strong></span>'+
      '<span class="winter-guide-label">Все 3 Верити</span></summary>'+
      '<div class="winter-units-grid">'+rewards.map(({item,restored,owned,missing})=>{
        const key=item.unit, unit=TY[key], rarity=RA[key], notes=window.IceExpeditionsProgress?.unitNotes?.[key];
        const status=owned?'В коллекции':restored?'Находка в музее':!canResearch?'Экспедиция откроется 1 декабря':
          missing?'До награды ещё '+shards(missing):'Осколков хватает';
        return '<article class="winter-unit" data-unit="'+key+'" style="--unit-accent:'+rarities[rarity.toLowerCase()]+'">'+
          '<div class="winter-unit-name"><h4>'+safe(unit.n)+'</h4><span>'+safe(rarity)+'</span></div>'+
          (notes?'<p>'+safe(notes.role)+'</p><div class="winter-unit-phases">'+[notes.first,notes.second].map((line,i)=>'<figure>'+pic(key,i+1,80)+
            '<figcaption><b>Фаза '+(i+1)+'</b><span>'+safe(line)+'</span></figcaption></figure>').join('')+'</div>'+
            '<p class="winter-unit-tip">'+safe(notes.tip)+'</p>':'<p>'+safe(unit.d)+'</p>')+
          '<p class="winter-unit-source">Находка «'+safe(item.name)+'» · '+shards(item.cost)+'</p>'+
          '<p class="winter-unit-status" data-owned="'+owned+'">'+safe(status)+'</p></article>';
      }).join('')+'</div></details>';
  }

  function cardArt(rarity, shape) {
    return '<div class="winter-card-art">' + canvas('icon','',shape+'|'+(rarities[rarity]||rarities.common)) + '</div>';
  }

  function actionButton(action, label, {id='', primary=false, description=''}={}) {
    return '<button type="button" data-winter-action="'+action+'"'+(id?' data-id="'+safe(id)+'"':'')+
      (description?' aria-label="'+safe(description)+'"':'')+(primary?' class="winter-action"':'')+'>'+safe(label)+'</button>';
  }

  function goalCard({symbol, title, body, reward, progress, actions, extra='', heading='', choices=''}) {
    return '<section class="winter-goal" aria-labelledby="winter-goal-title"><span class="winter-goal-symbol" aria-hidden="true">'+symbol+'</span>'+
      '<div class="winter-goal-copy">'+(heading?'<p class="winter-goal-heading">'+safe(heading)+'</p>':'')+
      '<h3 id="winter-goal-title">'+safe(title)+'</h3>'+(body?'<p>'+safe(body)+'</p>':'')+
      (reward?'<p class="winter-goal-reward">Награда · <strong>'+safe(reward)+'</strong></p>':'')+
      (progress ? '<div class="winter-goal-progress"><progress class="winter-progress" aria-label="'+safe(progress.label)+'" value="'+
        Math.min(progress.value,progress.max)+'" max="'+progress.max+'"></progress><strong>'+fmt(progress.value)+' / '+fmt(progress.max)+'</strong></div>' : '')+
      '</div>'+choices+(actions?'<div class="winter-goal-actions">'+actions+'</div>':'')+extra+'</section>';
  }

  function battleActions(secondary='', primary=true) {
    return actionButton('battle','Выбрать Верити для боя',{primary})+secondary;
  }

  function battleDescription(chapter,mode,map) {
    const amount=window.WinterProgress.awardFor(mode,map,chapter);
    const reward=chapter==='holiday'?fmt(amount)+' энергии':shards(amount);
    return MP[map].n+' · '+difficulties[mode]+' · +'+reward+' за победу';
  }

  function battleOptions(chapter, showChoices=false) {
    const fields='<div class="winter-choice-row"><label>Карта<select data-winter-select="battleMap">'+MPK.map(id=>
        '<option value="'+safe(id)+'"'+(id===battleMap?' selected':'')+'>'+safe(MP[id].n)+'</option>').join('')+'</select></label>'+
      '<label>Сложность<select data-winter-select="battleMode">'+Object.entries(difficulties).map(([id,name])=>
        '<option value="'+safe(id)+'"'+(id===battleMode?' selected':'')+'>'+safe(name)+'</option>').join('')+'</select></label></div>';
    const reward='<p class="winter-battle-reward" role="status">'+safe(battlePayout(chapter))+'</p>';
    return '<div class="winter-goal-extra winter-battle-options">'+(showChoices?fields+reward:
      (chapter==='holiday'?reward:'')+'<details class="winter-options" data-winter-panel="options"><summary>Карта и сложность</summary>'+fields+
        (chapter==='winter'?reward:'')+earnSummary(chapter)+'</details>')+'</div>';
  }

  function battlePayout(chapter) {
    const amount=window.WinterProgress.awardFor(battleMode,battleMap,chapter);
    return 'За победу +'+(chapter==='holiday'?fmt(amount)+' энергии':shards(amount));
  }

  function station(state, chapter) {
    const api=window.WinterProgress, active=chapter==='winter';
    const canResearch=chapter!=='closed'||Date.now()>=api.schedule.winter;
    const level=Math.min(api.stations.length, Math.max(1,state.level));
    const station=api.stations[level-1], count=ownedCount(state);
    const finds=expeditionFinds();
    const next=finds.find(item=>!state.artifacts[item.id]);
    const ready=canResearch&&next&&level>=next.level&&state.shards>=next.cost;
    const missing=next?Math.max(0,next.cost-state.shards):0;
    const goal=next ? {
      symbol:'❄', title:next.name, heading:'Следующая находка',
      body:!canResearch?'Экспедиции откроются 1 декабря.':ready?'Готово к исследованию.':
        level<next.level?'Нужна станция '+next.level+'-го уровня.':'Не хватает '+shards(missing)+'.',
      reward:next.reward,
      progress:{label:'Осколки для следующей находки',value:Math.min(state.shards,next.cost),max:next.cost},
      actions:ready?actionButton('research','Исследовать за '+shards(next.cost),{primary:true,id:next.id})+
        (active?actionButton('battle','Сыграть ещё бой'):''):
        active?actionButton('battle','В бой за осколками',{primary:true}):'',
      choices:active&&!ready?battleOptions('winter',true):'',
      extra:active&&ready?battleOptions('winter'):''
    } : {symbol:'✓',title:'Все находки восстановлены',body:'Шесть артефактов и полученные титулы ждут тебя в музее.',
      actions:actionButton('tab','Открыть музей',{id:'museum',primary:true})};
    return goalCard(goal)+expeditionGuide(state,finds,canResearch)+(active&&next&&!ready?earnSummary('winter'):'')+
      '<div class="winter-feature">' + canvas('detail','','winter|'+level) + '<div class="winter-feature-text">' +
      '<p class="winter-kicker">Станция · уровень '+level+' из '+api.stations.length+'</p><h3>' + safe(station.name) + '</h3><p>' +
      safe(station.description) + '</p><p>Найдено <b>' + count + ' из ' + finds.length + '</b></p>'+actionButton('scene',
        state.intro.winter?'Пересмотреть сцену':'Послушать Админити',{id:'winter'})+'</div></div>' +
      '<h3 class="winter-subheading">Ледяные находки</h3><div class="winter-card-grid">' +
      finds.map(item => {
        const rarity=item.rarity.toLowerCase();
        const done=Boolean(state.artifacts[item.id]);
        const available=canResearch&&!done&&state.shards>=item.cost&&level>=item.level;
        const hint=!canResearch?'Откроется 1 декабря':level<item.level?'Откроется на уровне станции '+item.level:'Нужно ещё '+shards(item.cost-state.shards);
        return '<article class="winter-card" data-rarity="'+rarity+'" data-unlocked="'+done+'"'+(item===next?' data-next="true"':'')+'>'+cardArt(rarity,artifactArt[api.artifacts.indexOf(item)])+
          '<p class="winter-card-meta">'+safe(item.kind)+' · '+safe(item.rarity)+'</p><h4>'+safe(item.name)+'</h4>'+
          '<p>'+safe(item.description)+'</p><p class="winter-prize">'+safe(item.reward)+'</p>'+
          (done?'<span class="winter-collected">✓ В музее</span>':'<p class="winter-cost">'+shards(item.cost)+'</p>'+
            (item===next&&ready?'<span class="winter-collected">Готово к исследованию</span>':available?
              actionButton('research','Исследовать находку',{id:item.id,primary:true,description:'Исследовать находку «'+item.name+'»'}):
              '<p class="winter-card-state">'+safe(hint)+'</p>'))+
          '</article>';
      }).join('')+'</div>';
  }

  function chooseProfile(name, value, profiles, includeSelf) {
    const id=window.WinterProgress.profileId;
    const profilesShown=profiles.filter(profile=>includeSelf||profile.id!==id);
    return '<label>'+safe(name)+'<select data-winter-select="'+(includeSelf?'museum':'friend')+'">' +
      (!profilesShown.length ? '<option value="">Нет доступных друзей</option>' : profilesShown.map(profile=>'<option value="'+safe(profile.id)+'"'+(profile.id===value?' selected':'')+'>'+safe(profile.id===id?'Мой музей':profile.name)+'</option>').join(''))+'</select></label>';
  }

  function museum(state) {
    const api=window.WinterProgress;
    const profiles=api.listProfiles();
    const friend=profiles.find(profile=>profile.id===museumOwner&&profile.id!==api.profileId);
    const collection=friend ? friend.artifacts : state.artifacts;
    const count=api.artifacts.filter(item=>collection?.[item.id]).length;
    const titles=friend?[]:Object.values(state.titles).filter(title=>typeof title==='string');
    return goalCard({symbol:'◇',title:friend?'Экспозиция профиля «'+friend.name+'»':'Музей Веритии',
      body:count===0?(friend?'В этой экспозиции пока нет находок.':'Изучи первую находку на станции, и она появится здесь.'):
        'Открыто экспонатов: '+count+' из '+api.artifacts.length+'.',
      progress:{label:'Собрано экспонатов',value:count,max:api.artifacts.length},
      actions:!friend&&count<api.artifacts.length?actionButton('tab','Открыть станцию',{id:'station',primary:true}):''})+
      (preview?'<div class="winter-friends"><div class="winter-friend-row">'+chooseProfile('Чей музей показать',museumOwner,profiles,true)+
        '</div><p>Экспозиции синхронизируются между тестовыми профилями в этом браузере.</p></div>':'')+
      (titles.length?'<div class="winter-summary"><h4>Твои титулы</h4><p>'+titles.map(safe).join(' · ')+'</p></div>':'')+
      '<div class="winter-card-grid">' + api.artifacts.map((item,index) => {
        const rarity=item.rarity.toLowerCase(), found=Boolean(collection?.[item.id]);
        return '<article class="winter-card" data-rarity="'+rarity+'" data-unlocked="'+found+'">'+cardArt(rarity,artifactArt[index])+
          '<p class="winter-card-meta">'+safe(item.rarity)+'</p><h4>'+safe(item.name)+'</h4>'+
          (found?'<p>'+safe(item.description)+'</p><span class="winter-collected">✓ В коллекции</span>':
            '<p>Запись откроется после исследования.</p><span class="winter-cost">Ожидает экспедиции</span>')+'</article>';
      }).join('')+'</div>';
  }

  function tree(state, chapter) {
    const api=window.WinterProgress, active=chapter==='holiday';
    const total=api.treeLevels.length;
    const value=Math.max(0,state.treeTotal);
    const goal=Math.max(1,state.treeTarget);
    const treeLevel=Math.max(0,Math.min(total,state.treeLevel));
    const next=api.treeLevels[treeLevel];
    const progress=next?{label:preview?'Общая энергия ёлки':'Энергия твоей ёлки',value,max:goal}:null;
    const party=actionButton('party','На вечеринку «Первая звезда»');
    return goalCard({symbol:'✦',title:next?'Следующий этап — '+next.name:'Ёлка зажглась полностью',
      body:next?(active?'До следующего этапа осталось '+fmt(goal-value)+' энергии. Каждый выигранный бой помогает ёлке.':'Праздничная глава открывается 14 декабря.'):
        'Открыты все пять уровней. За победы по-прежнему начисляется энергия для личных подарков во время главы.',progress,
      actions:active?(next?battleActions(party):actionButton('tab','Открыть мастерскую',{id:'workshop',primary:true})+party):'',
      extra:active&&next?battleOptions('holiday'):''})+
      '<div class="winter-feature" data-chapter="holiday">'+canvas('detail','','holiday|'+treeLevel) + '<div class="winter-feature-text">' +
      '<p class="winter-kicker">Уровень '+treeLevel+' из '+total+'</p><h3>Ёлка Веритии</h3><p>'+(preview?'Общая энергия':'Энергия твоей ёлки')+' · <b>'+fmt(value)+'</b></p>' +
      '<p>Твой вклад · <b>'+fmt(state.totalEnergy)+'</b></p><p>За вклад открываются личные награды. Энергию можно тратить в мастерской.</p>'+
      (preview?'<small>В тесте ёлку развивают профили этого браузера.</small>':'')+'</div></div>' +
      '<div class="winter-milestones" aria-label="Этапы ёлки">'+api.treeLevels.map((level,index) =>
        '<div class="winter-milestone" data-unlocked="'+(treeLevel>index)+'"><i aria-hidden="true">'+(treeLevel>index?'✓':'◦')+'</i><b>'+safe(level.name)+'</b><small>'+fmt(level.threshold)+' энергии</small></div>'
      ).join('')+'</div><h3 class="winter-subheading">Личные награды</h3><div class="winter-milestones">'+api.milestones.map(item=>
        '<div class="winter-milestone" data-unlocked="'+Boolean(state.personal[item.id])+'"><i aria-hidden="true">'+(state.personal[item.id]?'✓':'◦')+'</i><b>'+safe(item.name)+' <small>· '+safe(item.label)+'</small></b><small>'+fmt(item.threshold)+' энергии</small></div>'
      ).join('')+'</div><div class="winter-party-callout"><p><b>Как зажглась ёлка</b></p><button type="button" data-winter-action="scene">Посмотреть катсцену</button></div>';
  }

  let recipientId;
  function workshop(state, chapter) {
    const active=chapter==='holiday', api=window.WinterProgress;
    const others=api.listProfiles().filter(profile=>profile.id!==api.profileId);
    const receiver=others.some(profile=>profile.id===recipientId) ? recipientId : others[0]?.id;
    const shipping=preview?api.giftAvailability(receiver):null;
    const limit=state.giftLimit || 3;
    const next=api.gifts.find(item=>!state.crafted[item.id]);
    const ready=active&&next&&state.energy>=next.cost;
    const unavailable=chapter==='closed'&&Date.now()>=api.schedule.end?'Праздничная глава завершилась.':'Мастерская открывается 14 декабря.';
    const body=!active?unavailable:!next?(preview?'Все личные подарки собраны. Можно отправить бесплатную посылку другу.':'Все подарки мастерской собраны.'):ready?
      'Можно собрать подарок «'+next.name+'».':'Для подарка «'+next.name+'» нужно ещё '+fmt(next.cost-state.energy)+' энергии. Энергию дают за победы.';
    return goalCard({symbol:'🎁',title:'Мастерская подарков',body,
      reward:next?.reward,
      progress:next?{label:'Энергия для ближайшего подарка',value:Math.min(state.energy,next.cost),max:next.cost}:null,
      actions:ready?actionButton('craft','Собрать за '+fmt(next.cost)+' энергии',{id:next.id,primary:true,
        description:'Собрать за '+fmt(next.cost)+' энергии — '+next.name})+battleActions('',false):active&&next?battleActions():'',
      extra:active&&next?battleOptions('holiday'):''})+
      '<h4 class="winter-subheading">Твои подарки</h4><div class="winter-card-grid">' +
      api.gifts.map((item,index) => {
        const done=Boolean(state.crafted[item.id]);
        const available=active&&state.energy>=item.cost;
        const label=!active?'Мастерская закрыта':'Нужно ещё '+fmt(item.cost-state.energy)+' энергии';
        return '<article class="winter-card" data-unlocked="'+done+'"'+(item===next?' data-next="true"':'')+'>'+cardArt(['common','rare','epic','legendary'][index%4],'gift')+
          '<h4>'+safe(item.name)+'</h4><p>'+safe(item.description)+'</p><p class="winter-prize">'+safe(item.reward)+'</p>'+
          (done?'<span class="winter-collected">✓ Собран</span>':'<p class="winter-cost">'+fmt(item.cost)+' энергии</p>'+
            (item===next&&ready?'<span class="winter-collected">Готов к сборке</span>':available?
              actionButton('craft','Собрать подарок',{id:item.id,primary:true,description:'Собрать подарок «'+item.name+'» за '+fmt(item.cost)+' энергии'}):
              '<p class="winter-card-state">'+safe(label)+'</p>'))+
          '</article>';
      }).join('')+'</div>' +
      (preview ? '<div class="winter-friends"><h4>Подарок другу</h4><p>Бесплатная посылка приносит другу 2 энергии. Одному игроку можно отправить один подарок.</p>'+
        '<div class="winter-friend-row">'+chooseProfile('Кому отправить',receiver,others,false)+
        '<button type="button" data-winter-action="send" aria-describedby="winter-gift-status"'+(shipping.ok?'':' disabled')+'>Отправить подарок</button></div>'+
        '<p id="winter-gift-status" role="status" tabindex="-1">'+safe(shipping.message)+'</p>'+
        '<p>Отправлено '+fmt(state.sent)+' / '+limit+' · получено '+fmt(state.received)+' / '+limit+'</p></div>' : '');
  }

  const stories = {
    winter:[
      ['Огонёк подо льдом', 'Админити: «Вчера здесь была обычная тропа. Сегодня под озером горит свет. Посмотри, кто оставил эти следы…»'],
      ['Янтарный след', 'Админити: «На карте четыре области. Начни с Пещеры исследователей. За каждый пройденный этап получишь янтарь, а за финалы откроются новые Верити и находки для музея».']
    ],
    holiday:[
      ['Подо льдом', 'Админити бережно нагревает последний кристалл. Внутри, рядом с символом древних Верити, вспыхивает золотая звезда.'],
      ['На главной площади', 'Админити ставит звезду на верхушку ёлки. Лёд трескается, вокруг открывается мастерская, а в снегу загораются первые огни.'],
      ['Сердце праздника', 'Звезде ещё нужна энергия. «Каждая победа добавит огонёк», говорит Админити. «Давайте зажжём ёлку вместе!»']
    ]
  };

  function drawStory() {
    const viewer = sceneDialog.querySelector('canvas');
    const c=viewer.getContext('2d');
    const story=stories[storyChapter];
    const [title, description] = story[sceneStep];
    if(storyChapter==='winter') {
      landscape(c,'winter',1,sceneStep===0?'hero':'detail');
      if(sceneStep===1) {
        adminity(c,320,352,.85);
        fade(c,655,245,65,'#82e8ff8a');
        ellipse(c,655,245,27,22,'#bbf5ff');
        ellipse(c,655,245,21,16,'#2b617e');
        star(c,655,245,13,'#c7fcff');
      }
    } else if (sceneStep===0) {
      landscape(c,'winter',5,'detail');
      fade(c,668,211,83,'#ffcf847f');
      star(c,665,207,46,'#fff1a7');
      crystal(c,666,284,.43,'#9ae7f4a0');
      adminity(c,614,306,.65);
    } else {
      landscape(c,'holiday',sceneStep===1?1:5,'detail');
      adminity(c,282,348,.76);
    }
    sceneDialog.querySelector('h2').textContent=title;
    sceneDialog.querySelector('.winter-scene-description').textContent=description;
    sceneDialog.querySelector('.winter-scene-progress').textContent='Сцена '+(sceneStep+1)+' из '+story.length;
    const destination=storyChapter==='winter'?'К экспедиционной станции':'Вернуться к ёлке';
    sceneDialog.querySelector('[data-scene-next]').textContent=sceneStep===story.length-1?destination:'Следующая сцена';
    if(storyChapter==='winter'&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      viewer.animate?.([{opacity:.82},{opacity:1}],{duration:240,easing:'ease-out'});
    }
  }

  function openStory(chapter='holiday') {
    if(sceneDialog.open)return;
    storyChapter=chapter;
    sceneDialog.dataset.chapter=chapter;
    sceneStep=0;
    drawStory();
    sceneDialog.showModal();
    sceneDialog.querySelector('[data-scene-next]').focus();
  }

  function announce(text, success=false, unit) {
    const node=dashboard.querySelector('#winter-status');
    node.classList.toggle('winter-unlock',Boolean(unit));
    node.textContent=text||'';
    if(unit)node.insertAdjacentHTML('afterbegin',pic(unit,1,44));
    node.dataset.success=success;
  }

  function routeForChapter(chapter) {
    return chapter==='holiday'?'tree':chapter==='closed'?'museum':'station';
  }

  function entries() {
    const api=window.WinterProgress, chapter=api.chapter();
    const [heading,date]=labels[chapter];
    const state=api.getState();
    const found=ownedCount(state);
    const expeditions=window.IceExpeditionsProgress?.state();
    const cleared=Object.keys(expeditions?.completed||{}).length;
    for(const button of entryButtons) {
      button.dataset.chapter=chapter;
      button.hidden=!preview&&chapter==='closed'&&!found&&!cleared&&!state.totalEnergy;
      button.querySelector('strong').textContent=heading;
      button.querySelector('small').textContent=chapter==='closed'?'Открыть зимний архив':chapter==='winter'?
        (cleared?'Продолжить экспедицию · '+cleared+' из 12 этапов':'Открыть экспедиции · '+date):'Открыть зимний ивент · '+date;
      button.querySelector('.winter-entry-snow').textContent=chapter==='holiday'?'✦':'❄';
      const art=button.querySelector('canvas');
      if(art) {
        const level=chapter==='holiday'?state.treeLevel:1;
        const drawing=chapter+'|'+level;
        if(art.dataset.drawing!==drawing) {
          art.dataset.drawing=drawing;
          landscape(art.getContext('2d'),chapter,level);
        }
      }
    }
  }

  function render() {
    const api=window.WinterProgress, chapter=api.chapter(), state=api.getState();
    const iceUI=window.IceExpeditionUI;
    const isIce=Boolean(iceUI&&window.IceExpeditionsProgress)&&(chapter!=='holiday'||['station','museum','amber'].includes(tab));
    const expeditionState=isIce?window.IceExpeditionsProgress.state():null;
    if(chapter!=='holiday'&&(tab==='tree'||tab==='workshop'))tab=routeForChapter(chapter);
    const [title, dates, blurb]=labels[isIce&&chapter==='holiday'?'winter':chapter];
    const displayChapter=chapter==='holiday'&&!isIce?'holiday':'winter';
    const theme=tab==='tree'||tab==='workshop'||(tab==='museum'&&chapter==='holiday')?'holiday':'winter';
    dashboard.dataset.theme=theme;
    dashboard.dataset.ice=String(isIce);
    dashboard.dataset.view=tab;
    dashboard.querySelector('.winter-hero').dataset.chapter=displayChapter;
    dashboard.querySelector('#winter-dashboard-title').textContent=title;
    dashboard.querySelector('.winter-hero-dates').textContent=dates;
    dashboard.querySelector('.winter-hero-blurb').textContent=blurb;
    const art=dashboard.querySelector('.winter-hero-art');
    const artVersion=displayChapter+'|'+(displayChapter==='holiday'?state.treeLevel:state.level);
    if(art.dataset.drawing!==artVersion) {
      art.dataset.drawing=artVersion;
      landscape(art.getContext('2d'),displayChapter,displayChapter==='holiday'?state.treeLevel:state.level);
    }
    const topline=dashboard.querySelector('.winter-topline');
    topline.dataset.chapter=chapter;
    topline.querySelectorAll('.winter-nav [data-winter-action="tab"]').forEach(button=>{
      const {id}=button.dataset;
      button.hidden=chapter!=='holiday'?(id==='tree'||id==='workshop'||id==='amber'&&!isIce):id==='amber'&&!window.IceExpeditionUI;
      if(id==='station')button.lastChild.textContent=iceUI?'Экспедиции':'Станция';
      if(button.dataset.id===tab)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    dashboard.querySelectorAll('[data-winter-action="chapter"]').forEach(button=>{
      button.setAttribute('aria-pressed',String(button.dataset.id===chapterSelection));
    });
    dashboard.querySelector('.winter-wallets').innerHTML=isIce?
      '<div class="winter-wallet" data-currency="amber"><span>◆ Янтарь</span><b>'+fmt(expeditionState.amber)+'</b></div>'+
      '<div class="winter-wallet" data-currency="crystal"><span>❅ Кристаллы</span><b>'+fmt(expeditionState.crystals)+'</b></div>':theme==='holiday'?
      '<div class="winter-wallet" data-currency="energy"><span>Энергия для подарков</span><b>'+fmt(state.energy)+'</b></div>':
      '<div class="winter-wallet"><span>Ледяные осколки</span><b>'+fmt(state.shards)+'</b></div>';
    const sections={station,museum,tree,workshop};
    const content=dashboard.querySelector('.winter-content');
    window.IceExpeditionCave?.dispose();
    const openPanels=[...content.querySelectorAll('details[open][data-winter-panel]')].map(node=>node.dataset.winterPanel);
    const focused=content.contains(document.activeElement)?document.activeElement:null;
    const targetId=focused?.dataset?.id;
    const targetAction=focused?.dataset?.winterAction;
    const targetSelect=focused?.dataset?.winterSelect;
    const targetPanel=focused?.closest('details[data-winter-panel]')?.dataset.winterPanel;
    const sameView=content.dataset.view===chapter+'-'+tab;
    if(isIce) {
      const legacy=()=>ownedCount(state)||state.shards?museum(state)+(state.shards?station(state,'legacy'):''):'';
      content.innerHTML=tab==='station'?iceUI.expedition(expeditionState,chapter):tab==='amber'?iceUI.shop(expeditionState,chapter):iceUI.museum(expeditionState,legacy());
    } else content.innerHTML=sections[tab](state,chapter);
    content.dataset.view=chapter+'-'+tab;
    if(sameView) {
      for(const panel of openPanels) {
        const replacement=content.querySelector('details[data-winter-panel="'+panel+'"]');
        if(replacement)replacement.open=true;
      }
    }
    if(focused) {
      const match=[...content.querySelectorAll('button:not(:disabled), select, summary')].find(node=>
        targetAction ? node.dataset.winterAction===targetAction&&node.dataset.id===targetId :
          targetSelect ? node.dataset.winterSelect===targetSelect :
          node.tagName===focused.tagName&&(!targetPanel||node.closest('details')?.dataset.winterPanel===targetPanel));
      (match||content.querySelector('.winter-goal button'))?.focus({preventScroll:true});
    }
    drawArt(content);
    if(isIce)iceUI.mountContent(content);
  }

  function open(wanted, showIntro=true) {
    if(!dashboard||dashboard.open)return;
    const chapter=window.WinterProgress.chapter();
    battleMap??=Object.hasOwn(MP,M.map)?M.map:'meadow';
    tab=wanted||routeForChapter(chapter);
    museumOwner=window.WinterProgress.profileId;
    announce('');
    render();
    dashboard.showModal();
    dashboard.scrollTop=0;
    if(showIntro&&chapter==='holiday'&&tab==='tree'&&!window.WinterProgress.getState().intro.holiday)openStory();
  }

  function openHoliday(fromParty=false) {
    const api=window.WinterProgress;
    if (!dashboard) return false;
    const previewHoliday=preview&&api.chapter()==='holiday';
    if (api.calendarChapter()!=='holiday'&&!(fromParty&&previewHoliday)) return false;
    if (preview&&!previewHoliday) {
      if (!api.setPreviewChapter('holiday')) return false;
      chapterSelection='holiday';
    }
    if (!dashboard.open) {
      open('tree',!fromParty);
    } else {
      tab='tree';
      announce('');
      render();
      dashboard.scrollTop=0;
      if (!fromParty&&!api.getState().intro.holiday) openStory();
    }
    if (fromParty) {
      dashboard.querySelector('.winter-nav [aria-current]')?.focus({preventScroll:true});
      if (!api.getState().intro.holiday) void api.markIntro('holiday');
    }
    return true;
  }

  function selectChapter(value) {
    if(!window.WinterProgress.setPreviewChapter(value))return announce('Выбор главы не сохранился. Попробуй ещё раз.');
    chapterSelection=value;
    tab=routeForChapter(window.WinterProgress.chapter());
    announce('');
    render();
    const picker=dashboard.querySelector('.winter-chapter-menu');
    picker.open=false;
    picker.querySelector('summary').focus({preventScroll:true});
    dashboard.scrollTop=0;
    if(window.WinterProgress.chapter()==='holiday'&&!window.WinterProgress.getState().intro.holiday)openStory();
  }

  function handleSelect(event) {
    const select=event.target;
    const kind=select.dataset.winterSelect;
    if(kind==='battleMap'||kind==='battleMode') {
      if(kind==='battleMap')battleMap=select.value;
      else battleMode=select.value;
      dashboard.querySelector('.winter-battle-reward').textContent=battlePayout(window.WinterProgress.chapter());
    } else if(kind==='iceMuseum') {
      window.IceExpeditionUI.visitMuseum(select.value);
      render();
    } else if(kind==='museum') {
      museumOwner=select.value;
      render();
      dashboard.querySelector('[data-winter-select="museum"]')?.focus();
    } else if(kind==='friend') {
      recipientId=select.value;
      const shipping=window.WinterProgress.giftAvailability(recipientId);
      dashboard.querySelector('[data-winter-action="send"]').disabled=!shipping.ok;
      dashboard.querySelector('#winter-gift-status').textContent=shipping.message;
    }
  }

  async function handleAction(event) {
    const chapterMenu=dashboard.querySelector('.winter-chapter-menu[open]');
    if(chapterMenu&&!chapterMenu.contains(event.target))chapterMenu.open=false;
    const button=event.target.closest('[data-winter-action]');
    if(!button)return;
    const {winterAction:action,id}=button.dataset;
    if(action==='back')return dashboard.close();
    if(action==='chapter')return selectChapter(id);
    if(action.startsWith('ice-')&&window.IceExpeditionUI) {
      const content=dashboard.querySelector('.winter-content');
      return window.IceExpeditionUI.perform(action.slice(4),id,content,{refresh:render,announce,intro:()=>openStory('winter'),
        close:()=>dashboard.close(),reopen:()=>open('station')});
    }
    if(action==='tab') {
      tab=id;
      announce('');
      render();
      dashboard.scrollTop=0;
      return dashboard.querySelector('.winter-nav [aria-current]')?.focus({preventScroll:true});
    }
    if(action==='party') {
      if(window.WinterParty?.open) return window.WinterParty.open();
      return announce('Праздничная площадка ещё загружается.');
    }
    if(action==='scene')return openStory(id==='winter'?'winter':'holiday');
    if(action==='battle') {
      journey={tab, from:cur, mode:battleMode, map:battleMap, chapter:window.WinterProgress.chapter()};
      dashboard.close();
      start(journey.mode);
      $('winter-loadout-plan').focus();
      return;
    }
    if(busy)return;
    const api=window.WinterProgress;
    const operations={
      research:()=>api.research(id),
      craft:()=>api.craft(id),
      send:()=>api.sendGift(dashboard.querySelector('[data-winter-select="friend"]')?.value)
    };
    if(!operations[action])return;
    busy=true;
    button.disabled=true;
    const rewardUnit=action==='research'&&api.artifacts.find(item=>item.id===id)?.unit;
    const alreadyOwned=rewardUnit&&Boolean(M.own[rewardUnit]);
    try {
      const result=await operations[action]();
      if(result.ok&&rewardUnit) {
        const name=TY[rewardUnit].n;
        if(alreadyOwned)announce(result.award.name+' теперь в музее. '+name+' уже есть в коллекции.',true);
        else announce(name+' теперь в коллекции! Выбери его в снаряжении перед следующим боем.',true,rewardUnit);
      } else announce(result.message,result.ok);
    } catch {
      announce('Не удалось сохранить. Попробуй ещё раз.');
    } finally {
      busy=false;
      render();
      if(dashboard.open&&!button.isConnected) {
        const target=action==='send'?'#winter-gift-status':'.winter-goal button';
        dashboard.querySelector(target)?.focus({preventScroll:true});
      }
    }
  }

  function previewToolbar() {
    if(!preview)return '';
    const api=window.WinterProgress;
    const id=api.profileId==='friend'?'pilot':'friend';
    const name=api.listProfiles().find(profile=>profile.id===api.profileId)?.name;
    return '<details class="winter-chapter-menu"><summary>Тестовый профиль</summary><div class="winter-chapter-choices">'+
      '<p>'+safe(name)+'</p><a class="winter-profile-link" href="'+safe(api.profileURL(id))+'">'+
      (id==='friend'?'Перейти к профилю исследователя':'Перейти к профилю друга')+'</a></div></details>';
  }

  function placeEntry(target, illustrated=false) {
    if(!target)return;
    const button=document.createElement('button');
    button.type='button';
    button.className='winter-entry';
    button.innerHTML=(illustrated?canvas('hero','winter-entry-art'):'')+
      '<span class="winter-entry-snow" aria-hidden="true">❄</span><span><strong></strong><small></small></span>';
    button.addEventListener('click',()=>open());
    target.prepend(button);
    entryButtons.push(button);
  }

  function returnToEvent() {
    if(!journey)return;
    const {from,tab:section}=journey;
    journey=null;
    scr(from);
    open(section);
    dashboard.querySelector('[aria-current="page"]')?.focus({preventScroll:true});
  }

  function expeditionVictory({mode,map,chapter}, award) {
    const state=window.WinterProgress.getState();
    const next=expeditionFinds().find(item=>!state.artifacts[item.id]);
    const ready=next&&state.level>=next.level&&state.shards>=next.cost;
    journey={from:journey?.from||'menu',tab:'station',mode,map,chapter};
    battleMode=mode;
    battleMap=map;
    const button=$('winter-match-return');
    button.textContent=ready?'Исследовать на станции':'К экспедиционной станции';
    button.hidden=false;
    const hint=!next?'Все находки в музее.':ready?'Можно исследовать «'+next.name+'».':
      'До находки «'+next.name+'» ещё '+shards(Math.max(0,next.cost-state.shards))+'.';
    return 'Получено '+shards(award)+'. '+hint;
  }

  function mountBattleReturn() {
    const back=$('loback'), originalBack=back.onclick, ordinaryBack=back.textContent;
    const plan=document.createElement('p');
    plan.id='winter-loadout-plan';
    plan.tabIndex=-1;
    plan.hidden=true;
    $('lomode').parentElement.after(plan);
    const returnButton=document.createElement('button');
    returnButton.id='winter-match-return';
    returnButton.type='button';
    returnButton.hidden=true;
    returnButton.onclick=returnToEvent;
    $('winter-match-reward').nextElementSibling.prepend(returnButton);
    back.onclick=function () {
      if(journey)return returnToEvent();
      return originalBack.apply(this,arguments);
    };
    const setScreen=scr;
    scr=function () {
      const result=setScreen.apply(this,arguments);
      if(journey&&cur!=='lo'&&cur!=='game')journey=null;
      plan.hidden=!(journey&&cur==='lo');
      back.textContent=plan.hidden?ordinaryBack:returnLabels[journey.tab];
      if(!plan.hidden)plan.textContent=battleDescription(journey.chapter,journey.mode,journey.map)+'. Выбери Верити, затем нажми «В бой!».';
      returnButton.hidden=!(journey&&cur==='game');
      if(!returnButton.hidden)returnButton.textContent=returnLabels[journey.tab];
      return result;
    };
  }

  function selectedBattleMap(mode) {
    return cur==='lo'&&journey?.mode===mode?journey.map:undefined;
  }

  function mount() {
    if(dashboard||!window.WinterProgress)return;
    dashboard=document.createElement('dialog');
    dashboard.id='winter-dashboard';
    dashboard.setAttribute('aria-labelledby','winter-dashboard-title');
    dashboard.innerHTML='<div class="winter-toolbar"><button type="button" data-winter-action="back" autofocus>Закрыть ивент</button>'+previewToolbar()+'</div>'+
      '<div class="winter-hero">'+canvas('hero','winter-hero-art')+'<div class="winter-hero-copy"><p class="winter-dates winter-hero-dates"></p>'+
      '<h2 id="winter-dashboard-title"></h2><p class="winter-hero-blurb"></p></div></div>'+
      '<div class="winter-topline"><nav class="winter-nav" aria-label="Разделы зимнего ивента">'+Object.entries(areas).map(([id,name])=>'<button type="button" data-winter-action="tab" data-id="'+id+'"><span aria-hidden="true">'+areaIcons[id]+'</span>'+name+'</button>').join('')+
      '</nav><div class="winter-wallets"></div></div><div id="winter-status" class="winter-status" role="status" aria-live="polite"></div><div class="winter-content"></div>';
    dashboard.addEventListener('click',handleAction);
    dashboard.addEventListener('change',handleSelect);
    dashboard.addEventListener('cancel', event=>{
      const picker=dashboard.querySelector('.winter-chapter-menu[open]');
      if(!picker)return;
      event.preventDefault();
      picker.open=false;
      picker.querySelector('summary').focus({preventScroll:true});
    });
    dashboard.addEventListener('close',()=>{
      window.IceExpeditionCave?.dispose();
      if(cur==='menu'||cur==='lobby')entryButtons.find(button=>button.getClientRects().length)?.focus();
    });
    document.body.append(dashboard);
    if(preview) {
      try {
        const selection=sessionStorage.getItem('svtd-winter-2026-preview-chapter');
        if(['winter','holiday','calendar'].includes(selection))chapterSelection=selection;
      } catch {}
    }
    sceneDialog=document.createElement('dialog');
    sceneDialog.id='winter-story';
    sceneDialog.setAttribute('aria-labelledby','winter-story-title');
    sceneDialog.innerHTML='<canvas width="960" height="390" aria-hidden="true"></canvas><div class="winter-scene-copy"><p class="winter-scene-progress" aria-live="polite"></p><h2 id="winter-story-title"></h2><p class="winter-scene-description"></p>'+
      '<div><button type="button" data-scene-skip>Пропустить катсцену</button><button type="button" data-scene-next>Следующая сцена</button></div></div>';
    sceneDialog.querySelector('[data-scene-skip]').onclick=()=>sceneDialog.close();
    sceneDialog.querySelector('[data-scene-next]').onclick=()=>{
      if(++sceneStep>=stories[storyChapter].length)sceneDialog.close();
      else drawStory();
    };
    sceneDialog.addEventListener('close',()=>{ void window.WinterProgress.markIntro(storyChapter); });
    document.body.append(sceneDialog);
    mountBattleReturn();
    placeEntry($('menu'),true);
    placeEntry($('lobby'),true);
    entries();
    window.addEventListener('winterchange',()=>{
      entries();
      if(dashboard.open&&!busy)render();
    });
    const updateIce=()=>{entries();if(dashboard.open&&!busy&&dashboard.dataset.ice==='true')render();};
    window.IceExpeditionsProgress?.subscribe(updateIce);
    window.IceExpeditionsBattle?.subscribe(updateIce);
    window.IceExpeditionsBattle?.onReturn(data=>{
      window.IceExpeditionUI?.setResult(data);
      open('station');
      if(data?.wantCave)window.IceExpeditionCave?.openScene(true);
    });
  }

  window.WinterUI={mount,open,openHoliday,openHolidayFromParty:()=>openHoliday(true),selectedBattleMap,expeditionVictory};
})();

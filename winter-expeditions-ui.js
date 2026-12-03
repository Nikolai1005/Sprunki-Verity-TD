(() => {
  'use strict';

  const scenery = [
    {color:'#a9e8cf', dark:'#306a70', light:'#7ccdeb', land:'#24516b', icon:'❄', text:'У входа в пещеру разведчики мешают первой экспедиции.'},
    {color:'#ffdb99', dark:'#7a4b35', light:'#d49162', land:'#593d52', icon:'◆', text:'Смола ускоряет соседних Шумов. Сначала разбирайся с теми, кто её несёт.'},
    {color:'#ff9d8b', dark:'#703e58', light:'#c2878b', land:'#553954', icon:'▲', text:'Крепкие Шумы бьют сильнее, а костяные дубины выбивают башни из боя.'},
    {color:'#d9b8ff', dark:'#504173', light:'#9580c7', land:'#342954', icon:'◈', text:'Всадники прикрывают друг друга. Следи за рёвом тираннозавра и последним поворотом.'}
  ];
  const mammothNotes = ['Выходит на дорогу, держит проход и бьёт ледяным мечом.','Мамонт выдерживает больше ударов. После падения восстановление занимает 20 секунд.','Оставь рядом стрелка, чтобы он воспользовался передышкой.'];
  const displays = { '1-3':['Журнал исследователя','Ледяной Исследователь оставил схему ходов под озером.','✧'], '2-3':['Янтарное сердце','Смола сохранила тепло под толстой коркой льда.','◆'], '3-3':['Бивень ледяного мамонта','Следы на льду ведут глубже, к древним пещерам.','⌁'], '4-3':['Клык первобытного тираннозавра','Последний путь на карте найден. Возвращайся сюда с напарником.','◈'], cavern:['Ложе древнего мамонта','У руля экспедиции теперь два хранителя.','❅'] };
  const safe = value => esc(String(value ?? ''));
  const p = () => window.IceExpeditionsProgress;
  const engine = () => window.IceExpeditionsBattle;
  const all = () => window.IceExpeditionStages || [];
  let selected, scrollLeft=0, jumpZone, preferCave=false, museumProfile;

  function button(action,label,{id='', className='', disabled=false, pressed, description}={}) {
    return '<button type="button" data-winter-action="ice-'+action+'"'+(id?' data-id="'+safe(id)+'"':'')+
      (className?' class="'+className+'"':'')+(disabled?' disabled':'')+(pressed==null?'':' aria-pressed="'+pressed+'"')+
      (description?' aria-label="'+safe(description)+'"':'')+'>'+safe(label)+'</button>';
  }

  function nickname(id) {
    return p().profiles().find(profile=>profile.id===id)?.name||id;
  }

  function stageLabel(stage) {
    return stage.zone+'–'+stage.level+(stage.boss?' · Босс':'');
  }

  function enemyName(enemy) {
    return typeof enemy==='string'?enemy:enemy.name;
  }

  function chooseStage(state) {
    const stages=all();
    const stage=stages.find(item=>item.id===selected)||stages.find(item=>!state.completed[item.id])||stages.at(-1);
    selected=stage?.id;
    return stage;
  }

  function map(state,stage) {
    return '<div class="ice-map-heading"><div><h3 id="ice-map-title">Карта экспедиций</h3><p>'+Object.keys(state.completed).filter(id=>all().some(s=>s.id===id)).length+' из 12 этапов</p></div>'+
      '<div class="ice-map-paging">'+button('map-prev','‹',{description:'Предыдущая область'})+button('map-next','›',{description:'Следующая область'})+'</div></div>'+
      '<div class="ice-map" aria-labelledby="ice-map-title" tabindex="0">'+scenery.map((art,i)=>{
        const zone=i+1, stages=all().filter(item=>item.zone===zone);
        if(!stages.length)return '';
        return '<article class="ice-region" data-ice-region="'+zone+'" style="--zone-color:'+art.color+';--zone-dark:'+art.dark+'">'+
          '<canvas class="ice-region-art" width="360" height="176" aria-hidden="true"></canvas><div class="ice-region-copy"><p>'+safe(stages[0].difficulty)+'</p><h4>'+safe(stages[0].zoneName)+'</h4></div>'+
          '<div class="ice-trail" aria-label="Этапы области">'+stages.map(item=>button('select',stageLabel(item),{id:item.id,pressed:item===stage,
            className:'ice-node '+(state.completed[item.id]?'ice-cleared':p().canPlay(item.id).ok?'ice-ready':'ice-locked'),
            description:stageLabel(item)+' · '+item.name+' · '+(state.completed[item.id]?'пройден':p().canPlay(item.id).ok?'доступен':'закрыт')})).join('')+'</div></article>';
      }).join('')+'</div>';
  }

  function partnerPanel(state) {
    if(!state.soloFinal||state.duoFinal)return '';
    if(!window.WINTER_PREVIEW) return '<section class="ice-pair" aria-labelledby="ice-pair-title"><h3 id="ice-pair-title">Финал вдвоём</h3>'+
      '<p>Совместный бой, пещеру и разморозку Мамонтити можно пройти в отдельной тестовой игре в двух вкладках одного браузера. Прогресс теста сохраняется отдельно.</p>'+
      '<a class="ice-test-link" href="https://svtd-ice-expedition-test.confidenttapioca2.chatgpt.site/" target="_blank" rel="noopener">Открыть тест финала</a></section>';
    const pair=state.pair;
    const partner=pair?.members?.find(id=>id!==p().profileId);
    const initiator=pair?.members?.[0]===p().profileId;
    let body;
    if(pair?.status==='invited') {
      body=initiator?'<p>Ждём ответа от '+safe(nickname(partner))+'.</p><div class="ice-buttons">'+button('decline','Отменить приглашение')+'</div>':
        '<p>'+safe(nickname(partner))+' зовёт тебя в финал.</p><div class="ice-buttons">'+button('accept','Принять приглашение',{className:'winter-action'})+
        button('decline','Отклонить')+'</div>';
    } else if(pair?.status==='ready') {
      const active=engine()?.room?.(pair.id);
      body='<p>Твой напарник — <strong>'+safe(nickname(partner))+'</strong>.</p><div class="ice-buttons">'+(initiator?
        button('host','Подготовить совместный бой',{className:'winter-action'}):active?button('join','Присоединиться к бою',{className:'winter-action'}):'<p>Хозяин ещё не запустил бой.</p>')+
        (!active?button('decline','Выйти из пары'):'')+'</div>';
    } else {
      const candidates=p().profiles().filter(other=>other.id!==p().profileId&&other.soloFinal&&!other.partnerId);
      const testProfile=p().profileId==='friend'?'pilot':'friend';
      const testing=window.WINTER_PREVIEW?'<a class="ice-test-link" href="'+safe(p().profileURL(testProfile))+'" target="_blank" rel="noopener">Открыть второй тестовый профиль</a>':'';
      body=(candidates.length?'<div class="ice-friend-row"><label>Напарник<select data-ice-input="partner">'+candidates.map(other=>'<option value="'+safe(other.id)+'">'+safe(other.name)+'</option>').join('')+'</select></label>'+
        button('invite','Пригласить',{className:'winter-action'})+'</div>':'<p>Пока нет свободного напарника с личной победой.</p>')+testing;
    }
    return '<section class="ice-pair" aria-labelledby="ice-pair-title"><h3 id="ice-pair-title">Финал вдвоём</h3><p>Каждый побеждает тирекса сам. Затем вы проходите этот бой вместе.</p>'+
      body+(window.WINTER_PREVIEW?'<p class="ice-test-note">В закрытом тесте кооператив связывает две вкладки этого браузера.</p>':'')+'</section>';
  }

  function expedition(state,chapter) {
    const stage=chooseStage(state);
    if(!stage)return '<p>Карта загружается…</p>';
    const permission=p().canPlay(stage.id);
    const done=Boolean(state.completed[stage.id]);
    const isWinter=chapter==='winter';
    const cave=state.duoFinal&&state.pair?window.IceExpeditionCave?.render(state)||'':'';
    return map(state,stage)+'<section class="ice-order" aria-labelledby="ice-order-title"><div class="ice-order-copy">'+
      '<p class="ice-kicker">Этап '+safe(stageLabel(stage))+' · '+stage.waves+' волн</p><h3 id="ice-order-title">'+safe(stage.name)+'</h3>'+
      '<p>'+safe(scenery[stage.zone-1].text)+'</p><div class="ice-payout"><span>◆ '+(done?stage.repeatAmber:stage.amber)+' янтаря</span>'+
      (!done&&stage.crystal?'<span>❅ '+stage.crystal+' кристалл</span>':'')+'</div></div><div class="ice-order-actions">'+
      button('launch',done?'Повторить этап':'В экспедицию',{id:stage.id,className:'winter-action',disabled:!isWinter||!permission.ok})+
      (!isWinter?'<p>Маршрут доступен во время ледяной главы.</p>':!permission.ok?'<p>'+safe(permission.message)+'</p>':'')+'</div>'+
      '<details class="ice-enemies"><summary>Кого встретишь</summary><ul>'+stage.enemies.map(enemy=>'<li>'+safe(enemyName(enemy))+'</li>').join('')+'</ul>'+
      (stage.boss?'<p><strong>Босс — '+safe(enemyName(stage.boss))+'</strong></p><p>'+safe(stage.bossDetail)+'</p>':'')+'</details></section>'+
      (isWinter?partnerPanel(state):'')+cave+
      '<div class="ice-guide"><details><summary>Как играть</summary><p>Пройди два боя в области и вызови босса на третьем этапе. Янтарь трать в магазине. За первые победы в Первобытной местности дадут кристаллы.</p></details>'+
      button('intro','Послушать Админити')+'</div>';
  }

  function showCost(product) {
    return product.crystals?'❅ '+product.crystals+' кристалла':'◆ '+product.amber+' янтаря';
  }

  function shop(state,chapter) {
    const products=Array.isArray(p().products)?p().products:Object.values(p().products);
    const available=chapter==='winter'||Object.keys(state.completed).length>0;
    return '<div class="ice-section-head"><h3>Магазин янтаря</h3><p>Верити открываются за победу над боссом области и ресурсы. Косметика меняет оформление.</p></div><div class="ice-shop">'+products.map(product=>{
      const unit=product.unit;
      const owned=state.owned.includes(product.id)||Boolean(state.purchased[product.id]);
      const permission=p().canBuy(product.id);
      const requirement=all().find(stage=>stage.id===product.stage);
      const notes=p().unitNotes?.[unit];
      return '<article class="ice-product" data-ice-product="'+safe(product.id)+'"><div class="ice-product-art">'+
        (unit?pic(unit,1,77):'<span aria-hidden="true">'+(product.id==='winter_star'?'✧':product.id==='ice_lantern'?'❄':'◇')+'</span>')+'</div><div class="ice-product-copy">'+
        '<p class="ice-kicker">'+(unit?safe(RA[unit])+' · Limited':'Косметика')+'</p><h4>'+safe(product.name)+'</h4>'+(!owned&&requirement?'<p>Условие · '+safe(requirement.difficulty)+' · победи босса</p>':'')+
        '<p>'+safe(product.description)+'</p></div><div class="ice-product-action">'+(owned?'<strong class="ice-owned">✓ Получено</strong>':
        '<strong>'+showCost(product)+'</strong>'+button('buy',unit?'Разблокировать':'Купить',{id:product.id,className:'winter-action',disabled:!available||!permission.ok})+
        (!permission.ok&&permission.message?'<small>'+safe(permission.message)+'</small>':''))+'</div>'+
        (notes?'<details class="ice-phases" data-winter-panel="ice-phase-'+safe(unit)+'"><summary>Посмотреть фазы</summary><div>'+[notes.first,notes.second].map((line,i)=>
          '<figure>'+pic(unit,i+1,65)+'<figcaption><b>Фаза '+(i+1)+'</b>'+safe(line)+'</figcaption></figure>').join('')+'</div><p>'+safe(notes.tip)+'</p></details>':'')+'</article>';
    }).join('')+'</div>';
  }

  function museum(state,legacy) {
    const profile=p().profileId;
    const visitors=p().profiles().filter(other=>other.id!==profile);
    const visit=visitors.find(other=>other.id===museumProfile);
    const discoveries=visit?p().exhibits(visit.id):state.discoveries;
    const selector=visitors.length?'<label class="ice-museum-picker">Чья экспозиция<select data-ice-input="museum" data-winter-select="iceMuseum">'+
      '<option value="'+safe(profile)+'">Моя</option>'+visitors.map(other=>'<option value="'+safe(other.id)+'"'+(other===visit?' selected':'')+'>'+safe(other.name)+'</option>').join('')+'</select></label>':'';
    const total=Object.keys(displays).length;
    const found=Object.keys(displays).filter(id=>discoveries[id]).length;
    const mamont=M.own.ancientmamontity;
    const phases=mammothNotes;
    return '<div class="ice-section-head"><h3>Музей Веритии</h3><p>'+found+' из '+total+' находок.'+(visit?'':' Побеждай боссов и исследуй пещеру, чтобы пополнять экспозицию.')+'</p>'+selector+'</div>'+
      '<div class="ice-museum">'+Object.entries(displays).map(([id,[title,body,symbol]])=>{
        const unlocked=Boolean(discoveries[id]);
        return '<article data-found="'+unlocked+'"><span aria-hidden="true">'+(unlocked?symbol:'◇')+'</span><h4>'+safe(unlocked?title:'Неизвестная находка')+'</h4><p>'+safe(unlocked?body:id==='cavern'?'Исследуй пещеру после совместного финала.':'Победи босса области '+id[0]+'.')+'</p></article>';
      }).join('')+'</div>'+(visit?'':'<div class="ice-relic"><div>'+pic('ancientmamontity',1,72)+'</div><div><p class="ice-kicker">Relic · Совместная экспедиция</p><h4>Ancient Mamontity</h4><p>'+(mamont?'✓ В твоей коллекции.':window.WINTER_PREVIEW?'Открой пещеру вдвоём и разморозь мамонта.':'Пещера и разморозка доступны в тесте совместного финала.')+'</p>'+
      '<details class="ice-phases" data-winter-panel="ice-relic-phases"><summary>Посмотреть фазы</summary><div>'+[1,2].map(phase=>'<figure>'+pic('ancientmamontity',phase,65)+
        '<figcaption><b>Фаза '+phase+'</b>'+safe(phases[phase-1])+'</figcaption></figure>').join('')+'</div><p>'+safe(phases[2])+'</p></details></div></div>')+
      (legacy?'<details class="ice-legacy" data-winter-panel="ice-legacy"><summary>Находки прежней экспедиции</summary>'+legacy+'</details>':'');
  }

  function drawMap(ctx,zone) {
    const {color,light,land}=scenery[zone-1];
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,land);sky.addColorStop(1,light);
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#ffde9e';ctx.beginPath();ctx.arc(w-65,39,19,0,Math.PI*2);ctx.fill();
    for(let depth=0;depth<3;depth++) {
      ctx.fillStyle=depth===0?color:depth===1?light:land;
      ctx.globalAlpha=depth===0?.34:depth===1?.59:1;
      ctx.beginPath();ctx.moveTo(0,h);
      for(let x=0;x<=w;x+=22)ctx.lineTo(x,69+depth*23+Math.sin(x*.036+zone+depth)*18+Math.cos(x*.093+zone)*11);
      ctx.lineTo(w,h);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.save();
    ctx.translate(237,45);
    ctx.lineJoin='round';
    if(zone===1) {
      ctx.strokeStyle='#c8f6fe';ctx.lineWidth=7;ctx.fillStyle='#153751';
      ctx.beginPath();ctx.moveTo(-44,66);ctx.quadraticCurveTo(-31,-5,9,0);ctx.quadraticCurveTo(45,5,57,66);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#67b1d0';
      for(const [x,y,length] of [[-25,24,16],[-8,10,20],[9,9,13],[25,15,17],[42,37,11]]) {
        ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x+4,y);ctx.lineTo(x,y+length);ctx.fill();
      }
    } else if(zone===2) {
      for(const [x,y,size] of [[-29,30,27],[8,20,36],[42,40,22]]) {
        ctx.fillStyle='#684356';ctx.fillRect(x,y,size,size*.8);
        ctx.fillStyle='#a26961';ctx.strokeStyle='#ffd598';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x-5,y);ctx.lineTo(x+size/2,y-size*.5);ctx.lineTo(x+size+5,y);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#ffe2a1';ctx.fillRect(x+size*.38,y+size*.26,5,7);
      }
    } else if(zone===3) {
      ctx.strokeStyle='#f9d4b8';ctx.lineWidth=5;
      ctx.beginPath();ctx.moveTo(-31,57);ctx.bezierCurveTo(-21,32,14,41,20,12);ctx.bezierCurveTo(31,35,19,59,-3,64);ctx.stroke();
      ctx.beginPath();ctx.moveTo(20,66);ctx.bezierCurveTo(37,56,48,41,43,24);ctx.stroke();
    } else {
      ctx.strokeStyle='#d5cced';ctx.lineWidth=3.3;
      ctx.beginPath();ctx.moveTo(-31,57);ctx.quadraticCurveTo(8,52,36,23);ctx.lineTo(53,21);ctx.stroke();
      for(const [x,y] of [[-13,53],[1,48],[14,42],[26,33]]) {
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+9,y+7,x+4,y+17);ctx.stroke();
      }
      ctx.beginPath();ctx.moveTo(40,20);ctx.lineTo(57,16);ctx.lineTo(62,23);ctx.lineTo(54,29);ctx.lineTo(40,27);ctx.closePath();ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([6,8]);
    ctx.beginPath();ctx.moveTo(11,136);ctx.bezierCurveTo(127,78,207,167,w-4,106);ctx.stroke();ctx.setLineDash([]);
    for(let i=0;i<8;i++) {
      const x=12+(i*53+zone*17)%334,y=111+(i*31)%48;
      ctx.fillStyle=i%3===0?'#fed497':light;ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(x+7,y-14-i%3*3);ctx.lineTo(x+14,y);ctx.lineTo(x+8,y+5);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#eefbff77';ctx.beginPath();ctx.moveTo(x+7,y-13);ctx.lineTo(x+8,y+4);ctx.stroke();
    }
  }

  function mountContent(content) {
    const track=content.querySelector('.ice-map');
    if(track) {
      const target=jumpZone&&track.querySelector('[data-ice-region="'+jumpZone+'"]');
      track.scrollLeft=target?target.offsetLeft-track.firstElementChild.offsetLeft:scrollLeft;
      jumpZone=undefined;
      const update=()=>{
        scrollLeft=track.scrollLeft;
        const prev=content.querySelector('[data-winter-action="ice-map-prev"]');
        const next=content.querySelector('[data-winter-action="ice-map-next"]');
        if(prev)prev.disabled=scrollLeft<=2;
        if(next)next.disabled=track.scrollWidth-track.clientWidth-scrollLeft<=2;
      };
      track.addEventListener('scroll',update,{passive:true});
      for(const node of track.querySelectorAll('canvas'))drawMap(node.getContext('2d'),Number(node.parentElement.dataset.iceRegion));
      update();
    }
    window.IceExpeditionCave?.mount(content);
    if(preferCave&&content.querySelector('#winter-ice-cave')) {
      preferCave=false;
      requestAnimationFrame(()=>content.querySelector('#winter-ice-cave')?.scrollIntoView({block:'start'}));
    }
  }

  function setResult(data) {
    if(data?.stage) {
      const completedId=typeof data.stage==='string'?data.stage:data.stage.id;
      const stages=all();
      const next=data.result?.ok&&!data.wantCave?stages[stages.findIndex(item=>item.id===completedId)+1]:null;
      selected=next?.id||completedId;
      jumpZone=Number(selected?.split('-')[0]);
    }
    preferCave=Boolean(data?.wantCave);
  }

  async function perform(action,id,content,hooks) {
    if(action==='select'){selected=id;hooks.refresh();return;}
    if(action==='map-prev'||action==='map-next') {
      const map=content.querySelector('.ice-map');
      map?.scrollBy({left:(action==='map-next'?1:-1)*map.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      return;
    }
    if(action==='intro'){hooks.intro();return;}
    const pair=p().state().pair;
    const work={invite:()=>p().invite(content.querySelector('[data-ice-input="partner"]')?.value),accept:()=>p().respondInvite(true),
      decline:()=>p().respondInvite(false),buy:()=>p().buy(id)};
    if(action==='launch'||action==='host'||action==='join') {
      const stageId=action==='launch'?id:'4-3';
      const options=action==='host'?{pairId:pair?.id,partnerId:pair?.members?.[1]}:undefined;
      hooks.close();
      try {
        const result=await (action==='join'?engine().join(pair?.id):engine().launch(stageId,options));
        if(result===false||result?.ok===false){hooks.reopen();hooks.announce(result?.message||'Не удалось начать бой.');}
      } catch {hooks.reopen();hooks.announce('Не удалось начать бой.');}
      return;
    }
    if(!work[action])return;
    try {
      const result=await work[action]();
      hooks.announce(result?.message||'Не удалось сохранить.',Boolean(result?.ok),result?.ok&&action==='buy'?(Array.isArray(p().products)?p().products:Object.values(p().products)).find(item=>item.id===id)?.unit:undefined);
    } catch { hooks.announce('Не удалось сохранить. Попробуй ещё раз.'); }
    hooks.refresh();
  }

  window.IceExpeditionUI={expedition,shop,museum,mountContent,setResult,perform,visitMuseum(id){museumProfile=id;}};
})();

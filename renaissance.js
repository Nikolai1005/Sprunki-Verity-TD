function rewardAnimation(element){
  if(!element||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  element.animate([
    {transform:'translateY(5px)',opacity:.4},
    {transform:'translateY(-2px)',opacity:1,offset:.65},
    {transform:'translateY(0)',opacity:1}
  ],{duration:300,easing:'ease-out'});
}

const promoBack=$('promo-back');
const promoScreen=$('promo');
const backFromPromo=promoBack.onclick;
promoBack.onclick=function(event){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return backFromPromo.call(this,event);
  if(promoBack.disabled)return;
  promoBack.disabled=true;
  const exit=promoScreen.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(6px)'}],
    {duration:145,easing:'ease-in'});
  exit.finished.finally(()=>{
    promoBack.disabled=false;
    if(cur==='promo')backFromPromo.call(this,event);
  });
};

const renNumber=new Intl.NumberFormat('ru',{maximumFractionDigits:2});
const renPercent=value=>renNumber.format(value)+'%';

function confirmPurchase(name,price,commit,details=''){
  const screen=cur, category=SH.tab;
  let consumed=false;
  mOpen('Подтвердить покупку','<div class="ren-confirm"><h3>'+esc(name)+'</h3><p>Стоимость <strong>'+esc(price)+'</strong></p>'+details+'</div>',[
    ['Подтвердить',()=>{
      if(consumed)return;
      consumed=true;
      mClose();
      if(cur===screen&&(screen!=='shp'||category===SH.tab))commit();
    }],
    ['Отмена',mClose]
  ]);
}

function caseOddsHTML(entries){
  return '<ul class="ren-odds" aria-label="Шансы следующего открытия">'+entries.map(([key,chance])=>
    '<li>'+pic(key,1,28)+'<span>'+esc(TY[key].n)+'</span><strong>'+renPercent(chance)+'</strong></li>'
  ).join('')+'</ul>';
}

function basicCaseDetails(id){
  const profile=M;
  const upcoming=(profile.opens||0)+1;
  const guarantees=id===1?[
    !profile.own.phonk?upcoming>=40?'Phonkity гарантирован':'Phonkity гарантирован к 40-му открытию':null,
    !profile.own.lord?profile.done.hard?upcoming>=60?'Lord Verity гарантирован':'Lord Verity гарантирован к 60-му открытию':
      'Гарантия Lord Verity открывается после Сложной':null
  ].filter(Boolean):[];
  if(id===1&&upcoming>=60&&!profile.own.phonk&&!profile.own.lord&&profile.done.hard){
    guarantees.splice(0,guarantees.length,'Сейчас гарантирован Lord Verity. Следующим выпадет Phonkity.');
  }
  return '<p>Дубликат возвращает 120 🪙.</p>'+caseOddsHTML(basicCaseOdds(id))+
    (guarantees.length?'<p class="ren-case-note">'+guarantees.join(' · ')+'</p>':'');
}

function confirmBasicCase(id){
  const box=BASIC_CASES[id];
  confirmPurchase(box.name,box.price+(id===1?' 🪙':' 🎃'),()=>opn(id),basicCaseDetails(id));
}

function caseShopHTML(){
  const boxes=[1,2].map(id=>{
    const box=BASIC_CASES[id],price=box.price+(id===1?' 🪙':' 🎃');
    return '<article class="ren-case"><div class="ren-case-head"><img src="'+CRIMG[0]+'" width="64" height="64" alt=""><div>'+
      '<h3>'+box.name+'</h3><strong class="ren-price">'+price+'</strong></div></div>'+
      '<details><summary>Содержимое и шансы</summary>'+basicCaseDetails(id)+'</details>'+
      '<button type="button" class="go" data-basic-case="'+id+'" '+(M[box.currency]<box.price?'disabled':'')+'>Открыть за '+price+'</button></article>';
  });
  const canBuy=(M.gem||0)>=MCPRICE;
  const left=Math.max(1,10-(M.mcp||0));
  boxes.push('<article class="ren-case"><div class="ren-case-head"><img src="'+MCIMG+'" width="64" height="64" alt="">'+
    '<div><h3>Мифический кейс</h3><strong class="ren-price">'+MCPRICE+' 💎</strong></div></div>'+
    '<details><summary>Содержимое и шансы</summary><p>Дубликат возвращает 3 000 🪙.</p>'+caseOddsHTML(mythicCaseOdds())+
    (!M.own.pressity?'<p class="ren-case-note">'+(left===1?'Следующее открытие гарантирует Pressity.':
      'Pressity гарантирован не позднее чем через '+left+' откр.')+'</p>':'')+'</details>'+
    '<button type="button" class="go" id="mcgo" '+(canBuy?'':'disabled')+'>Открыть за '+MCPRICE+' 💎</button></article>');
  boxes.push('<article class="ren-case"><div class="ren-case-head"><img src="'+CRIMG[1]+'" width="64" height="64" alt="">'+
    '<div><h3>Ящик питомцев</h3><strong class="ren-price">'+PC1+' 💎 · 5 за '+PC5+' 💎</strong></div></div>'+
    '<button type="button" id="ren-shop-pets">Содержимое и шансы</button></article>');
  return '<div class="ren-shop-cases">'+boxes.join('')+'</div>';
}

const inventoryRoles={
  support:{label:'Поддержка',keys:['lovity','sadity','lord','metronity','discolordity','cornucopity','polarity','fx_sweet','fx_mood']},
  crowd:{label:'Урон по группе',keys:['simonity','cruelity','pumpkinity','galaxity','jack','phonk','skel','reaper','byehw','fx_abyss','fx_dracul','fx_glitchk','bombity','pieity','harvestity','turkinity','prismity','voltity','hackol','pressity','hacker']},
  control:{label:'Контроль',keys:['moggity','falsity','ghostv','orbity','glitch','fwall','gumity','obesity','freezity','cranberrity','magnetity','busity','chronosity','futurity','fx_liar','fx_phant','fx_loveexe']},
  special:{label:'Особые способности',keys:['demonity','bossity','manip','virusv','pumpkity','vamp','hacketurkity','1x1xty']},
  economy:{label:'Экономика',keys:['cashity']},
  single:{label:'Одиночный урон',keys:['verity','cadentity','batv','monster','vexe','turkeyity','raidverity']}
};
const roleByUnit=new Map(Object.entries(inventoryRoles).flatMap(([key,{keys}])=>keys.map(unit=>[unit,key])));
const rarityOrder=['Common','Rare','Epic','Legendary','Mythic','Secret','Relic','Exclusive','Event','Divine'];
const specialDamage={
  bossity:['Призыв','Зависит от прислужников','Контакт'],
  cashity:['Без атаки','Без атаки','—'],
  pressity:['70 за импульс','35 при каждом попадании пресса','Клетка дороги'],
  demonity:['Доля HP цели','Зависит от здоровья цели',null],
  manip:['Копирует союзника','Зависит от копии',null],
  '1x1xty':[null,'Зависит от фазы','Зависит от фазы']
};

function inventoryRole(key){
  return inventoryRoles[roleByUnit.get(key)||'single'].label;
}

function inventoryStats(key,unit){
  const [attack,dps,range]=specialDamage[key]||[];
  const hasAttack=unit.rate>0&&unit.dmg>0;
  const fusion=FUSM[key];
  return [
    ['Урон',attack??(fusion?'Чередует атаки':renNumber.format(unit.dmg))],
    ['Базовый DPS',dps??(fusion?'Зависит от атаки':hasAttack?renNumber.format(unit.dmg/unit.rate):'—')],
    ['Радиус',range??(fusion?'Зависит от атаки':renNumber.format(unit.rng)+' ед.')],
    ['Установка',renNumber.format(unit.cost)+' 🪙']
  ];
}

function renderInventory(){
  const collection=$('col');
  const search=$('ren-unit-search').value.trim().toLocaleLowerCase('ru');
  const order=$('ren-unit-order').value;
  const onlyOwned=$('ren-unit-owned').value==='collected';
  const entries=Object.entries(TY);
  const items=entries.filter(([key,unit])=>unit.n.toLocaleLowerCase('ru').includes(search)&&(!onlyOwned||M.own[key]));
  const byName=(a,b)=>a[1].n.localeCompare(b[1].n,'ru',{numeric:true});
  items.sort((a,b)=>{
    if(order==='rarity')return rarityOrder.indexOf(RA[b[0]])-rarityOrder.indexOf(RA[a[0]])||byName(a,b);
    if(order==='role')return inventoryRole(a[0]).localeCompare(inventoryRole(b[0]),'ru')||byName(a,b);
    return byName(a,b);
  });
  const owned=entries.filter(([key])=>M.own[key]).length;
  $('ren-inventory-count').textContent=owned+' / '+entries.length+' в коллекции'+(search||onlyOwned?' · '+items.length+' найдено':'');
  collection.innerHTML=items.map(([key,unit])=>{
    const rarity=RA[key]||'';
    const stats=inventoryStats(key,unit).map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('');
    const portraits=pic(key,1,42)+pic(key,2,42)+(key==='1x1xty'?pic(key,3,42):'');
    return '<article data-unit="'+key+'" class="ren-unit" style="--ren-rarity:'+ (RC[rarity]||'#a8a2b9')+'">'+
      '<div class="ren-unit-top"><div class="ren-unit-art">'+portraits.replaceAll('<img ','<img loading="lazy" decoding="async" ')+'</div>'+
      '<span class="ren-unit-owned">'+(M.own[key]?'В коллекции':'Не получен')+'</span></div>'+
      '<h3>'+esc(unit.n)+'</h3><p class="ren-unit-role"><span>'+rarity+(unit.limited?' · Limited':'')+'</span> · '+inventoryRole(key)+'</p>'+
      '<dl>'+stats+'</dl><details><summary>Способности</summary><p>'+esc(unit.d)+'</p></details>'+pkEx(key)+'</article>';
  }).join('')||'<p class="ren-empty">Верити не найдены. Попробуй изменить поиск или фильтр.</p>';
}

$('ren-unit-search').addEventListener('input',renderInventory);
$('ren-unit-order').addEventListener('change',renderInventory);
$('ren-unit-owned').addEventListener('change',renderInventory);

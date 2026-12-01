(() => {
  'use strict';

  const enemies = {
    ice_noise:       {name:'Ледяной Шум', hp:1, v:1, col:'#83c8ed', r:12},
    ice_scout:       {name:'Ледяной разведчик', hp:.58, v:1.55, col:'#b1e6fa', r:10, mark:'scout'},
    ice_digger:      {name:'Шум-исследователь', hp:1.65, v:.81, col:'#68afd5', r:14, mark:'helm'},
    ice_crystal:     {name:'Кристальный Шум', hp:2.05, v:.68, col:'#91a4ee', r:15, mark:'crystal'},
    ice_resin:       {name:'Смолистый Шум', hp:1.2, v:.9, col:'#db9a52', r:13, mark:'resin', haste:.25},
    ice_scientist:   {name:'Ледяной учёный', hp:.68, v:1.05, col:'#f1ba6d', r:12, mark:'scientist', haste:.42},
    ice_amberguard:  {name:'Янтарный сторож', hp:2.25, v:.71, col:'#aa713e', r:15, mark:'helm'},
    ice_fur:         {name:'Шум в шкуре', hp:1.38, v:.88, col:'#bf956c', r:15, mark:'fur', leak:2},
    ice_Club:        {name:'Шум-качок с костью', hp:1.7, v:.81, col:'#b8a0a9', r:15, mark:'club', stun:1.6},
    ice_tusk:        {name:'Бивневый Шум', hp:2.4, v:.66, col:'#9ad2fb', r:17, mark:'mammoth'},
    ice_primal:      {name:'Первобытный Шум', hp:1.13, v:1.1, col:'#a1dda9', r:13, mark:'fur'},
    ice_bones:       {name:'Шум в костях динозавра', hp:1.83, v:.84, col:'#e4cdb0', r:15, mark:'club'},
    ice_raptor:      {name:'Наездник на велоцирапторе', hp:.62, v:1.82, col:'#8ed8ac', r:12, mark:'raptor'},
    ice_brachio:     {name:'Наездник на брахиозавре', hp:2.35, v:.78, col:'#63b2b4', r:16, mark:'brachio'},
    ice_ankylo:      {name:'Наездник на анкилозавре', hp:2.8, v:.65, col:'#a7a5cf', r:16, mark:'ankylo'},
    ice_egg:         {name:'Шум из ледяного яйца', hp:.79, v:1.32, col:'#d1eaf2', r:11, mark:'egg'}
  };

  const zones = [
    {name:'Пещера исследователей',difficulty:'Лёгкая', color:'#a5eac9', floor:['#122f45','#15374d'], road:'#6094ad', roadEdge:'#bdd7d9',
      path:[[-1,2],[4,2],[4,6],[9,6],[9,1],[13,1],[13,7],[16,7]], coins:440,lives:28,hp:.86,count:.82,
      boss:{name:'Ледяной исследователь',type:'ice_researcher',hp:3500,v:21,col:'#62badf',mark:'helm',r:29,detail:'Оберегает разведчиков и на короткое время ускоряет их.'},
      levels:[['По следам разведчика',4,8,2,['ice_noise','ice_scout']],['Поющие кристаллы',5,10,2,['ice_noise','ice_digger','ice_crystal']],['Шлем во льду',6,14,3,['ice_noise','ice_scout','ice_digger','ice_crystal']]]},
    {name:'Смолистое поселение',difficulty:'Средняя', color:'#ffd383', floor:['#30323a','#343946'],road:'#ab7962',roadEdge:'#eab77e',
      path:[[-1,6],[3,6],[3,2],[6,2],[6,7],[10,7],[10,2],[13,2],[13,5],[16,5]],coins:520,lives:25,hp:1.16,count:.95,
      boss:{name:'Смолистый обыватель',type:'ice_resident',hp:4900,v:22,col:'#dfa05e',mark:'resin',r:32,detail:'Заранее помечает двух ближайших Верити и оглушает их на 2,5 с.'},
      levels:[['Янтарная тропа',5,12,3,['ice_noise','ice_resin','ice_scout']],['Лаборатория смолы',6,14,3,['ice_noise','ice_resin','ice_scientist','ice_amberguard']],['Хранитель улиц',7,18,4,['ice_resin','ice_amberguard','ice_scientist','ice_noise']]]},
    {name:'Первобытная местность',difficulty:'Сложная',color:'#f5aa9a',floor:['#263745','#293d4d'],road:'#9a857c',roadEdge:'#d6c3a6',
      path:[[-1,1],[2,1],[2,6],[6,6],[6,3],[10,3],[10,8],[13,8],[13,5],[16,5]],coins:710,lives:22,hp:1.4,count:1.01,stipend:115,
      boss:{name:'Ледяной мамонт',type:'ice_mammoth',hp:6000,v:22,col:'#a4dded',mark:'mammoth',r:35,detail:'Выдыхает мороз на трёх ближайших Верити после белой вспышки.'},
      levels:[['Следы у ледника',6,16,3,['ice_noise','ice_fur','ice_tusk']],['Тропа костей',7,18,4,['ice_fur','ice_Club','ice_tusk','ice_scout']],['Тень мамонта',8,22,4,['ice_tusk','ice_Club','ice_fur','ice_resin']]]},
    {name:'Динозавриная эпоха',difficulty:'Невозможная',color:'#d2b7ff',floor:['#203a43','#263f4c'],road:'#7e8b88',roadEdge:'#c5ddc1',
      path:[[-1,4],[2,4],[2,1],[5,1],[5,7],[8,7],[8,2],[11,2],[11,6],[14,6],[14,4],[16,4]],coins:870,lives:20,hp:1.73,count:1.08,stipend:145,
      boss:{name:'Первобытный тирекс',type:'ice_trex',hp:8750,v:24,col:'#a1c8b7',mark:'trex',r:39,detail:'Рычит и пинает ближайшего живого Шума вперёд по дороге на три клетки.'},
      levels:[['Холодные яйца',6,20,4,['ice_primal','ice_egg','ice_bones']],['Наездники',7,22,4,['ice_primal','ice_raptor','ice_brachio','ice_ankylo']],['Рёв подо льдом',9,28,5,['ice_bones','ice_raptor','ice_brachio','ice_ankylo','ice_egg']]]}
  ];

  window.IceExpeditionEnemies = enemies;
  window.IceExpeditionZones = zones;
  window.IceExpeditionStages = zones.flatMap((zone,index) => zone.levels.map(([name,waves,amber,repeatAmber,enemyIds], level) => ({
    id:`${index + 1}-${level + 1}`, zone:index + 1, level:level + 1,
    name, zoneName:zone.name, difficulty:zone.difficulty, waves, amber, repeatAmber,
    crystal:index === 2 ? 1 : 0, enemyIds, enemies:enemyIds.map(id => enemies[id].name),
    boss:level === 2 ? zone.boss.name : null, bossDetail:level === 2 ? zone.boss.detail : null,
    parameters:zone
  })));
})();

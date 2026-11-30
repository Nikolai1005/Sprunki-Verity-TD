/* The scheduled 3D arena and its story epilogue use the existing TD save. */
(() => {
  'use strict';
  const channel='vault-abuse-v1';
  const windowHours=Object.freeze({
    id:'vault-time-20261128',
    cancelled:true,
    start:Date.parse('2026-11-28T20:00:00+03:00'),
    end:Date.parse('2026-11-28T20:20:00+03:00')
  });
  const stage=$('vault-abuse-stage'), status=$('vault-abuse-status');
  const retry=$('vault-abuse-retry'), fallback=$('vault-abuse-fallback');
  let frame=null, loadTimer=0, dismissed=false;

  function adminWindow(now=Date.now()){
    return !windowHours.cancelled&&now>=windowHours.start&&now<windowHours.end?windowHours:null;
  }

  function hasEnded(now=Date.now()){
    return now>=windowHours.end;
  }

  function checkpoint(){
    return M.past??(M.past={});
  }

  function relevant(state){
    return state?.abuseEvent===windowHours.id;
  }

  function needsStage(){
    return !dismissed&&Boolean(adminWindow())&&M.past?.abuseFinished!==windowHours.id;
  }

  function canFinish(state){
    return !windowHours.cancelled&&relevant(state)&&state.abuseStage==='vault'&&state.vaultRun&&hasEnded();
  }

  function unload(){
    clearTimeout(loadTimer);
    frame?.remove();
    frame=null;
  }

  function updateFallback(){
    fallback.hidden=retry.hidden||!hasEnded();
  }

  function failed(message){
    unload();
    $('vault-abuse-message').textContent=message;
    retry.hidden=false;
    updateFallback();
    status.hidden=false;
    retry.focus({preventScroll:true});
  }

  function loadVault(){
    const run=M.past?.vaultRun;
    if(cur!=='vault-abuse'||!run)return;
    unload();
    $('vault-abuse-message').textContent='Открываем сейф…';
    retry.hidden=fallback.hidden=true;
    status.hidden=false;
    const url=new URL('vault-stage.html',document.baseURI);
    url.searchParams.set('v','21');
    url.searchParams.set('abuse-run',run);
    url.searchParams.set('abuse-end',String(windowHours.end));
    if(!SND||!M.set?.mus||VOL<=0)url.searchParams.set('music','off');
    frame=document.createElement('iframe');
    frame.title='Арена хранилища 3D';
    frame.allow='autoplay';
    frame.src=url.href;
    stage.prepend(frame);
    loadTimer=setTimeout(()=>failed('Арена загружается слишком долго.'),20000);
  }

  function finishRun(){
    const state=M.past;
    if(!canFinish(state))return;
    const inArena=cur==='vault-abuse'&&!dismissed;
    const completed={...state,abuseStage:'white',abuseFinished:windowHours.id};
    const previousUnit=M.own.chronosity;
    if(state.participated&&!previousUnit)M.own.chronosity=1;
    delete completed.vaultRun;
    delete completed.participated;
    M.past=completed;
    if(!save()){
      M.past=state;
      if(previousUnit===undefined)delete M.own.chronosity;
      else M.own.chronosity=previousUnit;
      if(inArena){
        failed('Не удалось сохранить завершение арены. Попробуй ещё раз.');
      }
      return;
    }
    if(!inArena)return;
    if(completed.pending>0)PastMachine.open();
    else PastMachine.fromVault();
  }

  function openScheduled(){
    if(!needsStage())return;
    const state=checkpoint();
    if(!relevant(state)||state.abuseStage!=='vault'||!state.vaultRun){
      state.abuseStage='vault';
      state.abuseEvent=windowHours.id;
      state.participated=false;
      state.vaultRun=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      save();
    }
    scr('vault-abuse');
    loadVault();
  }

  function poll(){
    if(windowHours.cancelled)return;
    if(cur==='vault-abuse'){updateFallback();return}
    const state=M.past;
    if(cur==='menu'&&state?.participated&&canFinish(state))finishRun();
    const note=adminWindow()?'Арена хранилища открыта до 20:20 МСК.':
      Date.now()<windowHours.start?'28 ноября в 20:00 МСК начнётся абьюз «Хранилище времени».':'';
    const banner=$('vault-schedule');
    banner.textContent=note;
    banner.hidden=!note;
    if(cur!=='menu'||document.hidden||!$('modal').classList.contains('hide'))return;
    openScheduled();
  }

  addEventListener('message',event=>{
    const data=event.data;
    if(cur!=='vault-abuse'||!frame||event.source!==frame.contentWindow||event.origin!==location.origin||
      data?.channel!==channel||data.run!==M.past?.vaultRun)return;
    if(data.type==='ready'){
      clearTimeout(loadTimer);
      status.hidden=true;
      frame.focus();
      frame.contentWindow.postMessage({channel,run:data.run,type:'begin'},location.origin);
    }else if(data.type==='participated'){
      if(adminWindow()&&!M.past.participated){M.past.participated=true;save()}
    }else if(data.type==='finished'){
      finishRun();
    }else if(data.type==='unavailable'){
      failed('Не удалось запустить 3D-арену на этом устройстве.');
    }
  });

  const showScreen=scr;
  scr=function(screen){
    if(cur==='vault-abuse'&&screen!=='vault-abuse')unload();
    return showScreen.apply(this,arguments);
  };

  retry.onclick=()=>{if(canFinish(M.past))finishRun();else loadVault()};
  fallback.onclick=finishRun;
  $('vault-abuse-exit').onclick=()=>{
    dismissed=true;menu();scr('menu');
  };
  window.VaultAbuse={adminWindow,needsStage,poll,getFrame:()=>frame};
  if(!windowHours.cancelled){
    setInterval(poll,1000);
    setTimeout(poll,100);
  }
})();

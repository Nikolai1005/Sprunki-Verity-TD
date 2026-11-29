/* Each scheduled Vault run keeps its attendance separate from the story checkpoint. */
(() => {
  'use strict';
  const channel='vault-abuse-v1';
  const previous={id:'vault-time-20261128',end:Date.parse('2026-11-28T20:20:00+03:00')};
  const encore=Object.freeze({id:'vault-time-20261129',start:Date.parse('2026-11-29T20:00:00+03:00'),
    end:Date.parse('2026-11-29T20:20:00+03:00')});
  const stage=$('vault-abuse-stage'), status=$('vault-abuse-status');
  const retry=$('vault-abuse-retry'), fallback=$('vault-abuse-fallback');
  let frame=null, loadTimer=0, dismissed=false, storyOpened=false;

  function adminWindow(now=Date.now()){
    return now>=encore.start&&now<encore.end?encore:null;
  }

  function previousRun(){
    const state=M.past;
    if(state?.abuseEvent===previous.id&&state.abuseStage==='vault'&&state.vaultRun)
      return {run:state.vaultRun,participated:Boolean(state.participated)};
    return null;
  }

  function currentRun(){return M.vaultEncore?.run||null}
  function hasCheckpoint(state){return state?.pending>0||['white','defense','rift'].includes(state?.abuseStage)}
  function needsStage(){
    if(dismissed)return false;
    if(adminWindow()&&!M.vaultEncore?.completed)return true;
    return !storyOpened&&Boolean(hasCheckpoint(M.past)||Date.now()>=encore.end&&M.vaultEncore?.participated||
      Date.now()>=previous.end&&previousRun()?.participated);
  }

  function unload(){
    clearTimeout(loadTimer);
    frame?.remove();
    frame=null;
  }

  function updateFallback(){fallback.hidden=retry.hidden||Date.now()<encore.end||!currentRun()}

  function failed(message){
    unload();
    $('vault-abuse-message').textContent=message;
    retry.hidden=false;
    updateFallback();
    status.hidden=false;
    retry.focus({preventScroll:true});
  }

  function loadVault(){
    const run=currentRun();
    if(cur!=='vault-abuse'||!run)return;
    unload();
    $('vault-abuse-message').textContent='Открываем сейф…';
    retry.hidden=fallback.hidden=true;
    status.hidden=false;
    const url=new URL('vault-stage.html',document.baseURI);
    url.searchParams.set('v','21-encore');
    url.searchParams.set('abuse-run',run);
    url.searchParams.set('abuse-end',String(encore.end));
    if(!SND||!M.set?.mus||VOL<=0)url.searchParams.set('music','off');
    frame=document.createElement('iframe');
    frame.title='Арена хранилища 3D';
    frame.allow='autoplay';
    frame.src=url.href;
    stage.prepend(frame);
    loadTimer=setTimeout(()=>failed('Арена загружается слишком долго.'),20000);
  }

  function resumeStory(){
    const state=M.past;
    storyOpened=true;
    if(state?.pending>0)PastMachine.open();
    else if(['defense','rift'].includes(state?.abuseStage))PastMachine.resumeDefense();
    else if(state?.abuseStage==='white')PastMachine.fromVault();
  }

  function finishRun(repeat){
    const run=repeat?M.vaultEncore:previousRun();
    if(!run?.run||Date.now()<(repeat?encore.end:previous.end))return;
    const oldPast=M.past, oldEncore=M.vaultEncore, oldUnit=M.own.chronosity;
    const prior=previousRun();
    const past={...oldPast};
    const earned=run.participated||prior?.participated;
    if(earned)M.own.chronosity ||= 1;
    if((earned||cur==='vault-abuse')&&!hasCheckpoint(past))past.abuseStage='white';
    if(prior&&(run.participated||prior.participated||!repeat)){
      past.abuseFinished=previous.id;
      delete past.vaultRun;
      delete past.participated;
      if(past.abuseStage==='vault')delete past.abuseStage;
    }
    M.past=past;
    if(repeat)M.vaultEncore={completed:true};
    if(!save()){
      M.past=oldPast;M.vaultEncore=oldEncore;
      if(oldUnit===undefined)delete M.own.chronosity;
      else M.own.chronosity=oldUnit;
      if(cur==='vault-abuse')failed('Не удалось сохранить завершение арены. Попробуй ещё раз.');
      return;
    }
    if(dismissed)return;
    if(hasCheckpoint(past))resumeStory();
    else if(cur==='vault-abuse'){menu();scr('menu')}
  }

  function openScheduled(){
    if(!adminWindow()){
      if(Date.now()>=encore.end&&M.vaultEncore?.participated){finishRun(true);return}
      if(previousRun()?.participated){finishRun(false);return}
      resumeStory();
      return;
    }
    scr('vault-abuse');
    if(!currentRun()){
      const old=M.vaultEncore;
      M.vaultEncore={run:globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),participated:false};
      if(!save()){
        M.vaultEncore=old;
        failed('Не удалось сохранить вход на арену. Попробуй ещё раз.');
        return;
      }
    }
    loadVault();
  }

  function poll(){
    if(cur==='vault-abuse'){updateFallback();return}
    if(dismissed&&M.vaultEncore?.participated&&Date.now()>=encore.end){finishRun(true);return}
    const note=adminWindow()?'Повторный абьюз идёт до 20:20 МСК.':
      Date.now()<encore.start?'29 ноября в 20:00 МСК начнётся повторный абьюз «Хранилище времени».':'';
    const banner=$('vault-schedule');
    banner.textContent=note;
    banner.hidden=!note;
    if(cur==='menu'&&!document.hidden&&$('modal').classList.contains('hide')&&needsStage())openScheduled();
  }

  addEventListener('message',event=>{
    const data=event.data;
    if(cur!=='vault-abuse'||!frame||event.source!==frame.contentWindow||event.origin!==location.origin||
      data?.channel!==channel||data.run!==currentRun())return;
    if(data.type==='ready'){
      clearTimeout(loadTimer);
      status.hidden=true;
      frame.focus();
      frame.contentWindow.postMessage({channel,run:data.run,type:'begin'},location.origin);
    }else if(data.type==='participated'){
      if(adminWindow()&&!M.vaultEncore.participated){
        M.vaultEncore.participated=true;
        save();
      }
    }else if(data.type==='finished'){
      finishRun(true);
    }else if(data.type==='unavailable'){
      failed('Не удалось запустить 3D-арену на этом устройстве.');
    }
  });

  const showScreen=scr;
  scr=function(screen){
    if(cur==='vault-abuse'&&screen!=='vault-abuse')unload();
    return showScreen.apply(this,arguments);
  };

  retry.onclick=()=>{
    if(currentRun()&&Date.now()>=encore.end)finishRun(true);
    else if(adminWindow())openScheduled();
    else {menu();scr('menu')}
  };
  fallback.onclick=()=>finishRun(true);
  $('vault-abuse-exit').onclick=()=>{dismissed=true;menu();scr('menu')};
  window.VaultAbuse={adminWindow,needsStage,poll,getFrame:()=>frame,getRun:currentRun};
  setInterval(poll,1000);
  setTimeout(poll,100);
})();

/* One set of combat controls for a local rehearsal, the host and a visiting guardian. */
(() => {
  'use strict';

  function create({canvas,session,team,onView,onFrame,onResult,onError}) {
    let channel, local, cancelled=false, ended=false, running=false, frameId=0;
    let lastTime, localId, latest, roomState, starting=false, drawing=false;
    const keys = new Set();
    let stickX=0, stickY=0, strike=false, lastInput='', lastSent=0;

    function send(now,force=false) {
      if (!running || ended) return;
      const x=stickX+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
      const y=stickY+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
      const length=Math.max(1,Math.hypot(x,y));
      const input={x:x/length,y:y/length,attack:strike||keys.has('Space')};
      const token=input.x.toFixed(2)+','+input.y.toFixed(2)+','+input.attack;
      if (force || token!==lastInput || now-lastSent>=220) {
        if (local) local.input(localId,input);
        else channel?.input(input);
        lastInput=token; lastSent=now; strike=false;
      }
    }

    function accept(snapshot) {
      latest=snapshot;
      if (!running) {running=true;onView('active');}
      if (snapshot.result) {
        ended=true;
        LanternAssaultBattle.draw(canvas,snapshot,localId);
        onResult(snapshot,localId);
      }
    }

    // Smooth only the displayed positions between network snapshots. Damage
    // and hit warnings always come directly from the latest host update.
    let displayed;
    function positions(state,dt) {
      if (local || !displayed || dt>=.2 || displayed.stage!==state.stage) return state;
      const weight=1-Math.exp(-dt*20);
      function blend(unit,old) {
        if (!old || old.revive || unit.revive || Math.hypot(unit.x-old.x,unit.y-old.y)>100) return unit;
        return {...unit,x:old.x+(unit.x-old.x)*weight,y:old.y+(unit.y-old.y)*weight};
      }
      return {...state,
        players:state.players.map((p,i)=>{
          const old=displayed.players[i];
          if (p.id!==old?.id) return p;
          return {...blend(p,old),team:p.team.map((a,j)=>blend(a,old.team[j]))};
        }),
        enemies:state.enemies.map(e=>blend(e,displayed.enemies.find(old=>old.id===e.id)))};
    }
    function loop(time) {
      if (cancelled || ended) return;
      if (running) {
        send(time);
        if (local) {
          const dt=lastTime===undefined?0:Math.min(.08,(time-lastTime)/1000);
          if (!document.hidden && dt>0) local.step(dt);
          accept(local.snapshot());
        }
        if (!ended && latest && !document.hidden) {
          displayed=positions(latest,(time-lastTime)/1000);
          LanternAssaultBattle.draw(canvas,displayed,localId);
          onFrame(latest,localId);
        }
      }
      lastTime=time;
      if (!cancelled&&!ended) frameId=requestAnimationFrame(loop);
    }
    function animate() {
      if (!drawing) {drawing=true;frameId=requestAnimationFrame(loop);}
    }
    function onlineState(state) {
      if (cancelled || ended) return;
      roomState=state;localId=state.id;
      if ((state.phase==='battle'||state.phase==='ended') && state.snapshot) accept(state.snapshot);
      else if (state.phase==='waiting') onView('waiting',state);
      if (running && !ended) animate();
    }
    function fail(reason) {
      if (cancelled || ended) return;
      ended=true;
      onError(reason instanceof Error ? reason.message : String(reason||'Связь с отрядом потеряна.'));
    }
    function key(event,down) {
      if (!running || ended || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space'].includes(event.code)) return;
      if (event.altKey||event.metaKey||event.ctrlKey||event.target?.matches('input,textarea')) return;
      event.preventDefault();
      if (down) keys.add(event.code); else keys.delete(event.code);
      if (!event.repeat) send(performance.now());
    }
    const keyDown=e=>key(e,true), keyUp=e=>key(e,false);
    function reset() {
      stickX=0;stickY=0;strike=false;keys.clear();send(performance.now(),true);
    }
    window.addEventListener('keydown',keyDown);
    window.addEventListener('keyup',keyUp);
    return {
      async connect(kind,code) {
        try {
          if (kind==='solo') {
            localId='local';
            local=LanternAssaultBattle.create([{id:localId,name:M.fb?.nick||'Хранитель',key:M.fb?.fav||'verity',team}]);
            accept(local.snapshot());animate();return;
          }
          const connected=await LanternAssaultOnline[kind]({session,team,code,onState:onlineState,onEnd:fail});
          if (cancelled || ended) {connected.close();return;}
          channel=connected;localId=connected.id;
          if (!running && roomState) onView('waiting',roomState);
        } catch (error) {fail(error);}
      },
      async start() {
        if (cancelled || ended || starting || !channel?.isHost || roomState?.phase!=='waiting') return;
        starting=true;
        try {await channel.start();} catch (error) {if(!cancelled&&!ended) onView('waiting',roomState,error.message);}
        finally {starting=false;}
      },
      input(x,y){stickX=x;stickY=y;},
      attack(){strike=true;send(performance.now(),true);},
      reset,
      stop() {
        if (cancelled) return;
        reset();cancelled=true;cancelAnimationFrame(frameId);
        window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);
        channel?.close();
      }
    };
  }
  window.LanternAssaultRun=Object.freeze({create});
})();

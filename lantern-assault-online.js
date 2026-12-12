/* The host simulates one battle. Both clients use the game's existing player codes
   and co-op slots: the host publishes sn and the invited player owns j. */
(() => {
  'use strict';

  const mode = 'lantern-assault';
  const stamp = {'.sv':'timestamp'};
  const timeout = 15_000;
  const idle = 3_000;
  const recruits = new Set(['verity','lovity','cruelity','pumpkinity','simonity']);
  const offline = 'Нет связи с отрядом. Попробуй подключиться снова.';
  const closed = 'Комната закрыта. Создайте новый отряд.';
  const occupied = 'В комнате уже есть напарник.';
  const token = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
  const recent = t => Number.isFinite(t) && Math.abs(Date.now()-t) < timeout;
  const validTeam = team => Array.isArray(team) && team.length===2 &&
    team[0]!==team[1] && team.every(key=>recruits.has(key));

  function member(id,name,key,team) {
    if (!validTeam(team)) throw Error('Выбери двух Верити для штурма.');
    const avatar = typeof key==='string' && Object.hasOwn(TY,key) ? key : 'verity';
    return {id,name:String(name||'Хранитель').slice(0,20),key:avatar,team:[...team]};
  }

  function eligible(session) {
    return !session.rehearse && !window.WINTER_PREVIEW && session.state().delivered===3 &&
      ['mission','shop'].includes(session.window().phase);
  }

  function connected(session,id) {
    return ON.uid===id && !ON.ban && !CO.room && !CO.host && eligible(session);
  }

  async function identify(session,team) {
    if (!eligible(session)) throw Error('Для совместного штурма доставь три подарка в эфире.');
    if (!onOk() || !M.fb?.nick || ON.ban) throw Error('Для игры вдвоём подключи онлайн и выбери ник в профиле.');
    if (CO.room || CO.host) throw Error('Сначала выйди из текущего совместного боя.');
    await onAuth();
    if (!ON.uid || !eligible(session)) throw Error(offline);
    return member(ON.uid,M.fb.nick,M.fb.fav,team);
  }

  function packet(node) {
    if (typeof node?.s!=='string') return null;
    try { return JSON.parse(node.s); } catch { return null; }
  }

  async function removeOwned(path,matches) {
    try {
      // Guest departure and host shutdown can race on the room's ETag.
      for (let attempt=0;attempt<3;attempt++) {
        const current=await db(path,{etag:true});
        if (!current.ok || !current.etag || !matches(current.j)) return;
        const result=await db(path,{m:'DELETE',ifMatch:current.etag});
        if (result.st!==412) return;
      }
    } catch { /* The lease also expires if the client loses its connection. */ }
  }

  // Serialise each writer. A delayed request from a previous game must never
  // write through a new room or reclaim the seat after a disconnect.
  function writer(path,owns,initialTag) {
    let tag=initialTag;
    return async value=>{
      if (!tag) {
        const current=await db(path,{etag:true});
        if (!current.ok || !current.etag) throw Error(offline);
        if (!owns(current.j)) return false;
        tag=current.etag;
      }
      const ifMatch=tag;
      tag=null;
      const result=await db(path,{m:'PUT',b:value,etag:true,ifMatch});
      if (result.st===412) return false;
      if (!result.ok) throw Error(offline);
      tag=result.etag;
      return true;
    };
  }

  function poll(fn,interval,onError) {
    let active=false, lastOK=Date.now();
    const timer=setInterval(async ()=>{
      if (Date.now()-lastOK>timeout) {onError(offline);return;}
      if (active) return;
      active=true;
      try {
        if (await fn()) lastOK=Date.now();
      } catch { /* A temporary read failure is retried until the lease expires. */ }
      finally {active=false;}
    },interval);
    return ()=>clearInterval(timer);
  }

  async function host({session,team,onState,onEnd}) {
    const me=await identify(session,team), id=me.id, code=onCode(id);
    const route='rooms/'+id, run=token();
    const previous=await db(route,{etag:true});
    if (!previous.ok || !previous.etag) throw Error(offline);
    if (previous.j && (previous.j.k!==mode || recent(previous.j.sn?.t))) {
      throw Error('У тебя уже есть комната. Закрой её перед созданием новой.');
    }
    await frPing();
    let phase='waiting', members=[me], latest=null, seq=0, engine, stopped=false;
    const state=()=>({id,code,isHost:true,members,phase,snapshot:latest});
    const envelope=()=>({s:JSON.stringify({run,seq:++seq,members,phase,snapshot:latest}),t:stamp});
    const room={k:mode,m:run,n:me.name,c:code,o:true,t:stamp,sn:envelope()};
    const removeRoom=()=>removeOwned(route,node=>node?.k===mode && node.m===run);
    if (!connected(session,id)) throw Error(closed);
    try {
      const create=await db(route,{m:'PUT',ifMatch:previous.etag,b:room});
      if (!create.ok) throw Error(offline);
    } catch {
      void removeRoom();
      throw Error('Не удалось создать комнату. Проверь подключение.');
    }
    const publish=writer(route+'/sn',node=>packet(node)?.run===run);
    let cancelPoll, timer, lastPeer=Date.now(), lastSent=0, lastAction=0, seat;
    let lastStep=performance.now(), paused=false, finishing=false, lastHeartbeat;

    function stop(reason) {
      if (stopped) return;
      stopped=true;
      clearInterval(timer);cancelPoll?.();
      if (!finishing) void removeRoom();
      if (reason) onEnd(reason);
    }
    function peer(value) {
      if (value?.run!==run || !recent(value.t) || !validTeam(value.team) ||
          typeof value.u!=='string' || !value.u || value.u===id || value.u.length>128 ||
          typeof value.client!=='string') return;
      if (engine && value.u!==members[1].id) return;
      return member(value.u,value.n,value.key,value.team);
    }
    function readPeer(value) {
      const guest=peer(value);
      if (!guest) {
        if (engine) {
          paused=true;
          if (Date.now()-lastPeer>=timeout) stop('Напарник вышел из боя. Можно собрать отряд заново.');
        } else if (members.length>1) {
          members=[me];seat=undefined;lastSent=0;
          onState(state());
        }
        return;
      }
      if (seat!==value.client || lastHeartbeat!==value.t) {
        lastPeer=Date.now();
        lastHeartbeat=value.t;
      }
      paused=false;
      if (seat!==value.client) {
        seat=value.client;lastAction=0;lastSent=0;
        if (!engine) {members=[me,guest];onState(state());}
      }
      if (!engine) return;
      const attack=Number.isSafeInteger(value.hit) && value.hit>lastAction;
      if (attack) lastAction=value.hit;
      engine.input(guest.id,{x:value.x,y:value.y,attack});
    }

    // Retain a winning snapshot until the other client has received it. The
    // scene may already have been dismissed locally by the time they see it.
    function deliverFinal() {
      finishing=true;
      const until=Date.now()+timeout;
      const cleanup=setInterval(async ()=>{
        try {
          const slot=await db(route+'/j');
          if ((!slot.ok || slot.j?.run===run) && Date.now()<until) return;
        } catch { if (Date.now()<until) return; }
        clearInterval(cleanup);
        await removeRoom();
      },600);
      onState(state());
      stop();
    }

    async function sync() {
      if (!connected(session,id)) return stop(closed);
      const slot=await db(route+'/j');
      if (stopped || !slot.ok) return false;
      readPeer(slot.j);
      if (stopped) return false;
      if (phase==='waiting' && Date.now()-lastSent<1500) return true;
      const terminal=phase==='ended';
      if (!await publish(envelope())) return stop(closed);
      if (stopped) return false;
      lastSent=Date.now();
      if (terminal) {
        if (!connected(session,id)) return stop(closed);
        deliverFinal();
      }
      return true;
    }
    async function start() {
      if (phase!=='waiting' || stopped || members.length!==2) throw Error('Подожди напарника.');
      const current=await db(route+'/j');
      if (!current.ok || stopped || phase!=='waiting' || !connected(session,id) ||
          !peer(current.j) || current.j.client!==seat) throw Error('Напарник отключился.');
      engine=LanternAssaultBattle.create(members);
      latest=engine.snapshot();phase='battle';lastStep=performance.now();
      onState(state());
    }
    timer=setInterval(()=>{
      if (phase!=='battle' || stopped) return;
      const now=performance.now(), dt=(now-lastStep)/1000;
      lastStep=now;
      if (paused || Date.now()-lastPeer>idle) return;
      engine.step(dt);
      latest=engine.snapshot();
      if (latest.result) phase='ended';
      else onState(state());
    },50);
    cancelPoll=poll(sync,180,stop);
    onState(state());
    return {id,code,isHost:true,start,input:value=>engine?.input(id,value),snapshot:()=>latest,close:()=>stop()};
  }

  async function join({session,team,code,onState,onEnd}) {
    code=String(code||'').trim().toUpperCase().replace(/\s/g,'');
    if (/^[A-Z0-9]{6}$/.test(code)) code='VT-'+code;
    if (!/^VT-[A-Z0-9]{6}$/.test(code)) throw Error('Введи код ведущего в формате VT-XXXXXX.');
    const me=await identify(session,team), id=me.id;
    if (onCode(id)===code) throw Error('Введи код напарника.');
    const found=await db('players',{q:qs('orderBy','c')+'&'+qs('equalTo',code)});
    if (!found.ok) throw Error(offline);
    const candidates=Object.keys(found.j||{}).filter(uid=>onCode(uid)===code);
    if (candidates.length!==1) throw Error('Проверь код ведущего. Отряд не найден.');
    const hostId=candidates[0], route='rooms/'+hostId;
    const slotPath=route+'/j';
    const slot=await db(slotPath,{etag:true});
    if (!slot.ok || !slot.etag) throw Error(offline);
    const room=await db(route), first=packet(room.j?.sn);
    if (!room.ok || room.j?.k!==mode || !room.j.o || !recent(room.j.sn?.t) ||
        !first?.run || room.j.m!==first.run || first.members?.[0]?.id!==hostId || !validTeam(first.members[0].team) ||
        (first.phase!=='waiting' && !(['battle','ended'].includes(first.phase) && first.members[1]?.id===id))) throw Error(closed);
    const run=first.run, client=token();
    const returning=slot.j?.u===id && slot.j.run===run && Date.now()-slot.j.t>idle;
    if (first.phase==='ended' && !returning) throw Error(closed);
    if (slot.j && recent(slot.j.t) && !returning) throw Error(occupied);
    const owned=node=>node?.run===run && node.client===client && node.u===id;
    const send=writer(slotPath,owned,slot.etag);
    const data={u:id,n:me.name,key:me.key,team:me.team,run,client,x:0,y:0,hit:0,t:stamp};
    if (!connected(session,id)) throw Error(closed);
    try {
      if (!await send(data)) throw Error(occupied);
      // Another mode may have opened between looking up the room and
      // claiming its (previously empty) guest slot.
      const check=await db(route+'/sn');
      if (!check.ok || packet(check.j)?.run!==run || !connected(session,id)) throw Error(closed);
    } catch (error) {
      void removeOwned(slotPath,owned);
      throw error;
    }
    let stopped=false, latest=null, cancelPoll, lastSeq=0, lastSend=0, dirty=false;
    function stop(reason) {
      if (stopped) return;
      stopped=true;cancelPoll?.();
      void removeOwned(slotPath,owned);
      if (reason) onEnd(reason);
    }
    function input(value) {
      if (stopped) return;
      if (value.attack) data.hit++;
      if (value.attack || data.x!==value.x || data.y!==value.y) dirty=true;
      data.x=value.x;data.y=value.y;
    }
    function receive(event) {
      if (event?.run!==run || !Number.isSafeInteger(event.seq) || event.members?.[0]?.id!==hostId) return stop(closed);
      if (event.seq<=lastSeq) return;
      lastSeq=event.seq;
      if (event.phase==='waiting') {
        onState({phase:'waiting',members:[event.members[0],me],id,code,isHost:false,snapshot:null});
        return;
      }
      const snap=event.snapshot;
      if (!snap || !Array.isArray(snap.players) || snap.players.length!==2 ||
          event.members[1]?.id!==id || snap.players[0]?.id!==hostId || snap.players[1]?.id!==id ||
          !(event.phase==='battle' && snap.result===null ||
            event.phase==='ended' && ['win','lose'].includes(snap.result))) return stop(closed);
      latest=snap;
      onState({phase:event.phase,members:event.members,id,code,isHost:false,snapshot:latest});
      if (latest.result) stop();
    }
    async function sync() {
      if (!connected(session,id)) return stop(closed);
      const write=dirty || Date.now()-lastSend>1200;
      dirty=false;
      const [read,sent]=await Promise.allSettled([db(route+'/sn'),write?send({...data}):true]);
      if (stopped) return false;
      if (sent.status==='rejected') {dirty=true;return false;}
      if (!sent.value) return stop(closed);
      if (write) lastSend=Date.now();
      if (read.status==='rejected') return false;
      const result=read.value;
      if (!result.ok) return false;
      if (!result.j || !recent(result.j.t)) return stop('Ведущий покинул отряд.');
      const event=packet(result.j);
      if (event?.phase==='ended') {
        const seat=await db(slotPath);
        if (stopped || !seat.ok) return false;
        if (!owned(seat.j) || !connected(session,id)) return stop(closed);
      }
      receive(event);
      return true;
    }
    cancelPoll=poll(sync,165,stop);
    receive(first);
    return {id,code,isHost:false,input,snapshot:()=>latest,close:()=>stop()};
  }

  window.LanternAssaultOnline=Object.freeze({host,join});
})();

(() => {
  'use strict';

  // Transient effects only. A host takes a snapshot about once every 500 ms.
  const lifetime = 750, limit = 24;
  const hosts = new WeakMap(), seen = new WeakMap();
  const peer = battle => battle?.coop?.g || battle?.iceExpedition?.pairId;
  // Paths enter and leave the 640 × 400 playfield just off the board.
  const onBoard = (x,y) => Number.isFinite(x) && Number.isFinite(y) &&
    x >= -40 && x <= 680 && y >= -40 && y <= 440;

  function record(battle, unit, point, phase) {
    const partner = peer(battle);
    if (!partner || battle.guest || battle.over || !unit || !onBoard(point?.[0],point?.[1])) return;
    let state = hosts.get(battle);
    if (!state) {
      state = {partner,joinedAt:battle.coop?.joinedAt,seq:0,latest:new Map()};
      hosts.set(battle,state);
    }
    const {latest} = state;
    if (state.partner !== partner || state.joinedAt !== battle.coop?.joinedAt) {
      latest.clear();
      state.partner = partner;
      state.joinedAt = battle.coop?.joinedAt;
    }
    // Move the latest attack to the end, preserving sequence order for guests.
    latest.delete(unit);
    if (latest.size >= limit) latest.delete(latest.keys().next().value);
    latest.set(unit,{seq:++state.seq,at:performance.now(),cx:unit.cx,cy:unit.cy,
      x:Math.round(point[0]),y:Math.round(point[1]),phase:phase ? 1 : 0});
  }

  function snapshot(battle) {
    const state = hosts.get(battle);
    if (!state?.latest.size) return;
    if (battle.over || battle.guest || state.partner !== peer(battle) ||
        state.joinedAt !== battle.coop?.joinedAt) {
      state.latest.clear();
      return;
    }
    const cutoff = performance.now()-lifetime, rows = [];
    // coSnap packs G.units in this order. Resolve by identity after copied or
    // fused towers have restored their real keys, and skip sold or moved units.
    for (const [unit,event] of state.latest) {
      const index = battle.units.indexOf(unit);
      if (event.at <= cutoff || index < 0 || event.cx !== unit.cx || event.cy !== unit.cy) {
        state.latest.delete(unit);
        continue;
      }
      rows.push([event.seq,index,event.x,event.y,event.phase]);
    }
    return rows.length ? rows : undefined;
  }

  function receive(battle, rows) {
    if (!battle?.guest || battle.over || !Array.isArray(battle.units) ||
        !Array.isArray(rows) || !window.VerityMotion?.emit) return;
    let last = seen.get(battle) || 0;
    for (let i=Math.max(0,rows.length-limit);i<rows.length;i++) {
      const row = rows[i];
      if (!Array.isArray(row) || row.length !== 5) continue;
      const [seq,index,x,y,phase] = row;
      if (!Number.isSafeInteger(seq) || seq <= last || !Number.isInteger(index) ||
          index < 0 || index >= battle.units.length || !onBoard(x,y) || (phase !== 0 && phase !== 1)) continue;
      const unit = battle.units[index];
      if (!unit || !onBoard(unit.x,unit.y)) continue;
      seen.set(battle,last=seq);
      window.VerityMotion.emit(battle,unit,[x,y],phase === 1);
    }
  }

  window.VerityMotionSync = Object.freeze({record,snapshot,receive});
})();

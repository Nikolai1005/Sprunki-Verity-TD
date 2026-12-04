(() => {
  'use strict';

  const units = {
    ...DashLashVerity.units,
    godverity: AngelVerity.definition,
    nerdity: NerdityRemote.definition
  };

  function register() {
    for (const [key, unit] of Object.entries(units)) {
      TY[key] = unit;
      RA[key] = unit.rar;
    }
  }

  function attack(tower, enemy, damage, point, phaseTwo) {
    const handler = tower.k === 'godverity' ? AngelVerity :
      tower.k === 'nerdity' ? NerdityRemote : DashLashVerity;
    return handler.attack(tower, enemy, damage, point, phaseTwo);
  }

  function step(battle, dt) {
    if (!battle || battle.guest || battle.over) return;
    DashLashVerity.step(battle, dt);
    AngelVerity.step(battle, dt);
    NerdityRemote.step(battle, dt);
  }

  window.RegularVerityUnits = {units, register, attack, step};
})();

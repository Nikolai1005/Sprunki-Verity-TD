(() => {
  'use strict';

  let current = null;

  function status(unit) {
    return G.guest ? unit.nerdStatus : NerdityRemote.status(G,unit);
  }

  function refresh(force = false) {
    if (!current) return;
    const {battle, unit, panel, buttons, readout} = current;
    if (battle !== G || !panel.isConnected || G.over || !G.units.includes(unit) ||
        (G.guest ? $('modal').classList.contains('hide') : G.selU !== unit)) {
      panel.remove();
      current = null;
      return;
    }
    const now = performance.now();
    if (!force && now < current.next) return;
    current.next = now + 150;
    const state = status(unit);
    for (const mode of ['laser','portal']) {
      const active = state?.mode === mode;
      buttons[mode].setAttribute('aria-pressed',String(active));
      buttons[mode].classList.toggle('go',active);
      buttons[mode].disabled = !state || active || state.charging;
    }
    const pending = state?.charging;
    buttons.release.hidden = !pending;
    buttons.release.disabled = !pending || state.energy <= 0;
    let message = 'Получаем состояние пульта…';
    if (state) {
      if (pending) {
        message = 'Заряд '+Math.floor(state.energy)+' / '+Math.round(state.cap)+' · залп через '+Math.ceil(state.remaining)+' с';
      } else {
        const ready = state.cooldown > 0 ? 'Портал через '+Math.ceil(state.cooldown)+' с' : 'Портал готов';
        message = (state.mode === 'laser' ? 'Лазер включён' : 'Пульт портала включён')+' · '+ready;
      }
    }
    if (readout.textContent !== message) readout.textContent = message;
  }

  async function send(battle, unit, mode) {
    if (battle !== G || G.over || !G.units.includes(unit) || (G.guest ? !unit.mine : unit.og)) return;
    if (!G.guest) {
      NerdityRemote.command(G,unit,mode);
      refresh(true);
      return;
    }
    if (G.iceExpedition?.guest) {
      IceExpeditionsBattle.sendNerdCommand(unit.cx,unit.cy,mode);
      return;
    }
    try {
      const reply = await db('rooms/'+CO.host+'/a',{m:'POST',b:{
        ty:'nerd', x:unit.cx, y:unit.cy, mode, t:{'.sv':'timestamp'}
      }});
      if (!reply.ok) throw new Error();
    } catch {
      say('Не удалось передать команду Nerdity.');
    }
  }

  function mount(parent, unit) {
    current?.panel.remove();
    const battle = G;
    const panel = document.createElement('section');
    panel.className = 'round-upgrade-panel';
    panel.setAttribute('aria-label','Пульт Nerdity');
    const title = document.createElement('b');
    title.textContent = 'Пульт Nerdity';
    const group = document.createElement('div');
    group.className = 'row';
    const buttons = {};
    for (const [mode,label] of [['laser','Лазер'],['portal','Портал'],['release','Выпустить заряд']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.nerdMode = mode;
      button.onclick = () => send(battle,unit,mode);
      buttons[mode] = button;
      group.append(button);
    }
    const readout = document.createElement('small');
    panel.append(title,group,readout);
    parent.append(panel);
    current = {battle,unit,panel,buttons,readout,next:0};
    refresh(true);
  }

  const originalShow = showU;
  showU = function() {
    originalShow();
    const unit = G?.selU;
    if (unit?.k === 'nerdity' && !G.guest && !unit.og && !G.over) mount($('ust'),unit);
  };

  // The host and the two guest transports use different tower selection panels.
  cv.addEventListener('click', event => {
    if (!G?.guest || G.over || $('modal').classList.contains('hide')) return;
    const [cx,cy] = cell(cvPos(event));
    const unit = G.units.find(item => item.k === 'nerdity' && item.mine && item.cx === cx && item.cy === cy);
    if (!unit) return;
    $('mt').textContent = 'Nerdity · уровень '+(unit.upgradeLevel || 1)+'/3';
    mount($('mc'),unit);
  });

  const previousHud = hud;
  hud = function() {
    previousHud();
    if (current) refresh();
  };
})();

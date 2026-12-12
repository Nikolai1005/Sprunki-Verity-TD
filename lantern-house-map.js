(() => {
  'use strict';

  function clear(stage) {
    stage.querySelector('.ln-house-sites')?.remove();
  }

  function mount(stage, names, state) {
    clear(stage);
    const layer = document.createElement('div');
    layer.className = 'ln-house-sites';
    layer.setAttribute('role','group');
    layer.setAttribute('aria-label','Дома на маршруте саней');
    window.LanternArt.houseSites.forEach(({x,y}, index) => {
      const current = index === state.delivered;
      const done = index < state.delivered;
      const title = names[index];
      const hint = done ? 'Подарок доставлен' : !current ? 'Дальше по маршруту' :
        state.cleared > index ? 'Положить подарок' : 'Выбрать отряд';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ln-house-site';
      button.dataset.lantern = 'house-' + index;
      button.dataset.state = done ? 'done' : current ? 'current' : 'locked';
      button.disabled = !current;
      button.setAttribute('aria-label',title + '. ' + hint);
      button.title = title + ' · ' + hint;
      button.style.left = (x / 900 * 100) + '%';
      button.style.top = (y / 440 * 100) + '%';
      const caption = document.createElement('span');
      caption.textContent = (done ? '✓ ' : (index+1) + ' · ') + title;
      button.append(caption);
      layer.append(button);
    });
    stage.prepend(layer);
  }

  window.LanternHouseMap = Object.freeze({mount,clear});
})();

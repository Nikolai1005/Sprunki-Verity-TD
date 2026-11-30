const renderCollection = (() => {
  const list = $('col');
  const views = $('collection-view');
  const search = $('collection-search');
  const rarity = $('collection-rarity');
  const sort = $('collection-sort');
  const detail = $('collection-detail');
  const rarities = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Secret', 'Relic', 'Exclusive', 'Event', 'Divine'];
  const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
  const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
  let view = 'owned';

  const phasesFor = key => key === '1x1xty' ? [1, 2, 3] : [1, 2];

  function render() {
    const entries = Object.entries(TY);
    if (rarity.options.length === 1) {
      const available = new Set(entries.map(([key]) => RA[key]).filter(Boolean));
      for (const name of new Set([...rarities, ...available])) {
        if (available.has(name)) rarity.add(new Option(name, name));
      }
    }
    const owned = entries.filter(([key]) => M.own[key]).length;
    const query = search.value.trim().toLocaleLowerCase('ru');
    const filtered = entries.filter(([key, unit]) =>
      (view === 'all' || M.own[key]) &&
      (!rarity.value || RA[key] === rarity.value) && unit.n.toLocaleLowerCase('ru').includes(query)
    );
    filtered.sort(([keyA, a], [keyB, b]) => {
      if (sort.value === 'rarity') {
        const difference = rarities.indexOf(RA[keyB]) - rarities.indexOf(RA[keyA]);
        if (difference) return difference;
      }
      return collator.compare(a.n, b.n);
    });
    $('collection-total').textContent = 'Собрано ' + owned + ' из ' + entries.length;
    $('collection-status').textContent = filtered.length ? (query || rarity.value ? 'Найдено: ' + filtered.length : '') :
      (view === 'owned' && !query && !rarity.value ? 'Здесь появятся твои Верити.' : 'Верити не найдены. Измени поиск или фильтр.');
    list.innerHTML = filtered.map(([key, unit]) => {
      const isOwned = Boolean(M.own[key]);
      const portraits = phasesFor(key).map(phase => '<span title="Фаза ' + phase + '">' +
        pic(key, phase, 34).replace('<img ', '<img loading="lazy" decoding="async" ') + '</span>').join('');
      return '<button type="button" class="collection-card' + (isOwned ? '' : ' outside-collection') +
        '" data-unit="' + key + '" style="--unit-color:' + (RC[RA[key]] || '#e1d4ec') + '">' +
        '<span class="collection-card-phases" aria-hidden="true">' + portraits + '</span>' +
        '<strong>' + esc(unit.n) + '</strong><span class="collection-rarity">' + esc(RA[key] || '') +
        (unit.limited ? ' · Limited' : '') + '</span>' + (isOwned ? '' : '<span class="collection-locked">Не получен</span>') + '</button>';
    }).join('');
  }

  function openUnit(key) {
    const unit = TY[key];
    const hasAttack = unit.dmg > 0 && unit.rate > 0;
    const variableAttack = Boolean(FUSM[key]) || key === '1x1xty' || key === 'manip';
    const damage = key === 'demonity' ? 'Часть HP цели' : variableAttack ? 'Зависит от атаки' :
      hasAttack ? number.format(unit.dmg) : '—';
    const range = key === 'pressity' ? 'На дороге' : variableAttack ? 'Зависит от атаки' :
      unit.rng > 0 ? number.format(unit.rng / C) + ' кл.' : '—';
    const rows = [
      ['Установка', number.format(unit.cost) + ' 🪙'],
      ['Базовый урон', damage],
      ['Радиус', range],
      ['Интервал атаки', hasAttack && !variableAttack ? number.format(unit.rate) + ' с' : '—']
    ];
    $('collection-unit-title').textContent = unit.n;
    detail.style.setProperty('--unit-color', RC[RA[key]] || '#e1d4ec');
    $('collection-unit-info').innerHTML = '<p><span class="collection-rarity">' + esc(RA[key] || '') +
      (unit.limited ? ' · Limited' : '') + '</span> · ' + (M.own[key] ? 'В коллекции' : 'Не получен') + '</p>' +
      '<div class="collection-portraits">' + phasesFor(key).map(phase => '<figure>' + pic(key, phase, 62) +
        '<figcaption>Фаза ' + phase + '</figcaption></figure>').join('') + '</div>' +
      '<dl class="collection-stats">' + rows.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value +
        '</dd></div>').join('') + '</dl><p class="collection-ability">' + esc(unit.d) + '</p>' + pkEx(key);
    detail.showModal();
  }

  views.addEventListener('click', event => {
    const button = event.target.closest('[data-view]');
    if (!button || button.dataset.view === view) return;
    view = button.dataset.view;
    for (const item of views.querySelectorAll('[data-view]')) {
      item.setAttribute('aria-pressed', String(item === button));
    }
    render();
  });
  search.addEventListener('input', render);
  rarity.addEventListener('change', render);
  sort.addEventListener('change', render);
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-unit]');
    if (button) openUnit(button.dataset.unit);
  });
  detail.addEventListener('click', event => {
    if (!event.target.closest('[data-pk]')) return;
    detail.close();
    pkOffer();
  });
  return render;
})();

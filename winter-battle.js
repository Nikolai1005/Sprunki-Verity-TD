(() => {
  'use strict';
  const rewardNote = $('winter-match-reward');
  const resultPanel = $('end');
  const campaign = mode => Object.hasOwn(ROUND_WAVES, mode);
  const originalStart = startNow;
  const originalEnd = endGame;

  startNow = function (mode) {
    const eventMap = WinterUI.selectedBattleMap(mode);
    if (eventMap) MAPNEXT = eventMap;
    const result = originalStart.apply(this, arguments);
    delete resultPanel.dataset.expedition;
    rewardNote.hidden = true;
    rewardNote.textContent = '';
    if (campaign(mode)) {
      G.winterRound = {
        id: crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
        mode,
        map: G.map || 'meadow',
        chapter: WinterProgress.chapter()
      };
    }
    return result;
  };

  endGame = function (outcome) {
    // Check before invoking map, difficulty and achievement reward handlers.
    if (!G || G.over) return;
    const match = G;
    const result = originalEnd.apply(this, arguments);
    if (outcome !== 2 || !match?.winterRound || match.tester || match.adminTest || match.guest ||
        match.wave !== ROUND_WAVES[match.key]) return result;
    if (match.winterRound.chapter === 'winter' && window.IceExpeditionUI) return result;

    WinterProgress.recordVictory(match.winterRound).then(reward => {
      if (G !== match || cur !== 'game' || !reward?.message) return;
      rewardNote.hidden = false;
      if (reward.ok && match.winterRound.chapter === 'winter') {
        rewardNote.textContent = WinterUI.expeditionVictory(match.winterRound, reward.award);
        resultPanel.dataset.expedition = '';
      } else rewardNote.textContent = reward.message;
    }).catch(() => {
      if (G !== match || cur !== 'game') return;
      rewardNote.hidden = false;
      rewardNote.textContent = 'Сезонная награда не сохранилась.';
    });
    return result;
  };

  document.addEventListener('DOMContentLoaded', () => WinterUI.mount(), {once:true});
})();

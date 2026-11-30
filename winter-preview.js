(() => {
  'use strict';
  const requested = (new URLSearchParams(location.search).get('profile') || '').toLowerCase();
  const profile = /^[a-z0-9_-]{1,24}$/.test(requested) ? requested : 'pilot';
  window.WINTER_PREVIEW = true;
  window.WINTER_PREVIEW_PROFILE = profile;
  window.winterPreviewKey = key => 'svtd-winter-test-v1:' + profile + ':' + key;
})();

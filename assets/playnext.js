// The TV home screen's Play Next row: on the iPlayer home page, hand the current profile's
// Continue watching list to Auntie (PlayNext.java), which keeps the row in step with it.
// Signed out, or a profile with nothing to continue, empties the row.
(function () {
  if (window.__auntiePlayNext || !window.AuntiePlayNext) { return; }
  if (location.pathname.replace(/\/$/, '') !== '/iplayer') { return; }
  window.__auntiePlayNext = true;

  var IMAGE_SIZE = '832x468';

  function text(value) { return value && typeof value === 'object' ? (value['default'] || '') : (value || ''); }

  /** "1h 30m", "59 mins", "45 secs" as milliseconds; 0 if unreadable. */
  function durationMs(label) {
    var ms = 0, m, units = { h: 3600000, m: 60000, s: 1000 };
    var pattern = /(\d+)\s*(h|m|s)/gi;
    while ((m = pattern.exec(label || ''))) { ms += parseInt(m[1], 10) * units[m[2].toLowerCase()]; }
    return ms;
  }

  function episodeLink(id) {
    var a = document.querySelector('a[href^="/iplayer/episode/' + id + '"]');
    return 'https://www.bbc.co.uk' + (a ? a.getAttribute('href').split(/[?#]/)[0] : '/iplayer/episode/' + id);
  }

  /** One card: started episodes carry how far in you are; "next" episodes haven't been started. */
  function card(entity) {
    var episode = entity.episode || {}, watching = entity.watching || {};
    if (!episode.id || episode.live) { return null; }
    var image = (episode.image && (episode.image['default'] || episode.image.promotional)) || '';
    var item = {
      url: episodeLink(episode.id),
      title: text(episode.title),
      subtitle: text(episode.subtitle),
      description: (episode.synopsis && episode.synopsis.small) || '',
      image: image.replace('{recipe}', IMAGE_SIZE),
      next: watching.status !== 'current'
    };
    if (!item.next && watching.remaining > 0 && watching.progress > 0 && watching.progress < 100) {
      var total = watching.remaining * 1000 / (1 - watching.progress / 100);
      item.durationMs = Math.round(total);
      item.positionMs = Math.round(total - watching.remaining * 1000);
    } else if (!item.next) {
      item.durationMs = durationMs(episode.versions && episode.versions[0] && episode.versions[0].duration &&
        episode.versions[0].duration.text);
      item.positionMs = 0;
    }
    return item;
  }

  function send() {
    var state = window.__IPLAYER_REDUX_STATE__;
    if (!state || !state.identity) { return; }
    var watching = state.identity.signedIn && (state.bundles || []).filter(function (b) { return b.id === 'watching'; })[0];
    var cards = ((watching && watching.entities) || []).map(card).filter(Boolean);
    try { AuntiePlayNext.update(JSON.stringify(cards)); } catch (e) { /* Auntie too old to have the row */ }
  }

  if (document.readyState === 'complete') { send(); } else { window.addEventListener('load', send); }
})();

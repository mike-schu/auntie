// Auntie's own header: Home, Channels, Categories, TV Guide, Watchlist, Search and the current BBC profile.
// Channel and category lists come from iPlayer's own (hidden) menu, so they stay current.
(function () {
  if (window.__auntieHeader) { return; }
  window.__auntieHeader = true;

  var FALLBACK_CHANNELS = [
    ['BBC One', '/iplayer/live/bbcone'], ['BBC Two', '/iplayer/live/bbctwo'], ['BBC Three', '/iplayer/live/bbcthree'],
    ['BBC Four', '/iplayer/live/bbcfour'], ['CBBC', '/iplayer/live/cbbc'], ['CBeebies', '/iplayer/live/cbeebies'],
    ['BBC News', '/iplayer/live/bbcnews'], ['BBC Parliament', '/iplayer/live/bbcparliament']
  ];

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text) { node.textContent = text; }
    return node;
  }

  function siteLinks(pattern) {
    var seen = {}, out = [];
    Array.prototype.forEach.call(document.querySelectorAll('nav.navigation a[href], #tviplayer a[href]'), function (a) {
      var href = a.getAttribute('href'), label = a.textContent.trim();
      if (!pattern.test(href) || !label || seen[href]) { return; }
      seen[href] = true;
      out.push([label, href]);
    });
    return out;
  }

  // ---- Users are the BBC account's own profiles: the account holder plus any child profiles. ----

  var PROFILES_URL = 'https://session.bbc.co.uk/session/profiles';
  var CACHE_KEY = 'auntie-bbc-profiles';

  /** [{id, name, child, current}] from the last answer the BBC gave, or [] before the first. */
  function profiles() {
    try { return JSON.parse(sessionStorage.getItem(CACHE_KEY)) || []; } catch (e) { return []; }
  }

  function refreshProfiles(done) {
    fetch(PROFILES_URL, { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (data) {
      var active = data.activeProfileId || 'admin';
      var admin = data.profileAdmin || {};
      var list = [{ id: 'admin', name: admin.displayName || admin.username || 'Account holder', child: false }]
        .concat((data.profiles || []).map(function (p) { return { id: p.id, name: p.displayName || p.username || 'Child', child: true }; }));
      list.forEach(function (p) { p.current = p.id === active; });
      var changed = JSON.stringify(list) !== JSON.stringify(profiles());
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(list));
      if (done) { done(changed); }
    }).catch(function () { if (done) { done(false); } });
  }

  /** Switch profile the way the BBC's own switcher does: through BBC sign-in with the profile's id. */
  function switchProfile(profile) {
    sessionStorage.removeItem(CACHE_KEY);
    var landing = 'https://www.bbc.co.uk/iplayer';   // for a child profile the BBC shows its kids' home here
    location.href = 'https://session.bbc.co.uk/session?userOrigin=iplayer&switchTld=1' +
      '&ptrt=' + encodeURIComponent(landing) + '&profileId=' + encodeURIComponent(profile.id);
  }

  // ---- "Who's watching?": a full-screen profile picker shown when Auntie starts. ----

  function showWhosWatching() {
    if (document.getElementById('auntie-who') || !document.body) { return; }
    var overlay = el('div', { id: 'auntie-who', role: 'dialog', 'aria-label': "Who's watching?" });
    overlay.appendChild(el('h1', {}, "Who's watching?"));
    var row = el('div', { 'class': 'auntie-who-row' });
    overlay.appendChild(row);
    document.body.appendChild(overlay);
    document.documentElement.classList.add('auntie-who-open');
    fillWhosWatching();
  }

  function fillWhosWatching() {
    var overlay = document.getElementById('auntie-who');
    if (!overlay) { return; }
    var row = overlay.querySelector('.auntie-who-row');
    var list = profiles();
    row.innerHTML = '';
    if (!list.length) { row.appendChild(el('p', { 'class': 'auntie-who-loading' }, 'Loading profiles…')); return; }
    var current = null;
    list.forEach(function (p) {
      var b = el('button', { type: 'button', 'class': 'auntie-who-person' + (p.child ? ' auntie-who-child' : '') });
      b.appendChild(el('span', { 'class': 'auntie-who-avatar' }, p.name.charAt(0).toUpperCase()));
      b.appendChild(el('span', { 'class': 'auntie-who-name' }, p.name));
      b.appendChild(el('span', { 'class': 'auntie-who-kind' }, p.child ? 'Child profile' : 'Account holder'));
      b.addEventListener('click', function () { if (p.current) { closeWhosWatching(); } else { switchProfile(p); } });
      row.appendChild(b);
      if (p.current) { current = b; }
    });
    (current || row.firstChild).focus({ preventScroll: true });
  }

  function closeWhosWatching() {
    var overlay = document.getElementById('auntie-who');
    if (!overlay) { return false; }
    overlay.remove();
    document.documentElement.classList.remove('auntie-who-open');
    if (window.auntieFocusStart) { window.auntieFocusStart(); }
    return true;
  }
  window.auntieWhosWatching = showWhosWatching;

  function closePanels() {
    if (closeWhosWatching()) { return true; }
    var open = document.querySelector('#auntie-header .auntie-panel.auntie-open');
    if (!open) { return false; }
    open.classList.remove('auntie-open');
    var owner = document.querySelector('#auntie-header [data-panel="' + open.id + '"]');
    if (owner) { owner.focus({ preventScroll: true }); }
    return true;
  }
  window.auntieClosePanels = closePanels;

  function togglePanel(button) {
    var panel = document.getElementById(button.getAttribute('data-panel'));
    var wasOpen = panel.classList.contains('auntie-open');
    closePanels();
    if (wasOpen) { return; }
    fillPanel(panel);
    panel.classList.add('auntie-open');
    var first = panel.querySelector('a, button');
    if (first) { first.focus({ preventScroll: true }); }
  }

  function fillPanel(panel) {
    panel.innerHTML = '';
    var items;
    if (panel.id === 'auntie-channels') {
      items = siteLinks(/\/iplayer\/live\//);
      if (items.length < 3) { items = FALLBACK_CHANNELS; }
    } else if (panel.id === 'auntie-categories') {
      items = siteLinks(/\/iplayer\/categories\//);
    } else {
      profiles().forEach(function (p) {
        var b = el('button', { type: 'button', 'class': 'auntie-user' + (p.current ? ' auntie-current' : '') });
        b.appendChild(el('span', { 'class': 'auntie-avatar' }, p.name.charAt(0).toUpperCase()));
        b.appendChild(el('span', {}, p.name + (p.current ? '  ✓' : '')));
        b.addEventListener('click', function () { if (!p.current) { switchProfile(p); } else { closePanels(); } });
        panel.appendChild(b);
      });
      if (!panel.firstChild) { panel.appendChild(el('span', { 'class': 'auntie-small' }, 'Loading profiles…')); }
      return;
    }
    items.forEach(function (item) { panel.appendChild(el('a', { href: item[1] }, item[0])); });
  }

  function currentUser() {
    return profiles().filter(function (p) { return p.current; })[0] || null;
  }

  function build() {
    if (document.getElementById('auntie-header') || !document.body) { return; }
    var host = document.getElementById('orb-modules') || document.body;
    var me = currentUser();
    var header = el('nav', { id: 'auntie-header', 'aria-label': 'Auntie' });
    var bar = el('div', { 'class': 'auntie-bar' });
    bar.appendChild(el('span', { 'class': 'auntie-logo' }, 'Auntie'));

    var links = me && me.child
      ? [['Home', '/iplayer'], ['CBBC live', '/iplayer/live/cbbc'], ['CBeebies live', '/iplayer/live/cbeebies']]
      : [['Home', '/iplayer'], ['Channels', null, 'auntie-channels'], ['Categories', null, 'auntie-categories'],
        ['TV Guide', '/iplayer/guide'], ['Watchlist', '/iplayer/watchlist'], ['Search', '/iplayer/search']]
        .concat(window.AuntieVoice ? [['🎤 Voice', null, null, function () { AuntieVoice.start(); }]] : []);
    links.forEach(function (l) {
      var node;
      if (l[1]) {
        node = el('a', { href: l[1], 'class': 'auntie-tab' }, l[0]);
        if (location.pathname === l[1] || (l[1] !== '/iplayer' && location.pathname.indexOf(l[1]) === 0)) { node.classList.add('auntie-here'); }
      } else if (l[3]) {
        node = el('button', { type: 'button', 'class': 'auntie-tab' }, l[0]);
        node.addEventListener('click', l[3]);
      } else {
        node = el('button', { type: 'button', 'class': 'auntie-tab', 'data-panel': l[2] }, l[0] + ' ▾');
        node.addEventListener('click', function () { togglePanel(node); });
      }
      bar.appendChild(node);
    });

    var user = el('button', { type: 'button', 'class': 'auntie-tab auntie-user-button', 'data-panel': 'auntie-users' });
    user.appendChild(el('span', { 'class': 'auntie-avatar' }, me ? me.name.charAt(0).toUpperCase() : '?'));
    user.appendChild(el('span', {}, (me ? me.name : 'Users') + ' ▾'));
    user.addEventListener('click', function () { togglePanel(user); });
    bar.appendChild(user);

    header.appendChild(bar);
    ['auntie-channels', 'auntie-categories', 'auntie-users'].forEach(function (id) {
      header.appendChild(el('div', { id: id, 'class': 'auntie-panel' }));
    });
    host.insertBefore(header, host.firstChild);
  }

  // Newer BBC pages (#root) use generated class names, so find their top bars by content:
  // the block around the "TV Guide" link (BBC bar plus iPlayer menu).
  function hideNewLayoutBars() {
    var root = document.getElementById('root');
    if (!root || root.querySelector('[data-auntie-hidden]')) { return; }
    var guide = Array.prototype.find.call(root.querySelectorAll('a'), function (a) {
      return /^TV Guide$/i.test(a.textContent.trim());
    });
    if (!guide) { return; }
    // Climb to the largest block that is still only bars: no page title, headings or programme tiles.
    var best = null;
    for (var node = guide; node && node !== root; node = node.parentElement) {
      if (node.querySelector('h1, h2, [class*="Promo"]') || node.getBoundingClientRect().height > 300) { break; }
      best = node;
    }
    if (best) { best.setAttribute('data-auntie-hidden', ''); }
  }

  build();
  hideNewLayoutBars();
  if (location.hash === '#auntie-who') {   // Auntie has just started: ask who's watching
    history.replaceState(null, '', location.pathname + location.search);
    showWhosWatching();
  }
  refreshProfiles(function (changed) {
    if (document.getElementById('auntie-who')) {
      if (profiles().length) { fillWhosWatching(); } else { closeWhosWatching(); }   // signed out: nothing to pick
    }
    if (!changed) { return; }
    var stale = document.getElementById('auntie-header');
    if (stale && !stale.contains(document.activeElement)) { stale.remove(); build(); }
    else if (stale) { var label = stale.querySelector('.auntie-user-button span:last-child'), me = currentUser(); if (label && me) { label.textContent = me.name + ' ▾'; } }
  });
  var lastPath = location.pathname;
  new MutationObserver(function () {
    if (location.pathname !== lastPath) {   // in-page navigation: re-check the kids guard and home row
      lastPath = location.pathname;
      var header = document.getElementById('auntie-header');
      if (header) { header.remove(); }
    }
    if (!document.getElementById('auntie-header')) { build(); }
    hideNewLayoutBars();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();

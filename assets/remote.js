// Remote-control navigation: arrow keys move focus to the nearest item in that direction,
// OK activates it, and the media keys control the playing video.
(function () {
  if (window.__auntieRemote) { return; }
  window.__auntieRemote = true;

  var SELECTOR = 'a[href], button, [role="button"], [role="tab"], [role="link"], [tabindex]:not([tabindex="-1"]), input, select, textarea, summary';

  function visible(el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) { return false; }
    var s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' && !el.disabled;
  }

  // Carousel arrow buttons are skipped: the D-pad slides the rows itself.
  var SKIP = '.arrows__chevron, [aria-label^="Scroll carousel"], [class*="ArrowButton"], .banner__dismiss, [data-auntie-hidden] *';

  function candidates() {
    var openPanel = document.getElementById('auntie-who') ||
      document.querySelector('#auntie-header .auntie-panel.auntie-open');
    var scope = openPanel || document;
    return Array.prototype.filter.call(scope.querySelectorAll(SELECTOR), function (el) {
      return !el.matches(SKIP) && !el.closest('[inert]') && !/^view all$/i.test(el.textContent.trim()) && visible(el);
    });
  }

  // Tiles grow into a large preview card when hovered or focused; turn that behaviour off.
  function stopTileExpansion() {
    Array.prototype.forEach.call(document.querySelectorAll('.content-item-root--has-hover-state'), function (tile) {
      tile.classList.remove('content-item-root--has-hover-state');
    });
  }
  // The BBC cookie banner: answer it with "Reject additional cookies" (strictly necessary cookies only),
  // the same as pressing that button. The BBC remembers the answer, so it doesn't come back.
  function answerCookieBanner() {
    var reject = document.getElementById('bbccookies-reject-button');
    if (reject && reject.getClientRects().length > 0) { reject.click(); }
  }

  stopTileExpansion();
  answerCookieBanner();
  [300, 1000, 2000, 3500, 5000].forEach(function (ms) { setTimeout(focusOnArrival, ms); });
  var expansionTimer = null;
  new MutationObserver(function () {
    if (expansionTimer) { return; }
    expansionTimer = setTimeout(function () {
      expansionTimer = null;
      answerCookieBanner();
      stopTileExpansion();
      focusOnArrival();
    }, 200);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---- Where focus starts when a page opens ----
  //  * coming Back to a page: the tile you left it from (remembered per page for this session);
  //  * the iPlayer home page: the first programme in Continue watching;
  //  * a programme page: Play, so OK plays it straight away.
  // The BBC page (and its player) can take focus a moment later, so keep trying for a few seconds,
  // and stop as soon as the viewer presses anything.

  var arrivedAt = { path: null, time: 0 }, lastKeyAt = 0;
  document.addEventListener('keydown', function () { lastKeyAt = Date.now(); }, true);

  var cameBack = (function () {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    return !!nav && nav.type === 'back_forward';
  })();
  window.addEventListener('pageshow', function (e) { if (e.persisted) { cameBack = true; arrivedAt.path = null; focusOnArrival(); } });

  function pageKey() { return 'auntie-focus:' + location.pathname + location.search; }

  // Remember the focused link (or banner-strip tile) when leaving a page, so Back can return to it.
  function stripLabel(entity) {
    return (entity.getAttribute('aria-label') || entity.textContent).replace(/^\s*You are on item \d+ of \d+\s*/i, '').trim();
  }

  window.addEventListener('pagehide', function () {
    var active = document.activeElement;
    var saved = null;
    if (active && active.matches && active.matches('.content-rotator__entity')) {
      saved = { strip: stripLabel(active), y: window.scrollY };
    } else {
      var a = active && active.closest && active.closest('a[href]');
      if (!a || a.closest('#auntie-header')) { return; }
      saved = { href: a.getAttribute('href'), y: window.scrollY };
    }
    try { sessionStorage.setItem(pageKey(), JSON.stringify(saved)); } catch (e) { /* full */ }
  });

  function usable(el) { return el && el.getClientRects().length > 0 && !el.closest('#auntie-header'); }

  /** Focus an item that may sit off-screen in a carousel row: make it usable, slide the row to it. */
  function focusAnywhere(el) {
    var item = el.closest('li'), track = item && item.parentElement;
    if (item) {
      item.removeAttribute('inert');
      Array.prototype.forEach.call(item.querySelectorAll('[inert]'), function (n) { n.removeAttribute('inert'); });
    }
    focus(el);
    if (track && track.matches(TRACK)) { slideRow(track, item); }
  }

  function rememberedItem() {
    var saved;
    try { saved = JSON.parse(sessionStorage.getItem(pageKey())); } catch (e) { saved = null; }
    if (!saved) { return null; }
    if (saved.strip) {
      return Array.prototype.find.call(document.querySelectorAll('.content-rotator__entity'), function (entity) {
        return stripLabel(entity) === saved.strip && usable(entity);
      }) || null;
    }
    var matches = Array.prototype.filter.call(document.querySelectorAll('a[href]'), function (a) {
      return a.getAttribute('href') === saved.href && usable(a);
    });
    return matches[0] || null;
  }

  function continueWatchingItem() {
    var heading = Array.prototype.find.call(document.querySelectorAll('h2, h3'), function (h) {
      return /^continue watching/i.test(h.textContent.trim());
    });
    if (!heading) { return null; }
    for (var box = heading.parentElement; box && box !== document.body; box = box.parentElement) {
      var first = Array.prototype.find.call(box.querySelectorAll('a[href*="/iplayer/episode"]'), usable);
      if (first) { return first; }
    }
    return null;
  }

  function playButton() {
    return Array.prototype.find.call(document.querySelectorAll('.play-cta__inner, a[href], button'), function (el) {
      var words = (el.getAttribute('aria-label') || el.textContent || '').trim();
      return usable(el) && !el.inert &&
        (el.classList.contains('play-cta__inner') || /^(play\b|start watching|resume|continue watching|watch now)/i.test(words));
    });
  }

  /** Start the page's focus again from scratch (used after the "Who's watching?" picker closes). */
  window.auntieFocusStart = function () {
    arrivedAt = { path: location.pathname + location.search, time: Date.now() + 1 };
    focusOnArrival();
    [500, 1500].forEach(function (ms) { setTimeout(focusOnArrival, ms); });
  };

  function focusOnArrival() {
    if (arrivedAt.path !== location.pathname + location.search) {
      arrivedAt = { path: location.pathname + location.search, time: Date.now() };
    }
    if (Date.now() - arrivedAt.time > 6000 || lastKeyAt > arrivedAt.time || watching() ||
        document.getElementById('auntie-who')) { return; }
    var active = document.activeElement;
    var idle = !active || active === document.body || active.closest('#auntie-header') ||
      /^SMP-/.test(active.tagName) || active.closest('[id^="bbcMediaPlayer"]');
    if (!idle) { return; }
    var target = null;
    if (cameBack) { target = rememberedItem(); }
    if (!target && /^\/iplayer\/?$/.test(location.pathname) && !cameBack) { target = continueWatchingItem(); }
    if (!target && /^\/iplayer\/(episode|episodes)\//.test(location.pathname)) { target = playButton(); }
    if (target && target !== active) { focusAnywhere(target); }
  }

  // ---- Focus ring: a pink frame that follows whatever has focus. It floats above the page, so rows
  // that clip their contents can't hide it, and it glides from item to item. ----

  var ring = null, ringUntil = 0, ringFrame = 0;

  function ensureRing() {
    if (ring && ring.isConnected) { return ring; }
    ring = document.createElement('div');
    ring.id = 'auntie-focus-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483645;' +
      'box-sizing:border-box;border:4px solid #ff4c98;border-radius:10px;opacity:0;' +
      'box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 22px 2px rgba(255,76,152,.65);' +
      'transition:left .15s ease-out,top .15s ease-out,width .15s ease-out,height .15s ease-out,opacity .15s;';
    (document.body || document.documentElement).appendChild(ring);
    return ring;
  }

  function placeRing() {
    var el = document.activeElement;
    var frame = ensureRing();
    var hidden = !el || el === document.body || el === document.documentElement || watching() ||
      /^SMP-/.test(el.tagName) || (el.closest && el.closest('.auntie-player, [id^="bbcMediaPlayer"]'));
    var r = hidden ? null : el.getBoundingClientRect();
    if (!r || !r.width || !r.height) { frame.style.opacity = '0'; return; }
    var pad = 5;
    var left = Math.max(2, r.left - pad), top = Math.max(2, r.top - pad);
    var right = Math.min(window.innerWidth - 2, r.right + pad), bottom = Math.min(window.innerHeight - 2, r.bottom + pad);
    frame.style.left = left + 'px';
    frame.style.top = top + 'px';
    frame.style.width = Math.max(0, right - left) + 'px';
    frame.style.height = Math.max(0, bottom - top) + 'px';
    frame.style.opacity = bottom > top && right > left ? '1' : '0';
  }

  /** Follow the focused item for a moment, while rows slide and the page scrolls. */
  function trackRing() {
    ringUntil = Date.now() + 700;
    if (ringFrame) { return; }
    (function step() {
      placeRing();
      ringFrame = Date.now() < ringUntil ? requestAnimationFrame(step) : 0;
    })();
  }
  document.addEventListener('focusin', trackRing, true);
  document.addEventListener('focusout', function () { setTimeout(trackRing, 0); }, true);
  window.addEventListener('scroll', trackRing, true);
  window.addEventListener('resize', trackRing);
  setInterval(placeRing, 1000);   // catch layout changes nobody announced

  function centre(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  function move(direction) {
    var items = candidates();
    if (!items.length) { return false; }
    var current = document.activeElement;
    if (!current || current === document.body || items.indexOf(current) === -1) {
      var first = items.find(function (el) {
        var r = el.getBoundingClientRect();
        return r.top >= 0 && r.top < window.innerHeight;
      }) || items[0];
      focus(first);
      return true;
    }
    if ((direction === 'left' || direction === 'right') && current.matches('.content-rotator__entity')) {
      return moveAlongHeroStrip(current, direction === 'right' ? 1 : -1);
    }
    if ((direction === 'left' || direction === 'right') && !current.closest('#auntie-header')) {
      var handled = moveInCarousel(current, direction);
      if (handled) { return true; }
    }
    var header = current.closest('#auntie-header');
    if (header && direction === 'down') {
      var heroButton = document.querySelector('.hero-promo__card--active a.hero-promo__cta-button');
      if (heroButton && items.indexOf(heroButton) !== -1) { focus(heroButton); return true; }
    }
    var from = current.getBoundingClientRect();
    var a = centre(from);
    var best = null, bestScore = Infinity;
    var sideways = direction === 'left' || direction === 'right';
    items.forEach(function (el) {
      if (el === current || current.contains(el) || el.contains(current)) { return; }
      if (header && sideways && !header.contains(el)) { return; }   // Left/Right stay in the header
      var r = el.getBoundingClientRect();
      var b = centre(r);
      var dx = b.x - a.x, dy = b.y - a.y, primary, secondary;
      if (direction === 'left') { if (r.right > from.left + 2) { return; } primary = -dx; secondary = Math.abs(dy); }
      else if (direction === 'right') { if (r.left < from.right - 2) { return; } primary = dx; secondary = Math.abs(dy); }
      else if (direction === 'up') { if (r.bottom > from.top + 2) { return; } primary = -dy; secondary = Math.abs(dx); }
      else { if (r.top < from.bottom - 2) { return; } primary = dy; secondary = Math.abs(dx); }
      var score = primary + secondary * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    });
    var hero = current.closest('.hero-promo__card') && current.closest('.hero-promo');
    if (hero && (direction === 'left' || direction === 'right') &&
        (!best || !current.closest('.hero-promo__card').contains(best))) {
      return rotateHero(hero, direction === 'right' ? 1 : -1);
    }
    if (best) { focus(best); return true; }
    if (direction === 'up') { window.scrollBy(0, -window.innerHeight / 2); return true; }
    if (direction === 'down') { window.scrollBy(0, window.innerHeight / 2); return true; }
    return false;
  }

  function focus(el) {
    if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) {
      el.setAttribute('tabindex', '-1');
    }
    el.focus({ preventScroll: true });
    reveal(el);
  }

  var TRACK = '.carrousel__track, [class*="carousel__track"], [class*="carrousel__track"], .auntie-track';

  // Moving left/right inside a carousel row: go to the neighbouring tile. Tiles off-screen are
  // inert until the page turns the carousel, so press the carousel's own (hidden) arrow first.
  // The big banner at the top of the home page: Left/Right show the previous/next programme.
  function rotateHero(hero, step) {
    var dots = hero.querySelectorAll('.content-rotator__entity');
    var cards = hero.querySelectorAll('.hero-promo__card');
    if (dots.length < 2) { return true; }
    var active = Array.prototype.findIndex.call(cards, function (c) { return c.classList.contains('hero-promo__card--active'); });
    var next = (Math.max(active, 0) + step + dots.length) % dots.length;
    dots[next].click();
    setTimeout(function () {
      var card = hero.querySelector('.hero-promo__card--active') || cards[next];
      var button = card && card.querySelector('a[href], button');
      if (button) { focus(button); }
    }, 350);
    return true;
  }

  // The strip of small tiles under the banner: each one shows its programme in the banner when
  // focused, and OK opens that programme.
  function heroStrip(entity) {
    var hero = entity.closest('.hero-promo') || entity.parentElement.parentElement;
    return Array.prototype.slice.call(hero.querySelectorAll('.content-rotator__entity'));
  }

  function moveAlongHeroStrip(current, step) {
    var strip = heroStrip(current);
    var next = strip[strip.indexOf(current) + step];
    if (next) { focus(next); }
    return true;   // at either end: stay put
  }

  function showInBanner(entity) {
    if (!entity.classList.contains('content-rotator__entity--active')) { entity.click(); }
    if (document.activeElement !== entity) { entity.focus({ preventScroll: true }); }
  }

  document.addEventListener('focusin', function (e) {
    if (e.target.matches && e.target.matches('.content-rotator__entity')) { showInBanner(e.target); }
  }, true);

  function openFromHeroStrip(entity) {
    showInBanner(entity);
    setTimeout(function () {
      var hero = entity.closest('.hero-promo') || document;
      var card = hero.querySelector('.hero-promo__card--active');
      var link = card && (card.querySelector('a.hero-promo__cta-button[href]') || card.querySelector('a[href]'));
      if (link) { link.click(); }
    }, 150);
  }

  function moveInCarousel(current, direction) {
    var item = current.closest('li');
    var track = item && item.parentElement;
    if (!track || !track.matches(TRACK)) { return null; }
    var sibling = direction === 'right' ? item.nextElementSibling : item.previousElementSibling;
    while (sibling && !sibling.querySelector(SELECTOR)) {
      sibling = direction === 'right' ? sibling.nextElementSibling : sibling.previousElementSibling;
    }
    if (!sibling) { return true; }   // end of the row: stay put
    var target = sibling.querySelector(SELECTOR);
    // Off-screen tiles are inert; make the one we are moving to usable.
    sibling.removeAttribute('inert');
    Array.prototype.forEach.call(sibling.querySelectorAll('[inert]'), function (n) { n.removeAttribute('inert'); });
    focus(target);
    slideRow(track, sibling);
    return true;
  }

  // Slide a carousel row just enough to show the given tile in full.
  function slideRow(track, item) {
    var viewport = track.parentElement;
    var view = viewport.getBoundingClientRect();
    var r = item.getBoundingClientRect();
    var t = getComputedStyle(track).transform;
    var current = t && t !== 'none' ? new DOMMatrix(t).m41 : 0;
    var target = current, pad = 4;
    if (r.right > view.right - pad) { target = current - (r.right - (view.right - pad)); }
    else if (r.left < view.left + pad) { target = current + ((view.left + pad) - r.left); }
    target = Math.max(Math.min(0, viewport.clientWidth - track.scrollWidth), Math.min(0, target));
    if (Math.abs(target - current) > 0.5) {
      track.style.transition = 'transform 0.25s ease-out';
      track.style.transform = 'translate3d(' + target + 'px, 0, 0)';
    }
  }

  // Bring the focused item into view: the page scrolls only vertically.
  function reveal(el) {
    // Rows that scroll natively (newer BBC pages) scroll to show the item; anything else that was
    // pushed sideways is put back.
    var scrolledRow = false;
    for (var a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      var ox = getComputedStyle(a).overflowX;
      if (!scrolledRow && (ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth + 2) {
        var ar = a.getBoundingClientRect(), er = el.getBoundingClientRect();
        if (er.right > ar.right - 8) { a.scrollBy({ left: er.right - (ar.right - 8), behavior: 'smooth' }); }
        else if (er.left < ar.left + 8) { a.scrollBy({ left: -((ar.left + 8) - er.left), behavior: 'smooth' }); }
        scrolledRow = true;
      } else if (a.scrollLeft && ox !== 'auto' && ox !== 'scroll') {
        a.scrollLeft = 0;
      }
    }
    var box = el.getBoundingClientRect();
    var topMargin = 70, bottomMargin = 40;
    if (box.top < topMargin || box.bottom > window.innerHeight - bottomMargin) {
      window.scrollTo({ left: 0, top: window.scrollY + box.top + box.height / 2 - window.innerHeight / 2, behavior: 'smooth' });
    } else if (window.scrollX) {
      window.scrollTo(0, window.scrollY);
    }
  }

  function typing(el) {
    return el && (el.tagName === 'TEXTAREA' || el.isContentEditable ||
      (el.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range)$/i.test(el.type)));
  }

  var directions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

  document.addEventListener('keydown', function (e) {
    if (document.fullscreenElement || document.webkitFullscreenElement || watching()) { return; }
    var active = document.activeElement;
    var direction = directions[e.key];
    if (direction) {
      if (typing(active) && (direction === 'left' || direction === 'right')) { return; }
      if (move(direction)) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if ((e.key === 'Enter' || e.keyCode === 23) && active && active !== document.body && !typing(active)) {
      if (active.matches('.content-rotator__entity')) {
        e.preventDefault();
        e.stopPropagation();
        openFromHeroStrip(active);
        return;
      }
      if (active.tagName !== 'A' && active.tagName !== 'BUTTON') {
        e.preventDefault();
        active.click();
      }
    }
  }, true);

  function findVideo(rootNode) {
    var found = rootNode.querySelector('video');
    if (found) { return found; }
    var all = rootNode.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      if (all[i].shadowRoot) {
        found = findVideo(all[i].shadowRoot);
        if (found) { return found; }
      }
      if (all[i].tagName === 'IFRAME') {
        try { found = findVideo(all[i].contentDocument); } catch (err) { /* cross-origin frame */ }
        if (found) { return found; }
      }
    }
    return null;
  }

  var CHANNELS = ['bbcone', 'bbctwo', 'bbcthree', 'bbcfour', 'cbbc', 'cbeebies', 'bbcnews', 'bbcparliament', 'bbcalba', 's4cpb'];

  function changeChannel(step) {
    var match = location.pathname.match(/\/iplayer\/live\/([^/?#]+)/);
    if (!match) { return false; }
    var index = CHANNELS.indexOf(match[1]);
    if (index === -1) { index = 0; }
    var next = CHANNELS[(index + step + CHANNELS.length) % CHANNELS.length];
    location.href = '/iplayer/live/' + next;
    return true;
  }

  // Briefly reveal the player's own controls by nudging the mouse over the video.
  function showControls(video) {
    var r = video.getBoundingClientRect();
    video.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
  }

  // ---- Watch mode: the playing video fills the screen and the remote controls playback. ----

  var cachedVideo = null;
  var exitedFor = null;   // the video the viewer chose to leave watch mode for

  function currentVideo() {
    if (cachedVideo && cachedVideo.isConnected) { return cachedVideo; }
    cachedVideo = findVideo(document);
    return cachedVideo;
  }

  /** The page-level box around the player. The video can be several shadow roots deep, so climb out of each. */
  function playerBox(video) {
    var node = video, outermost = video;
    while (node) {
      var box = node.closest('[id^="bbcMediaPlayer"]');
      if (box && box.getRootNode() === document) { return box; }
      outermost = node;
      var root = node.getRootNode();
      node = root && root.host ? root.host : null;
    }
    return outermost.parentElement || outermost;
  }

  function watching() { return document.documentElement.classList.contains('auntie-watch'); }

  /** Mark the player box (and its ancestors) for the full-screen styles. The BBC page re-draws the player
      after playback starts, which wipes these marks, so this is re-applied every second while watching. */
  function markPlayer(video) {
    var box = playerBox(video);
    if (box.classList.contains('auntie-player')) { return; }
    Array.prototype.forEach.call(document.querySelectorAll('.auntie-player'), function (old) { old.classList.remove('auntie-player'); });
    box.classList.add('auntie-player');
    for (var el = box.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      el.setAttribute('data-auntie-chain', '');
    }
  }

  function enterWatch() {
    var video = currentVideo();
    if (!video || watching()) { return; }
    markPlayer(video);
    document.documentElement.classList.add('auntie-watch');
    if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); }
    exitedFor = null;
    osd('', true);
  }

  // Add this programme to the current user's "Recently watched" row.

  function exitWatch() {
    if (!watching()) { return false; }
    document.documentElement.classList.remove('auntie-watch');
    var box = document.querySelector('.auntie-player');
    if (box) { box.classList.remove('auntie-player'); }
    Array.prototype.forEach.call(document.querySelectorAll('[data-auntie-chain]'), function (el) {
      el.removeAttribute('data-auntie-chain');
    });
    exitedFor = currentVideo();
    hideOsd();
    return true;
  }

  // Called by the app when Back is pressed: leave watch mode first.
  /** Close a message banner such as "... has been added to your Watchlist", if one is showing. */
  function dismissBanner() {
    var close = Array.prototype.find.call(
      document.querySelectorAll('.banner--dismissible .banner__dismiss, button:has(> [data-testid="actions:close"])'),
      function (b) { return b.getClientRects().length > 0; });
    if (!close) { return false; }
    var hadFocus = close === document.activeElement;
    close.click();
    if (hadFocus) { move('down'); }
    return true;
  }

  window.auntieBack = function () {
    if (dismissBanner()) { return true; }
    if (window.auntieClosePanels && window.auntieClosePanels()) { return true; }
    return exitWatch();
  };

  // Start watch mode whenever a programme starts playing; leave it when the programme ends.
  setInterval(function () {
    var video = currentVideo();
    if (!video) { if (watching()) { exitWatch(); } return; }
    var playing = !video.paused && !video.ended && video.readyState > 2;
    if (playing && !watching() && exitedFor !== video) { enterWatch(); }
    if (video.ended && watching()) { exitWatch(); }
    if (watching()) { markPlayer(video); updateOsd(video); }
  }, 1000);

  // ---- On-screen bar: play state, time and progress. ----

  var osdEl = null, osdTimer = null;

  function ensureOsd() {
    if (osdEl && osdEl.isConnected) { return osdEl; }
    osdEl = document.createElement('div');
    osdEl.id = 'auntie-osd';
    osdEl.innerHTML = '<div class="auntie-osd-row"><span class="auntie-osd-state"></span>' +
      '<span class="auntie-osd-msg"></span><span class="auntie-osd-time"></span></div>' +
      '<div class="auntie-osd-bar"><div class="auntie-osd-fill"></div></div>' +
      '<div class="auntie-osd-help">OK pause · ◀ −10s · ▶ +30s · Subtitle button: subtitles · Back exit</div>';
    document.documentElement.appendChild(osdEl);
    return osdEl;
  }

  function clock(seconds) {
    seconds = Math.max(0, Math.floor(seconds));
    var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function updateOsd(video) {
    if (!osdEl || !osdEl.classList.contains('auntie-osd-show')) { return; }
    var live = !isFinite(video.duration);
    osdEl.querySelector('.auntie-osd-state').textContent = video.paused ? '❚❚ Paused' : '▶ Playing';
    osdEl.querySelector('.auntie-osd-time').textContent = live ? 'LIVE' : clock(video.currentTime) + ' / ' + clock(video.duration);
    osdEl.querySelector('.auntie-osd-fill').style.width = live ? '100%' : (100 * video.currentTime / video.duration) + '%';
  }

  function osd(message, sticky) {
    var el = ensureOsd();
    el.querySelector('.auntie-osd-msg').textContent = message || '';
    el.classList.add('auntie-osd-show');
    var video = currentVideo();
    if (video) { updateOsd(video); }
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () {
      var v = currentVideo();
      if (v && v.paused) { return; }   // stay visible while paused
      hideOsd();
    }, sticky ? 5000 : 3000);
  }

  function hideOsd() { if (osdEl) { osdEl.classList.remove('auntie-osd-show'); } }

  // The BBC player keeps a "Subtitles" switch in its settings menu (inside shadow DOM).
  /** A visible "Skip trailer" / "Skip intro" / "Skip recap" button, searching inside the player's shadow roots. */
  function findSkipButton(rootNode) {
    var buttons = rootNode.querySelectorAll('button, [role="button"]');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var words = ((b.getAttribute('aria-label') || '') + ' ' + b.textContent).trim();
      if ((/skip-trailer/.test(b.className) || /^skip (trailer|intro|recap|titles)/i.test(words)) && b.getClientRects().length) { return b; }
    }
    var all = rootNode.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) {
        var found = findSkipButton(all[j].shadowRoot);
        if (found) { return found; }
      }
    }
    return null;
  }

  function findSubtitleSwitch(rootNode) {
    var candidates = rootNode.querySelectorAll('[aria-label="Subtitles"], [aria-label^="Subtitles"][role="switch"]');
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i].tagName !== 'BUTTON' || /toggle|switch/i.test(candidates[i].className)) { return candidates[i]; }
    }
    var all = rootNode.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) {
        var found = findSubtitleSwitch(all[j].shadowRoot);
        if (found) { return found; }
      }
    }
    return null;
  }

  function subtitlesOn(toggle) {
    var state = (toggle.getAttribute('title') || '') + ' ' + (toggle.getAttribute('aria-checked') || '') + ' ' + (toggle.getAttribute('aria-pressed') || '');
    return /turned on|true/i.test(state);
  }

  function toggleSubtitles() {
    var toggle = findSubtitleSwitch(document);
    if (!toggle) { return 'No subtitles'; }
    toggle.click();
    return subtitlesOn(toggle) ? 'Subtitles on' : 'Subtitles off';
  }

  window.auntieMedia = function (action) {
    if (action === 'subtitles') {
      var result = toggleSubtitles();
      setTimeout(function () {
        var toggle = findSubtitleSwitch(document);
        var text = toggle ? (subtitlesOn(toggle) ? 'Subtitles on' : 'Subtitles off') : result;
        if (watching()) { osd(text); }
      }, 300);
      return;
    }
    if (action === 'next' && changeChannel(1)) { return; }
    if (action === 'previous' && changeChannel(-1)) { return; }
    var video = currentVideo();
    if (!video) { return; }
    var live = !isFinite(video.duration);
    var message = '';
    var skip = action === 'toggle' && findSkipButton(document);
    if (skip) {   // "Skip trailer" (or intro/recap) is showing: OK presses it rather than pausing
      skip.click();
      if (watching()) { setTimeout(function () { osd('Skipped'); }, 50); }
      return;
    }
    if (action === 'toggle') { if (video.paused) { video.play(); } else { video.pause(); } }
    else if (action === 'play') { video.play(); }
    else if (action === 'pause') { video.pause(); }
    else if (action === 'forward' || action === 'next') {
      if (!live) { video.currentTime = Math.min(video.duration - 1, video.currentTime + 30); message = '+30s'; }
    } else if (action === 'back' || action === 'previous') {
      if (!live) { video.currentTime = Math.max(0, video.currentTime - 10); message = '−10s'; }
    }
    if (action === 'toggle' || action === 'play') { exitedFor = null; enterWatch(); }
    if (watching()) { setTimeout(function () { osd(message); }, 50); } else { showControls(video); }
  };

  // In watch mode the D-pad and OK control playback instead of moving around the page.
  document.addEventListener('keydown', function (e) {
    if (!watching()) { return; }
    var action = { ArrowLeft: 'back', ArrowRight: 'forward', ArrowUp: 'show', ArrowDown: 'show', Enter: 'toggle' }[e.key];
    if (!action && e.keyCode === 23) { action = 'toggle'; }
    if (!action) { return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (action === 'show') { osd(''); } else { window.auntieMedia(action); }
  }, true);
})();

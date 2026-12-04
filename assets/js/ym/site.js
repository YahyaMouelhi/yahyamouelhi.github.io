/**
 * The archive's behaviour layer.
 *
 *  - Theme: a two-state toggle (opening as a circle from the switch) that
 *    persists in localStorage ("ym-theme"),
 *    follows the operating system until the visitor chooses, and keeps
 *    Chirpy's own Theme helper (sessionStorage "mode") in agreement.
 *  - Writeup entrance: lets readers skip it, and tidies up afterwards.
 *  - Home: the Atelier's short painting performance, when it scrolls into view.
 *  - Phone menu: open state, focus, and Escape for Chirpy's sidebar.
 *  - Writeups codex: the difficulty filter.
 *
 * No dependencies. Everything degrades to a working static page.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  function storageGet(store, key) {
    try { return window[store].getItem(key); } catch (e) { return null; }
  }
  function storageSet(store, key, value) {
    try { window[store].setItem(key, value); } catch (e) { /* storage blocked */ }
  }

  /* ----------------------------------------------------------- theme */

  var theme = {
    saved: function () {
      var m = storageGet('localStorage', 'ym-theme');
      return m === 'dark' || m === 'light' ? m : null;
    },
    current: function () {
      return root.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
    },
    apply: function (mode, animate) {
      if (animate && !reduceMotion.matches) {
        root.classList.add('ym-theming');
        window.clearTimeout(theme._t);
        theme._t = window.setTimeout(function () { root.classList.remove('ym-theming'); }, 520);
      }
      root.setAttribute('data-mode', mode);
      storageSet('sessionStorage', 'mode', mode);
      theme.sync();
      /* Chirpy's Mermaid / comment widgets listen for this message. */
      window.postMessage({ id: 'theme-mode' }, '*');
    },
    sync: function () {
      var dark = theme.current() === 'dark';
      var btn = document.getElementById('ym-theme-btn');
      if (btn) btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      var meta = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < meta.length; i++) {
        meta[i].setAttribute('content', dark ? '#08080a' : '#edebe5');
      }
    },
    init: function () {
      theme.sync();
      var btn = document.getElementById('ym-theme-btn');
      if (btn) {
        btn.addEventListener('click', function () {
          var next = theme.current() === 'dark' ? 'light' : 'dark';
          storageSet('localStorage', 'ym-theme', next);
          /* The new theme opens as a circle from the switch, where the
             browser can do it (a same-page view transition); otherwise
             the colours cross-fade. */
          if (!document.startViewTransition || reduceMotion.matches) {
            theme.apply(next, true);
            return;
          }
          var r = btn.getBoundingClientRect();
          var x = r.left + r.width / 2, y = r.top + r.height / 2;
          var far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
          var f = function () {};
          root.classList.add('ym-vt-theme');
          var t = document.startViewTransition(function () { theme.apply(next, false); });
          t.ready.then(function () {
            root.animate(
              { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] },
              { duration: 720, easing: 'cubic-bezier(0.83, 0, 0.17, 1)', pseudoElement: '::view-transition-new(root)' }
            );
          }, f);
          t.finished.then(function () { root.classList.remove('ym-vt-theme'); }, function () { root.classList.remove('ym-vt-theme'); });
        });
      }
      /* Follow the OS until the visitor has chosen. Chirpy also listens and
         clears its attribute; ours runs after it and puts the right one back. */
      var onSystem = function () {
        var mode = theme.saved() || (systemDark.matches ? 'dark' : 'light');
        theme.apply(mode, !theme.saved());
      };
      if (systemDark.addEventListener) systemDark.addEventListener('change', onSystem);
      else if (systemDark.addListener) systemDark.addListener(onSystem);
      /* Another tab changed the theme. */
      window.addEventListener('storage', function (e) {
        if (e.key === 'ym-theme' && (e.newValue === 'dark' || e.newValue === 'light')) {
          theme.apply(e.newValue, true);
        }
      });
    }
  };

  /* -------------------------------------------------------- entrance */

  function initEntrance() {
    if (!root.classList.contains('ym-intro')) return;
    var veil = document.querySelector('.folio');
    var finish = function () {
      root.classList.remove('ym-intro');
      root.classList.add('ym-intro-done');
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
      window.removeEventListener('wheel', skip, true);
      window.removeEventListener('touchmove', skip, true);
    };
    var skip = function () {
      root.classList.add('ym-intro-skip');
      finish();
    };
    if (!veil) { finish(); return; }
    /* Any intent to read ends the entrance at once. */
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);
    window.addEventListener('wheel', skip, { capture: true, passive: true });
    window.addEventListener('touchmove', skip, { capture: true, passive: true });
    /* The CSS timeline ends itself; this mirrors its length so the classes
       come off even if animationend never fires (hidden tab, old engine). */
    var total = parseFloat(getComputedStyle(veil).getPropertyValue('--intro-total')) || 900;
    window.setTimeout(finish, total + 120);
  }

  /* ---------------------------------------------------------- atelier */

  /* The home page's ASCII painting (tools/art/atelier.py). The finished
     picture is plain text in five coloured <pre> layers. When it first
     scrolls into view it is performed: a canvas laid exactly over the text draws each cell
     in the order the generator wrote (the hands come out of the dark,
     then the panel's frame, then the strokes, each stroke wet crimson
     before it dries), then fades out and is removed, leaving the text.
     One rAF loop for about two and a half seconds; nothing runs afterwards. */
  function initAtelier() {
    var art = document.querySelector('[data-ym-atelier]');
    if (!art) return;
    var plate = null;
    var plates = art.querySelectorAll('.atelier__plate');
    for (var p = 0; p < plates.length && !plate; p++) {
      if (getComputedStyle(plates[p]).display !== 'none') plate = plates[p];
    }
    if (!plate) return;

    var done = function () {
      for (var q = 0; q < plates.length; q++) {
        plates[q].classList.remove('is-painting');
        plates[q].classList.add('is-painted'); /* every ink and layout: a theme switch must find it finished */
      }
    };
    /* Performed once, when it first comes into view (it sits below the
       hero now); with less motion asked for, or no observer, it is simply
       there. */
    if (!root.classList.contains('ym-motion') || reduceMotion.matches || !window.IntersectionObserver) { done(); return; }
    if (!plate.getBoundingClientRect().width) { done(); return; }
    var orderEl = art.querySelector('.atelier__order[data-layout="' + plate.getAttribute('data-layout') + '"]');
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!orderEl || !ctx) { done(); return; }

    var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var RAMP = ' .-:;=+cxo#%&@';
    var cols = +plate.getAttribute('data-cols');
    var wetFrom = +plate.getAttribute('data-wet');
    var order = orderEl.textContent.trim();
    var layers = plate.querySelectorAll('.atelier__layer');
    var css = getComputedStyle(plate);
    var colour = {};
    ['bone', 'steel', 'ash', 'gilt', 'crim'].forEach(function (k) {
      colour[k] = css.getPropertyValue('--atl-' + k).trim();
    });

    /* every visible cell: position, glyph, layer, and when it appears */
    var R = [], C = [], G = [], K = [], when = [];
    var START = 250, SPAN = 2000, DRY = 280;
    var step = SPAN / 63;
    for (var l = 0; l < layers.length; l++) {
      var key = layers[l].className.replace(/.*atelier__layer--(\w+).*/, '$1');
      var lines = layers[l].textContent.split('\n');
      for (var r = 0; r < lines.length; r++) {
        var line = lines[r];
        for (var c = 0; c < line.length; c++) {
          var ch = line.charAt(c);
          if (ch === ' ') continue;
          var b = B64.indexOf(order.charAt(r * cols + c));
          if (b < 0) b = 63;
          R.push(r); C.push(c); G.push(ch); K.push(key);
          /* spread each bucket over its own slice of time, so the strokes
             run instead of stepping */
          when.push(START + b * step + ((r * 7 + c * 13) % 17) / 17 * step);
        }
      }
    }
    var n = R.length;
    var idx = new Uint32Array(n);
    for (var i = 0; i < n; i++) idx[i] = i;
    idx.sort(function (a, z) { return when[a] - when[z]; });
    var last = when[idx[n - 1]] + DRY;

    var raf = 0, t0 = 0, i1 = 0, i2 = 0, finished = false;
    var adv = 0, lh = 0, base = 0;
    var kinds = ['keydown', 'pointerdown'];  /* scrolling does not skip it: it is what brings it into view */

    var finish = function () {
      if (finished) return;
      finished = true;
      if (raf) window.cancelAnimationFrame(raf);
      kinds.forEach(function (k) { window.removeEventListener(k, skip, true); });
      window.removeEventListener('resize', finish);
      done();
      canvas.style.opacity = '0';
      window.setTimeout(function () { if (canvas.parentNode) canvas.parentNode.removeChild(canvas); }, 800);
    };
    var skip = function () {
      root.classList.add('ym-gate-skip');
      finish();
    };

    var wet = function (ch) {
      var k = RAMP.indexOf(ch);
      return k > 3 ? RAMP.charAt(k - 3) : ch;
    };
    var frame = function (now) {
      if (!t0) t0 = now;
      var e = now - t0;
      if (e > last + 1500) { finish(); return; } /* the tab slept: just show it */
      var j, x, y;
      while (i1 < n && when[j = idx[i1]] <= e) {
        x = C[j] * adv; y = R[j] * lh;
        var isWet = B64.indexOf(order.charAt(R[j] * cols + C[j])) >= wetFrom && K[j] !== 'gilt';
        ctx.fillStyle = isWet ? colour.crim : colour.ash;
        ctx.fillText(isWet ? wet(G[j]) : G[j], x, y + base);
        i1++;
      }
      while (i2 < n && when[j = idx[i2]] + DRY <= e) {
        x = C[j] * adv; y = R[j] * lh;
        ctx.clearRect(x - 0.5, y, adv + 1, lh);
        ctx.fillStyle = colour[K[j]];
        ctx.fillText(G[j], x, y + base);
        i2++;
      }
      if (i2 < n) raf = window.requestAnimationFrame(frame);
      else finish();
    };

    var begin = function () {
      if (finished) return;
      var w = plate.clientWidth, h = plate.clientHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.className = 'atelier__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var lcss = getComputedStyle(layers[0]);
      ctx.font = lcss.fontSize + ' ' + lcss.fontFamily;
      var m = ctx.measureText('M');
      adv = m.width;
      lh = parseFloat(lcss.lineHeight) || parseFloat(lcss.fontSize) * 1.2;
      var asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent || parseFloat(lcss.fontSize) * 0.8;
      var desc = m.fontBoundingBoxDescent || parseFloat(lcss.fontSize) * 0.2;
      base = (lh - (asc + desc)) / 2 + asc;
      ctx.textBaseline = 'alphabetic';
      plate.appendChild(canvas);
      raf = window.requestAnimationFrame(frame);
    };

    var start = function () {
      plate.classList.add('is-painting');
      kinds.forEach(function (k) { window.addEventListener(k, skip, { capture: true, passive: true }); });
      window.addEventListener('resize', finish);
      /* the glyphs must be JetBrains Mono (self-hosted, ym.css) before
         the canvas measures them; never wait long for it */
      var font = parseFloat(getComputedStyle(layers[0]).fontSize) + 'px "JetBrains Mono"';
      var waited = new Promise(function (ok) { window.setTimeout(ok, 900); });
      var face = document.fonts && document.fonts.load ? document.fonts.load(font) : Promise.resolve();
      Promise.race([face, waited]).then(begin, begin);
    };
    var seen = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        seen.disconnect();
        start();
      }
    }, { threshold: 0.3 });
    seen.observe(plate);
  }

  /* ------------------------------------------------------ phone menu */

  /* Chirpy opens and closes the menu (#sidebar) by toggling a body
     attribute. This adds what it leaves out: the trigger says whether
     the menu is open, focus moves into the menu when it opens, and
     Escape closes it and returns focus to the trigger. */
  function initDrawer() {
    var trigger = document.getElementById('sidebar-trigger');
    var mask = document.getElementById('mask');
    var drawer = document.getElementById('sidebar');
    var body = document.body;
    if (!trigger || !mask || !drawer || !window.MutationObserver) return;
    trigger.setAttribute('aria-expanded', 'false');
    new MutationObserver(function () {
      var open = body.hasAttribute('sidebar-display');
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var first = drawer.querySelector('a');
        if (first) first.focus({ preventScroll: true });
      }
    }).observe(body, { attributes: true, attributeFilter: ['sidebar-display'] });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.hasAttribute('sidebar-display')) {
        mask.click();
        trigger.focus();
      }
    });
  }

  /* --------------------------------------------------- codex filter */

  function initFilter() {
    var bar = document.querySelector('[data-ym-filter]');
    if (!bar) return;
    var buttons = bar.querySelectorAll('button[data-tier]');
    var events = document.querySelectorAll('[data-ym-event]');
    var empty = document.querySelector('[data-ym-filter-empty]');
    var status = document.querySelector('[data-ym-filter-status]');

    var apply = function (tier, announce) {
      var shown = 0;
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-tier') === tier ? 'true' : 'false');
      });
      Array.prototype.forEach.call(events, function (ev) {
        var count = 0;
        Array.prototype.forEach.call(ev.querySelectorAll('.entry'), function (entry) {
          var match = tier === 'all' || entry.getAttribute('data-tier') === tier;
          entry.hidden = !match;
          if (match) count++;
        });
        ev.hidden = count === 0;
        shown += count;
      });
      if (empty) empty.hidden = shown !== 0;
      if (status && announce) {
        status.textContent = shown + (shown === 1 ? ' writeup shown' : ' writeups shown');
      }
    };

    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        var tier = b.getAttribute('data-tier');
        apply(tier, true);
        if (window.history && history.replaceState) {
          var url = tier === 'all' ? location.pathname + location.search : '#tier-' + tier;
          history.replaceState(null, '', url);
        }
      });
    });

    bar.hidden = false;
    var m = /^#tier-(easy|medium|hard)$/.exec(location.hash);
    apply(m ? m[1] : 'all', false);
  }

  /* --------------------------------------------------------------- go */

  theme.init();

  var ready = function () {
    initEntrance();
    initAtelier();
    initDrawer();
    initFilter();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();

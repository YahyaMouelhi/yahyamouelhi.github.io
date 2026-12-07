/**
 * The motion layer. Runs on every page, after site.js.
 *
 *   smooth scroll     Lenis, wheel only (touch keeps its native feel),
 *                     tied to ScrollTrigger so pinned parts stay in step
 *   progress          a crimson seam across the top as the page is read
 *   pointer           a ring that trails the pointer and says what a
 *                     link does ("Read", "Open", "GitHub")
 *   magnetic          buttons lean toward the pointer
 *   titles            split into lines and words that rise through masks
 *   reveals           rows, tiles and cards arrive as they scroll in
 *   home              the loader (first visit of a session), the hero's
 *                     entrance, the scroll-driven marquee, the horizontal
 *                     run of projects, the counters
 *   writeups          pictures are uncovered as they arrive
 *   every page        the closing wordmark fills as it scrolls in, with
 *                     the ink clip showing through its letters
 *   art               the section pages' ink plates
 *
 * Needs GSAP (with ScrollTrigger, SplitText, ScrambleText) and Lenis from
 * assets/js/vendor/. If any is missing, or the reader asks for less
 * motion, it only marks the page ready and leaves it still and complete.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var doc = document;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var G = window.gsap;
  var ST = window.ScrollTrigger;
  var Split = window.SplitText;
  var Scramble = window.ScrambleTextPlugin;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* --------------------------------------------- always: the clock */

  function initClock() {
    var el = $('[data-clock]');
    if (!el) return;
    var fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Africa/Tunis' });
    } catch (e) { return; }
    var tick = function () { el.textContent = fmt.format(new Date()); };
    tick();
    window.setInterval(tick, 1000);
  }

  initClock();

  /* ---------------------------------- always: the looping clips */

  /* A writeup's loop (data-loop) plays while it is on screen, if motion
     is welcome; otherwise its poster stands in. preload="none" keeps it
     off the wire until then. */
  function initPlateFilms(autoplay) {
    $$('[data-loop]').forEach(function (v) {
      var fig = v.closest('.plate');
      var toggle = function () {
        if (v.paused) { v.play().catch(function () {}); } else { v.pause(); }
      };
      if (fig) {
        fig.addEventListener('click', toggle);
        fig.setAttribute('tabindex', '0');
        fig.setAttribute('role', 'button');
        fig.setAttribute('aria-label', (v.getAttribute('aria-label') || 'Clip') + ' Play or pause.');
        fig.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
        });
      }
      if (autoplay && window.IntersectionObserver) {
        new IntersectionObserver(function (es) {
          if (es[0].isIntersecting) v.play().catch(function () {});
          else v.pause();
        }, { threshold: 0.25 }).observe(v);
      }
    });
  }

  var motion = root.classList.contains('ym-motion') && !reduce && G && ST;
  initPlateFilms(!!motion);

  /* ------------------------------ always: copy buttons (Discord) */

  /* [data-copy] puts its value on the clipboard and says so for a moment. */
  $$('[data-copy]').forEach(function (btn) {
    var label = btn.querySelector('span');
    var idle = label ? label.textContent : '';
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      var done = function () {
        btn.classList.add('is-done');
        if (label) label.textContent = 'Copied';
        window.setTimeout(function () {
          btn.classList.remove('is-done');
          if (label) label.textContent = idle;
        }, 1600);
      };
      /* the old way, for when the clipboard API is missing or refused */
      var fallback = function () {
        var ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        doc.body.appendChild(ta);
        ta.select();
        try { if (doc.execCommand('copy')) done(); } catch (e) {}
        doc.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });
  });

  if (!motion) {
    if (!G || !ST) root.classList.remove('ym-motion');
    root.classList.add('ym-motion-ready');
    var gone = $('.loader');
    if (gone) gone.classList.add('is-gone');
    return;
  }

  G.registerPlugin(ST);
  if (Split) G.registerPlugin(Split);
  if (Scramble) G.registerPlugin(Scramble);

  var EASE = 'power4.out';
  var GLYPHS = '01<>/\\#$%&*+=?!_';

  /* Native scrolling: no smoothing layer. (Lenis was tried and felt like
     input lag on a mouse wheel; the vendored copy is no longer loaded.) */
  var lenis = null;

  /* ----------------------------------------------------- progress */

  var bar = doc.createElement('div');
  bar.className = 'fx-progress';
  bar.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(bar);
  ST.create({
    start: 0,
    end: 'max',
    onUpdate: function (self) { bar.style.setProperty('--p', self.progress.toFixed(4)); }
  });

  /* ------------------------------------------------------ pointer */

  /* The pointer, replaced on mouse-driven screens: a crimson dot exactly
     on the hotspot (no lag), and a ring that trails it, stretches along
     its path when the pointer is fast, grows over links and says what
     they do (data-cursor), and turns into a caret over text. The native
     arrow is hidden only while this is running (html.has-fx-cursor), and
     comes back over form fields. */
  function initCursor() {
    if (!fine) return;
    var c = doc.createElement('div');
    c.className = 'fx-cursor is-hidden';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<div class="fx-cursor__ring"><span></span></div><div class="fx-cursor__dot"></div>';
    doc.body.appendChild(c);
    var ring = c.firstChild, dot = c.lastChild, label = ring.firstChild;
    root.classList.add('has-fx-cursor');

    var x = -100, y = -100, rx = -100, ry = -100, vx = 0, vy = 0, shown = false, labelled = false, idle = false;
    var LINK = 'a, button, [role="button"], summary, label, select, .codex-filter__btn, [data-cursor]';
    var TEXT = '.content p, .content li, .content td';
    var FIELD = 'input, textarea, [contenteditable="true"]';

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      idle = false;
      dot.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      if (!shown) { shown = true; rx = x; ry = y; c.classList.remove('is-hidden'); }
    }, { passive: true });

    /* the ring: eased toward the pointer, stretched by its speed */
    G.ticker.add(function () {
      if (!shown) return;
      /* nothing to draw once the ring has caught up with a still pointer */
      if (!idle && Math.abs(x - rx) < 0.05 && Math.abs(y - ry) < 0.05 && Math.abs(vx) < 0.05 && Math.abs(vy) < 0.05) {
        idle = true;
        ring.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      }
      if (idle) return;
      var nx = rx + (x - rx) * 0.24, ny = ry + (y - ry) * 0.24;
      vx = nx - rx; vy = ny - ry;
      rx = nx; ry = ny;
      var speed = labelled ? 0 : Math.min(Math.sqrt(vx * vx + vy * vy), 40);
      var stretch = 1 + speed / 60, squash = 1 - speed / 160;
      var ang = speed > 0.5 ? Math.atan2(vy, vx) * 57.2958 : 0;
      ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0) rotate(' + ang.toFixed(1) + 'deg) scale(' + stretch.toFixed(3) + ',' + squash.toFixed(3) + ')';
    });

    var current = null;
    doc.addEventListener('pointerover', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var field = t.closest(FIELD);
      var tagged = !field && t.closest('[data-cursor]');
      var link = !field && !tagged && t.closest(LINK);
      var text = !field && !tagged && !link && t.closest(TEXT);
      var key = field || tagged || link || text || null;
      if (key === current) return;
      current = key;
      c.classList.toggle('is-field', !!field);
      c.classList.toggle('has-label', !!tagged);
      c.classList.toggle('is-link', !!link);
      c.classList.toggle('is-text', !!text);
      label.textContent = tagged ? tagged.getAttribute('data-cursor') : '';
      labelled = !!tagged;
    });
    doc.documentElement.addEventListener('mouseleave', function () { c.classList.add('is-hidden'); shown = false; });
    window.addEventListener('pointerdown', function () { c.classList.add('is-down'); });
    window.addEventListener('pointerup', function () { c.classList.remove('is-down'); });
    window.addEventListener('blur', function () { c.classList.add('is-hidden'); shown = false; });
  }

  /* ----------------------------------------------------- magnetic */

  function initMagnetic() {
    if (!fine) return;
    $$('[data-magnetic], .masthead__btn, .ym-ctl, #back-to-top').forEach(function (el) {
      var strong = el.hasAttribute('data-magnetic') ? 0.35 : 0.22;
      var xTo = G.quickTo(el, 'x', { duration: 0.6, ease: 'power3' });
      var yTo = G.quickTo(el, 'y', { duration: 0.6, ease: 'power3' });
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * strong);
        yTo((e.clientY - (r.top + r.height / 2)) * strong);
      });
      el.addEventListener('pointerleave', function () {
        G.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.35)', overwrite: true });
      });
    });
  }

  /* ---------------------------------------------- nav scramble */

  function initNavScramble() {
    if (!Scramble || !fine) return;
    $$('.masthead__nav a, .front-part__more[href], .outro__line a').forEach(function (a) {
      var busy = false;
      a.addEventListener('pointerenter', function () {
        if (busy || a.children.length) return; /* translated text lives in child elements: leave it be */
        busy = true;
        var txt = a.textContent;
        G.to(a, {
          duration: 0.55,
          scrambleText: { text: txt, chars: 'upperCase', speed: 0.6, revealDelay: 0.08 },
          onComplete: function () { a.textContent = txt; busy = false; }
        });
      });
    });
  }

  /* The maker's signature in the footer: the name scrambles for a beat
     on hover (the stroke under it is CSS). */
  function initXavSig() {
    if (!Scramble || !fine) return;
    var sig = $('.xav-sig');
    if (!sig) return;
    var name = $('.xav-sig__name', sig);
    var label = name.firstChild;
    if (!label || label.nodeType !== 3) return;
    var box = doc.createElement('span');
    box.textContent = label.nodeValue;
    name.replaceChild(box, label);
    var busy = false;
    sig.addEventListener('pointerenter', function () {
      if (busy) return;
      busy = true;
      G.to(box, {
        duration: 0.5,
        scrambleText: { text: 'Xav', chars: 'xav/#01', speed: 0.8, revealDelay: 0.12 },
        onComplete: function () { box.textContent = 'Xav'; busy = false; }
      });
    });
  }

  /* ------------------------------------------------------- titles */

  /* Lines become masks; words rise through them when the title scrolls in. */
  function splitTitle(el, opts) {
    if (!Split || !el || el.getAttribute('data-split-done')) return null;
    el.setAttribute('data-split-done', '');
    return Split.create(el, {
      type: 'lines, words',
      mask: 'lines',
      linesClass: 'fx-line',
      wordsClass: 'fx-word',
      aria: 'auto',
      autoSplit: true,
      onSplit: function (self) {
        el.style.opacity = '';
        return G.from(self.words, {
          yPercent: 110,
          rotate: 3,
          duration: (opts && opts.duration) || 1.1,
          ease: EASE,
          stagger: 0.06,
          delay: (opts && opts.delay) || 0,
          scrollTrigger: opts && opts.now ? null : { trigger: el, start: 'top 88%', once: true }
        });
      }
    });
  }

  function initTitles() {
    var intro = root.classList.contains('ym-intro');
    /* titles on screen now are split at once; the rest only as they
       come near, so the first second is not spent on text far below */
    var later = [];
    $$('[data-split]:not(.hero__title), .section-head__title, main h1.dynamic-title, #page-tag h1, #page-category h1').forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) splitTitle(el, { now: true, delay: 0.15 });
      else later.push(el);
    });
    if (later.length && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          splitTitle(e.target, { now: true });
        });
      }, { rootMargin: '0px 0px -12% 0px' });
      later.forEach(function (el) {
        /* hidden until split, so it rises instead of flashing */
        el.style.opacity = '0';
        io.observe(el);
      });
    }
    if (!intro) {
      var folio = $('.folio__title');
      if (folio) splitTitle(folio, { now: true, delay: 0.1, duration: 1.2 });
    }
    /* the writeup's own section headings */
    $$('.content > h2').forEach(function (h) {
      G.from(h, { x: -24, opacity: 0, duration: 0.9, ease: EASE, scrollTrigger: { trigger: h, start: 'top 90%', once: true } });
    });
  }

  /* A paragraph that reads itself in as it scrolls past. */
  function initReading() {
    if (!Split) return;
    $$('[data-split-lines]').forEach(function (el) {
      Split.create(el, {
        type: 'words',
        aria: 'auto',
        onSplit: function (self) {
          return G.fromTo(self.words, { opacity: 0.14 }, {
            opacity: 1,
            ease: 'none',
            stagger: 0.08,
            scrollTrigger: { trigger: el, start: 'top 85%', end: 'bottom 55%', scrub: true }
          });
        }
      });
    });
  }

  /* ------------------------------------------------------ reveals */

  function batch(sel, from) {
    var els = $$(sel);
    if (!els.length) return;
    G.set(els, from);
    ST.batch(els, {
      start: 'top 92%',
      once: true,
      onEnter: function (list) {
        G.to(list, { x: 0, y: 0, opacity: 1, scale: 1, rotate: 0, duration: 1, ease: EASE, stagger: 0.08, overwrite: true, clearProps: 'transform' });
      }
    });
  }

  function initReveals() {
    batch('.entry', { y: 36, opacity: 0 });
    batch('.hindex__row', { y: 50, opacity: 0 });
    batch('.rtile', { y: 40, opacity: 0 });
    batch('.relic, .tome, .phase, .machine, .focus-card', { y: 40, opacity: 0 });
    batch('.front-about__facts, .front-about__portrait', { y: 40, opacity: 0 });
    batch('.hrun:not(.is-running) .pcard', { y: 50, opacity: 0 });

    /* The difficulty filter on Writeups (site.js) hides and shows entries,
       which moves the rest of the page. An entry that sat far down when the
       page loaded keeps its reveal trigger at that old spot and would stay
       invisible, so show what the filter leaves visible and let the
       triggers measure the page again. */
    $$('.codex-filter__btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.requestAnimationFrame(function () {
          G.set($$('.entry:not([hidden])'), { opacity: 1, y: 0, clearProps: 'transform' });
          ST.refresh();
        });
      });
    });

    /* pictures inside a writeup */
    var imgs = $$('.content img');
    if (imgs.length && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px' });
      imgs.forEach(function (img) {
        if (img.getBoundingClientRect().top > window.innerHeight) {
          img.classList.add('fx-veil');
          io.observe(img);
        }
      });
    }
  }

  /* (Whoami's terminal has its own script: term.js.) */

  /* -------------------------------------------------------- counters */

  function count(el, delay) {
    var to = parseInt(el.getAttribute('data-count'), 10);
    if (!(to > 0)) return;
    var o = { v: 0 };
    el.textContent = '0';
    G.to(o, {
      v: to,
      duration: 1.6,
      delay: delay || 0,
      ease: 'power3.out',
      onUpdate: function () { el.textContent = Math.round(o.v); }
    });
  }

  /* ------------------------------------------------------------ home */

  function heroIntro(delay) {
    var hero = $('[data-hero]');
    if (!hero) return;
    var tl = G.timeline({ delay: delay });
    var kick = $('.hero__kicker-text', hero);
    var title = $('.hero__title', hero);
    var chars = [];

    if (Split && title) {
      $$('.hero__line', title).forEach(function (line, li) {
        var s = Split.create(line, { type: 'chars', charsClass: 'char', aria: 'none' });
        s.chars.forEach(function (ch, i) { ch.style.setProperty('--ci', i); });
        chars = chars.concat(s.chars);
        line.setAttribute('data-line', li);
      });
      title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
      $$('.hero__line', title).forEach(function (l) { l.setAttribute('aria-hidden', 'true'); });
    }

    G.set([$('.hero__kicker', hero), title], { opacity: 1 });
    if (chars.length) {
      G.set(chars, { yPercent: 120, rotate: 12, opacity: 0 });
      /* masks top and bottom only, so a long word may run past the column */
      $$('.hero__line', title).forEach(function (l) { l.style.overflow = 'visible clip'; l.style.overflowClipMargin = '0.12em'; });
      tl.to(chars, { yPercent: 0, rotate: 0, opacity: 1, duration: 1.25, ease: 'expo.out', stagger: 0.028 }, 0.15);
    }
    if (kick && Scramble) {
      var text = kick.textContent;
      kick.textContent = '';
      tl.to(kick, { duration: 1.3, scrambleText: { text: text, chars: GLYPHS, speed: 0.45 } }, 0);
    }
    var rise = $$('[data-rise]', hero);
    G.set(rise, { y: 30, opacity: 0 });
    tl.to(rise, { y: 0, opacity: 1, duration: 1.1, ease: EASE, stagger: 0.1 }, 0.75);
    tl.add(function () { $$('[data-count]', hero).forEach(function (el, i) { count(el, i * 0.08); }); }, 0.9);

    /* as the hero leaves: the words drift up and fade, the sun stays */
    var text2 = $('.hero__text', hero);
    if (text2) {
      G.to(text2, {
        yPercent: -18,
        opacity: 0.15,
        ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom 20%', scrub: true }
      });
    }

    /* the hollow word fills when the pointer is over the title */
    var hollow = $('.hero__line--hollow', hero);
    if (hollow && !fine) {
      tl.add(function () { hollow.classList.add('is-filled'); }, 2.2);
    }
  }

  function initLoader() {
    var loader = $('.loader');
    if (!loader) return 0;
    if (!root.classList.contains('ym-gate-intro')) {
      loader.classList.add('is-gone');
      return 0;
    }
    if (lenis) lenis.stop();
    var mark = $('.loader__mark', loader);
    var num = $('.loader__count b', loader);
    var o = { v: 0 };
    var done = false;
    var tl = G.timeline({
      onComplete: function () { finish(); }
    });
    var finish = function () {
      if (done) return;
      done = true;
      loader.classList.add('is-gone');
      if (lenis) lenis.start();
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
    };
    var skip = function () { tl.progress(1); };
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);

    if (mark && Scramble) {
      var t = mark.textContent;
      tl.to(mark, { duration: 0.9, scrambleText: { text: t, chars: '4N7H4R4X', speed: 0.5 } }, 0);
    }
    tl.to(o, {
      v: 255,
      duration: 1.1,
      ease: 'power2.inOut',
      onUpdate: function () {
        var h = Math.round(o.v).toString(16).toUpperCase();
        num.textContent = h.length < 2 ? '0' + h : h;
      }
    }, 0);
    /* the avatar arrives, the ring around it fills with the count */
    tl.fromTo('.loader__pfp', { scale: 0.7, opacity: 0, filter: 'grayscale(1) brightness(0.4)' }, { scale: 1, opacity: 1, filter: 'grayscale(0) brightness(1)', duration: 0.9, ease: 'expo.out' }, 0);
    tl.to('.loader__arc', { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' }, 0);
    tl.to('.loader__avatar', { scale: 1.06, duration: 0.15, yoyo: true, repeat: 1, ease: 'power2.out' }, 0.9);
    tl.to('.loader__inner', { opacity: 0, y: -20, duration: 0.4, ease: 'power2.in' }, 1);
    tl.to('.loader__panel--top', { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, 1.1);
    tl.to('.loader__panel--bottom', { yPercent: 100, duration: 0.9, ease: 'expo.inOut' }, 1.1);
    /* the whole loader lasts 2 seconds (the last tween ends at 1.1 + 0.9);
       the number is when the hero's entrance starts, under the wipe */
    tl.duration(6);
    return 4.05; // 1.35;
  }

  function initMarquee() {
    var m = $('[data-marquee]');
    var track = m && $('.marquee__track', m);
    if (!track) return;
    var loop = G.to(track, { xPercent: -50, duration: 38, ease: 'none', repeat: -1, paused: true });
    /* runs only while on screen; scrolling speeds it up and leans it,
       eased in one ticker function (no tweens made per scroll event) */
    var dir = 1, boost = 0, skew = 0, vel = 0;
    var st = ST.create({
      trigger: m,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: function (self) { if (self.isActive) loop.play(); else loop.pause(); },
      onUpdate: function (self) { vel = self.getVelocity(); }
    });
    G.ticker.add(function () {
      if (!st.isActive) return;
      if (vel) dir = vel > 0 ? 1 : -1;
      var target = Math.min(Math.abs(vel) / 250, 8);
      boost += (target - boost) * 0.1;
      skew += (Math.max(-8, Math.min(8, -vel / 300)) - skew) * 0.12;
      vel *= 0.9;
      if (Math.abs(vel) < 1) vel = 0;
      loop.timeScale(dir * (1 + boost));
      G.set(track, { skewX: skew });
    });
  }

  function initHrun() {
    var sec = $('[data-hrun]');
    if (!sec) return;
    var pin = $('.hrun__pin', sec);
    var track = $('.hrun__track', sec);
    var cards = $$('.pcard', sec);

    /* tilt and light under the pointer, on every screen with a mouse */
    if (fine) {
      cards.forEach(function (card) {
        var rx = G.quickTo(card, 'rotationX', { duration: 0.6, ease: 'power3' });
        var ry = G.quickTo(card, 'rotationY', { duration: 0.6, ease: 'power3' });
        G.set(card, { transformPerspective: 900 });
        card.addEventListener('pointermove', function (e) {
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
          card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
          ry((px - 0.5) * 10);
          rx((0.5 - py) * 8);
        });
        card.addEventListener('pointerleave', function () { rx(0); ry(0); });
      });
    }

    var mm = G.matchMedia();
    mm.add('(min-width: 1000px)', function () {
      sec.classList.add('is-running');
      var pad = function () {
        var cs = getComputedStyle(pin);
        return parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      };
      var dist = function () {
        return Math.max(0, track.scrollWidth - (pin.clientWidth - pad()));
      };
      var tween = G.to(track, {
        x: function () { return -dist(); },
        ease: 'none',
        scrollTrigger: {
          trigger: sec,
          pin: pin,
          start: 'top top',
          end: function () { return '+=' + dist(); },
          scrub: 0.8,
          invalidateOnRefresh: true
        }
      });
      G.from(cards, {
        y: 80, opacity: 0, rotate: 2, duration: 1, ease: EASE, stagger: 0.07,
        scrollTrigger: { trigger: sec, start: 'top 70%', once: true }
      });
      return function () {
        sec.classList.remove('is-running');
        tween.scrollTrigger && tween.scrollTrigger.kill();
        tween.kill();
        G.set(track, { clearProps: 'transform' });
      };
    });
  }

  function initCounts() {
    $$('.rtile__count[data-count]').forEach(function (el) {
      ST.create({ trigger: el, start: 'top 92%', once: true, onEnter: function () { count(el, 0); } });
    });
  }

  /* ------------------------------------------------------- outro */

  function initOutro() {
    var o = $('[data-outro]');
    var mark = o && $('.outro__mark', o);
    if (!mark) return;
    var st = { f: 0 };
    G.to(st, {
      f: 100,
      ease: 'none',
      scrollTrigger: { trigger: o, start: 'top bottom', end: 'bottom bottom', scrub: 0.5 },
      onUpdate: function () {
        o.style.setProperty('--fill', st.f.toFixed(1) + '%');
        o.style.setProperty('--done', st.f > 99 ? 1 : 0);
      }
    });
    G.from(mark, { yPercent: 40, opacity: 0, duration: 1.2, ease: EASE, scrollTrigger: { trigger: o, start: 'top 95%', once: true } });

    /* the ink clip inside the letters, fetched only as the footer nears */
    var src = o.getAttribute('data-film');
    if (!src || !window.IntersectionObserver) return;
    var video = null;
    new IntersectionObserver(function (es) {
      var near = es[0].isIntersecting;
      if (near && !video) {
        var film = doc.createElement('div');
        film.className = 'outro__film';
        video = doc.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('poster', o.getAttribute('data-film-poster') || '');
        video.src = src;
        var knock = doc.createElement('span');
        knock.className = 'outro__knock ym-wordmark';
        knock.setAttribute('translate', 'no');
        knock.textContent = mark.textContent;
        film.appendChild(video);
        film.appendChild(knock);
        o.appendChild(film);
        o.classList.add('has-film');
      }
      if (video) {
        if (near) video.play().catch(function () {});
        else video.pause();
      }
    }, { rootMargin: '300px 0px' }).observe(o);
  }

  /* ------------------------------------------------ section plate */

  /* The ink plate behind Writeups, Projects, Resources and Pentest
     arrives large and settles (it then stays for the whole page, dimmed
     by CSS as you scroll). */
  function initSectionPlate() {
    var sp = $('.section-plate');
    if (!sp) return;
    G.fromTo(sp, { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 1.8, ease: 'expo.out', delay: 0.1 });
  }

  /* ---------------------------------------------------------- go */

  /* Everything the motion layer animates gets its starting state here,
     in the same task that marks the page ready, so nothing flashes. */
  var after = initLoader();
  heroIntro(after ? after : 0.1);
  root.classList.add('ym-motion-ready');

  /* pointer niceties wait until the page is idle */
  var idle = window.requestIdleCallback || function (fn) { return window.setTimeout(fn, 400); };
  idle(function () {
    initCursor();
    initMagnetic();
    initNavScramble();
    initXavSig();
  }, { timeout: 1200 });
  initTitles();
  initReading();
  initReveals();
  initMarquee();
  initHrun();
  initCounts();
  initSectionPlate();
  initOutro();

  /* layout settles as fonts and pictures arrive */
  var refresh = function () { ST.refresh(); };
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(refresh);
  window.addEventListener('load', refresh);
})();

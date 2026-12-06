/**
 * Translation for a static archive.
 *
 *   Interface  — language picker (<dialog>), status ribbon, persistence.
 *   Guard      — code, commands, addresses, flags and identifiers are
 *                marked translate="no" before any provider sees the page.
 *   Providers  — interchangeable engines selected in _data/translation.yml:
 *                  google    Google Website Translator element (keyless,
 *                            loaded only after a visitor picks a language)
 *                  endpoint  any LibreTranslate-compatible API you host
 *
 * A provider implements:
 *   name                     display name for attribution
 *   languages() -> Promise<[{code, english}]>
 *   translate(code) -> Promise   (rejects with Error{kind})
 *   restore() -> Promise
 *
 * The page always works without this file; the language button stays
 * hidden unless the script runs.
 */
(function () {
  'use strict';

  var cfgNode = document.getElementById('ym-config');
  if (!cfgNode || !window.Promise || !window.fetch || !document.querySelector) return;
  var cfg;
  try { cfg = JSON.parse(cfgNode.textContent); } catch (e) { return; }

  /* A copy already served through Google's proxy translates itself. */
  if (/\.translate\.goog$/.test(location.hostname)) return;

  var SOURCE = String(cfg.source || 'en');
  var KEY = 'ym-lang';
  var root = document.documentElement;
  var RTL = /^(ar|iw|he|fa|fa-AF|ur|ps|sd|ug|yi|dv|ckb|pa-Arab|ms-Arab)$/;

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* storage blocked: preference lasts for this page only */ }
    return null;
  }

  function failure(kind, cause) {
    var e = new Error(kind);
    e.kind = kind;
    e.cause = cause;
    return e;
  }

  /* Resolve when test() returns something truthy, or reject after ms. */
  function waitFor(test, ms) {
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      (function poll() {
        var v;
        try { v = test(); } catch (e) { v = null; }
        if (v) { resolve(v); return; }
        if (Date.now() - start > ms) { reject(failure('timeout')); return; }
        window.setTimeout(poll, 120);
      })();
    });
  }

  /* Resolve once the DOM has been quiet for `quiet` ms (or after `max`). */
  function settle(quiet, max) {
    return new Promise(function (resolve) {
      var timer = 0;
      var done = function () { obs.disconnect(); window.clearTimeout(cap); resolve(); };
      var obs = new MutationObserver(function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(done, quiet);
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true });
      timer = window.setTimeout(done, quiet);
      var cap = window.setTimeout(done, max);
    });
  }

  /* ------------------------------------------------------ names */

  var CLDR = { iw: 'he', jw: 'jv', 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', 'pt': 'pt-BR', 'mni-Mtei': 'mni', 'ndc-ZW': 'ndc' };

  /* The language's name in itself, when the browser genuinely knows it. */
  function nativeName(code) {
    var tag = CLDR[code] || code;
    try {
      var dn = new Intl.DisplayNames([tag], { type: 'language', fallback: 'none' });
      var resolved = dn.resolvedOptions().locale.split('-')[0];
      if (resolved !== tag.split('-')[0]) return '';
      var name = dn.of(tag);
      return name ? name.charAt(0).toLocaleUpperCase(tag) + name.slice(1) : '';
    } catch (e) {
      return '';
    }
  }

  function fold(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  /* ------------------------------------------------------ guard */

  var PROTECT = [
    'pre', 'code', 'kbd', 'samp', 'var', 'svg', 'script', 'style', 'noscript',
    '.highlight', '.code-header', '.post-tag', '.footer-prompt', '.ym-mark',
    '.ym-lang__list', '.ym-ctl__code', '#search-results', '[translate="no"]', '.notranslate'
  ].join(',');

  /* Technical tokens that must survive translation verbatim. */
  var TOKEN_PARTS = [
    '0x[0-9a-fA-F]+',                                   /* hex values and addresses */
    '\\b(?:\\d{1,3}\\.){3}\\d{1,3}(?::\\d{1,5})?\\b',   /* IPv4[:port] */
    '%\\d*\\$?(?:hh|h|ll|l)?[a-zA-Z]\\b',               /* format specifiers */
    '\\b[A-Za-z0-9_]+\\{[^\\s{}]{1,160}\\}',            /* flags: CM{...} */
    '(?:\\.{1,2})?\\/(?:[\\w.\\-]+\\/?)+',               /* paths: /bin/sh, ./exploit */
    '\\b\\w*_\\w+\\b',                                  /* snake_case identifiers */
    '\\bCVE-\\d{4}-\\d{4,}\\b'
  ];

  /* Names and terms listed under `keep` in _data/translation.yml (and in a
     post's own `keep:` front matter) stay exactly as written: the handle,
     event and tool names, exploitation vocabulary. Longest first, so
     "House of Force" wins over "Force". Matching ignores case, except for
     terms written in capitals (GOT, NX, PIE), so the word "got" is safe. */
  function keepPattern(list) {
    var terms = (list || []).map(function (t) { return String(t).trim(); })
      .filter(function (t) { return t.length > 1; })
      .sort(function (a, b) { return b.length - a.length; })
      .map(function (t) {
        var loose = t !== t.toUpperCase() || /\d/.test(t);
        var body = t.split(/\s+/).map(function (w) {
          var e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return loose ? e.replace(/[A-Za-z]/g, function (c) { return '[' + c.toLowerCase() + c.toUpperCase() + ']'; }) : e;
        }).join('\\s+');
        return '\\b' + body + '\\b';
      });
    return terms.join('|');
  }

  var TOKEN = new RegExp(TOKEN_PARTS.concat(keepPattern(cfg.keep) || []).filter(Boolean).join('|'), 'g');

  var guarded = false;

  function guard() {
    if (guarded) return;
    guarded = true;

    Array.prototype.forEach.call(document.querySelectorAll(
      'pre, code, kbd, samp, .highlight, .code-header, .post-tag, .footer-prompt, .ym-mark, .ym-lang__list'
    ), function (el) {
      el.classList.add('notranslate');
      el.setAttribute('translate', 'no');
    });

    /* The whole page body, the footer and the phone menu: the handle and
       the keep list apply everywhere, not only inside writeups. Scopes that
       sit inside another scope are skipped so no text is walked twice. */
    var scopes = Array.prototype.filter.call(
      document.querySelectorAll('main, .ym-footer, #sidebar, .content, .entry__excerpt, .folio__title, .post-desc, .entry__title'),
      function (el, i, all) {
        return !Array.prototype.some.call(all, function (o) { return o !== el && o.contains(el); });
      }
    );
    Array.prototype.forEach.call(scopes, function (scope) {
      var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          if (!n.nodeValue || n.nodeValue.length < 3) return NodeFilter.FILTER_REJECT;
          var p = n.parentElement;
          return p && !p.closest(PROTECT) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      });
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        var text = node.nodeValue;
        TOKEN.lastIndex = 0;
        if (!TOKEN.test(text)) return;
        TOKEN.lastIndex = 0;
        var frag = document.createDocumentFragment();
        var last = 0;
        var m;
        while ((m = TOKEN.exec(text))) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          var span = document.createElement('span');
          span.className = 'notranslate';
          span.setAttribute('translate', 'no');
          span.textContent = m[0];
          frag.appendChild(span);
          last = m.index + m[0].length;
          if (m[0].length === 0) TOKEN.lastIndex++;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    });
  }

  /* --------------------------------------------- provider: google */

  function googleProvider() {
    var loading = null;
    var languagesPromise = null;

    function load() {
      if (loading) return loading;
      loading = new Promise(function (resolve, reject) {
        var host = document.getElementById('ym-gt');
        if (!host) {
          host = document.createElement('div');
          host.id = 'ym-gt';
          host.className = 'notranslate';
          host.setAttribute('aria-hidden', 'true');
          document.body.appendChild(host);
        }
        var timer = window.setTimeout(function () { reject(failure('unreachable')); }, 15000);
        window.__ymGoogleTranslateInit = function () {
          try {
            /* global google */
            new google.translate.TranslateElement({ pageLanguage: SOURCE, autoDisplay: false }, 'ym-gt');
          } catch (e) {
            window.clearTimeout(timer);
            reject(failure('unreachable', e));
            return;
          }
          waitFor(function () {
            var sel = host.querySelector('select.goog-te-combo');
            return sel && sel.options.length > 1 ? sel : null;
          }, 10000).then(function (sel) {
            window.clearTimeout(timer);
            resolve(sel);
          }, function (e) {
            window.clearTimeout(timer);
            reject(failure('unreachable', e));
          });
        };
        var s = document.createElement('script');
        s.src = 'https://translate.google.com/translate_a/element.js?cb=__ymGoogleTranslateInit&hl=en';
        s.async = true;
        s.onerror = function () { window.clearTimeout(timer); reject(failure('unreachable')); };
        document.head.appendChild(s);
      });
      loading.catch(function () { loading = null; });
      return loading;
    }

    function translatedClass() {
      return /\btranslated-(ltr|rtl)\b/.test(root.className);
    }

    function clearCookie() {
      var expire = '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      var host = location.hostname;
      document.cookie = 'googtrans' + expire;
      document.cookie = 'googtrans' + expire + '; domain=' + host;
      document.cookie = 'googtrans' + expire + '; domain=.' + host;
    }

    return {
      name: 'Google Translate',
      languages: function () {
        if (!languagesPromise) {
          languagesPromise = fetch(cfg.languages, { credentials: 'same-origin' })
            .then(function (r) { if (!r.ok) throw failure('unreachable'); return r.json(); })
            .then(function (map) {
              return Object.keys(map).map(function (code) { return { code: code, english: map[code] }; });
            });
          languagesPromise.catch(function () { languagesPromise = null; });
        }
        return languagesPromise;
      },
      translate: function (code) {
        return load().then(function (combo) {
          var offered = Array.prototype.some.call(combo.options, function (o) { return o.value === code; });
          if (!offered) throw failure('unsupported');
          if (combo.value === code && translatedClass()) return null;
          combo.value = code;
          combo.dispatchEvent(new Event('change'));
          return waitFor(translatedClass, 15000)
            .then(function () { return settle(700, 9000); })
            .catch(function () { throw failure('stalled'); });
        });
      },
      restore: function () {
        clearCookie();
        if (!translatedClass()) return Promise.resolve();
        var frame = document.querySelector('iframe[id$=".container"]');
        try {
          var btn = frame && frame.contentDocument && frame.contentDocument.querySelector('[id$=".restore"]');
          if (btn) btn.click();
        } catch (e) { /* cross-origin frame: fall through to reload */ }
        var combo = document.querySelector('#ym-gt select.goog-te-combo');
        if (combo) combo.value = '';
        return waitFor(function () { return !translatedClass(); }, 3000).catch(function () {
          /* Last resort: reload in place, keeping the reading position. */
          try { sessionStorage.setItem('ym-scroll', String(window.scrollY)); } catch (e) { /* ignore */ }
          location.reload();
          return new Promise(function () {});
        });
      }
    };
  }

  /* ------------------------------------------- provider: endpoint */

  function endpointProvider(base) {
    base = String(base).replace(/\/+$/, '');
    var originals = [];
    var LIMIT_CHARS = 4500;
    var LIMIT_ITEMS = 60;
    var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];

    function hash(s) {
      var h = 5381;
      for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36) + ':' + s.length;
    }

    function cacheLoad(code) {
      try { return JSON.parse(localStorage.getItem('ym-tc:' + code) || '{}'); } catch (e) { return {}; }
    }
    function cacheSave(code, map) {
      try {
        var raw = JSON.stringify(map);
        if (raw.length > 1500000) raw = '{}';
        localStorage.setItem('ym-tc:' + code, raw);
      } catch (e) { /* quota: run uncached */ }
    }

    function collect() {
      var items = [];
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          if (!/[A-Za-zÀ-ɏ]/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
          var p = n.parentElement;
          if (!p || p.closest(PROTECT) || p.closest('.ym-ribbon, #ym-gt, dialog:not([open])')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      while (walker.nextNode()) {
        var n = walker.currentNode;
        var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.nodeValue);
        items.push({ node: n, attr: null, lead: m[1], text: m[2], trail: m[3], original: n.nodeValue });
      }
      Array.prototype.forEach.call(document.querySelectorAll('[title], [aria-label], [placeholder], img[alt]'), function (el) {
        if (el.closest(PROTECT) || el.closest('.ym-ribbon')) return;
        ATTRS.forEach(function (a) {
          var v = el.getAttribute(a);
          if (v && /[A-Za-z]/.test(v)) items.push({ node: el, attr: a, lead: '', text: v, trail: '', original: v });
        });
      });
      return items;
    }

    function post(batch, code) {
      return fetch(base + '/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: batch, source: SOURCE, target: code, format: 'text' })
      }).then(function (r) {
        if (r.status === 400 || r.status === 422) throw failure('unsupported');
        if (r.status === 429) throw failure('busy');
        if (!r.ok) throw failure('unreachable');
        return r.json();
      }).then(function (data) {
        var out = data && data.translatedText;
        if (!Array.isArray(out) || out.length !== batch.length) throw failure('stalled');
        return out;
      });
    }

    function apply(items, map) {
      items.forEach(function (it) {
        var t = map[hash(it.text)];
        if (t == null) return;
        if (it.attr) it.node.setAttribute(it.attr, t);
        else it.node.nodeValue = it.lead + t + it.trail;
      });
    }

    function restore() {
      originals.forEach(function (it) {
        if (it.attr) it.node.setAttribute(it.attr, it.original);
        else it.node.nodeValue = it.original;
      });
      originals = [];
      root.setAttribute('lang', SOURCE);
      Array.prototype.forEach.call(document.querySelectorAll('[data-ym-dir]'), function (el) {
        el.removeAttribute('dir');
        el.removeAttribute('data-ym-dir');
      });
      return Promise.resolve();
    }

    return {
      name: 'the configured translation service',
      languages: function () {
        return fetch(base + '/languages').then(function (r) {
          if (!r.ok) throw failure('unreachable');
          return r.json();
        }).then(function (list) {
          return list.filter(function (l) { return l.code !== SOURCE; }).map(function (l) {
            return { code: l.code, english: l.name || l.code };
          });
        });
      },
      translate: function (code) {
        return restore().then(function () {
          var items = collect();
          originals = items.slice();
          var map = cacheLoad(code);
          var todo = [];
          var seen = {};
          items.forEach(function (it) {
            var h = hash(it.text);
            if (map[h] == null && !seen[h]) { seen[h] = true; todo.push(it.text); }
          });
          var batches = [];
          var cur = [];
          var size = 0;
          todo.forEach(function (t) {
            if (cur.length && (size + t.length > LIMIT_CHARS || cur.length >= LIMIT_ITEMS)) {
              batches.push(cur); cur = []; size = 0;
            }
            cur.push(t); size += t.length;
          });
          if (cur.length) batches.push(cur);

          var chain = Promise.resolve();
          batches.forEach(function (batch) {
            chain = chain.then(function () {
              return post(batch, code).then(function (out) {
                batch.forEach(function (t, i) { map[hash(t)] = out[i]; });
              });
            });
          });
          return chain.then(function () {
            cacheSave(code, map);
            apply(items, map);
            root.setAttribute('lang', code);
            if (RTL.test(code)) {
              Array.prototype.forEach.call(document.querySelectorAll('.content, .folio__head, .entry__body'), function (el) {
                el.setAttribute('dir', 'rtl');
                el.setAttribute('data-ym-dir', '');
              });
            }
          }, function (e) {
            return restore().then(function () { throw e.kind ? e : failure('unreachable', e); });
          });
        });
      },
      restore: restore
    };
  }

  /* ----------------------------------------------------- interface */

  var provider = cfg.provider === 'endpoint' && cfg.endpoint
    ? endpointProvider(cfg.endpoint)
    : googleProvider();

  var ui = {
    btn: document.getElementById('ym-lang-btn'),
    dialog: document.getElementById('ym-lang-dialog'),
    list: document.getElementById('ym-lang-list'),
    filter: document.getElementById('ym-lang-filter'),
    note: document.getElementById('ym-lang-note'),
    foot: document.getElementById('ym-lang-foot'),
    ribbon: null
  };
  if (!ui.btn || !ui.dialog || typeof ui.dialog.showModal !== 'function') return;

  var state = { current: SOURCE, english: {}, busy: false, built: false };

  function labelFor(code) {
    if (code === SOURCE) return nativeName(SOURCE) || SOURCE;
    return nativeName(code) || state.english[code] || code;
  }

  function proxyUrl(code) {
    if (cfg.fallback !== 'translate.goog') return null;
    var h = location.hostname;
    if (!h || /^(localhost|127\.|\[?::1\]?$)/.test(h) || /\.(localhost|test)$/.test(h)) return null;
    var host = h.replace(/-/g, '--').replace(/\./g, '-') + '.translate.goog';
    var q = location.search ? location.search.slice(1) + '&' : '';
    return 'https://' + host + location.pathname + '?' + q +
      '_x_tr_sl=' + encodeURIComponent(SOURCE) + '&_x_tr_tl=' + encodeURIComponent(code) +
      '&_x_tr_hl=' + encodeURIComponent(code) + location.hash;
  }

  /* ---- ribbon */

  function ribbon() {
    if (ui.ribbon) return ui.ribbon;
    var el = document.createElement('div');
    el.className = 'ym-ribbon';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    document.body.appendChild(el);
    ui.ribbon = el;
    return el;
  }

  function button(text, onClick, extra) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ym-ribbon__btn' + (extra ? ' ' + extra : '');
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  function englishName(code) {
    return state.english[code] || labelFor(code);
  }

  function langSpan(code) {
    var s = document.createElement('span');
    s.className = 'notranslate ym-ribbon__lang';
    s.setAttribute('translate', 'no');
    s.setAttribute('lang', code);
    s.textContent = labelFor(code);
    return s;
  }

  /* kind: loading | done | error | unsupported | hidden */
  function show(kind, code, opts) {
    opts = opts || {};
    var el = ribbon();
    el.className = 'ym-ribbon ym-ribbon--' + kind + (opts.compact ? ' is-compact' : '');
    el.textContent = '';
    if (kind === 'hidden') { el.hidden = true; return; }
    el.hidden = false;

    var text = document.createElement('p');
    text.className = 'ym-ribbon__text';
    var actions = document.createElement('div');
    actions.className = 'ym-ribbon__actions';

    if (kind === 'loading') {
      text.textContent = 'Translating into ' + englishName(code) + '…';
      actions.appendChild(button('Cancel', function () { choose(SOURCE); }));
    } else if (kind === 'done') {
      /* One plain sentence: the provider translates it whole (a protected
         span inside it makes Google drop the spaces around it). */
      text.textContent = 'Translated into ' + englishName(code) + ' by ' + provider.name +
        '. Code and commands are left as written.';
      actions.appendChild(button('Show original', function () { choose(SOURCE); }, 'is-primary'));
      actions.appendChild(button('Change language', openPicker));
      var hide = button('', function () { el.classList.add('is-compact'); }, 'ym-ribbon__fold');
      hide.setAttribute('aria-label', 'Fold this notice');
      actions.appendChild(hide);
      var pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'ym-ribbon__pill';
      pill.setAttribute('aria-label', 'Translated into ' + (state.english[code] || code) + '. Show options');
      pill.innerHTML = '<span class="ym-ribbon__dot" aria-hidden="true"></span>';
      pill.appendChild(langSpan(code));
      pill.addEventListener('click', function () { el.classList.remove('is-compact'); });
      el.appendChild(pill);
    } else if (kind === 'error' || kind === 'unsupported') {
      var lang = labelFor(code);
      text.textContent = kind === 'unsupported'
        ? provider.name + ' no longer offers ' + lang + '. The page stays in its original language.'
        : (opts.reason === 'busy'
          ? provider.name + ' is limiting requests right now. The page stays in its original language.'
          : 'Could not reach ' + provider.name + ' (it may be blocked by a privacy extension or network). The page stays in its original language.');
      if (kind === 'error') actions.appendChild(button('Try again', function () { choose(code); }, 'is-primary'));
      var proxy = proxyUrl(code);
      if (proxy) {
        var a = document.createElement('a');
        a.className = 'ym-ribbon__btn';
        a.href = proxy;
        a.rel = 'noopener';
        a.textContent = 'Open a translated copy';
        actions.appendChild(a);
      }
      actions.appendChild(button('Choose another language', openPicker));
      actions.appendChild(button('Dismiss', function () { show('hidden'); }));
    }
    el.appendChild(text);
    el.appendChild(actions);
  }

  /* ---- button */

  function syncButton() {
    var code = state.current;
    var translated = code !== SOURCE;
    var tag = ui.btn.querySelector('.ym-ctl__code');
    if (tag) tag.textContent = code.split('-')[0].toUpperCase();
    ui.btn.classList.toggle('is-translated', translated);
    ui.btn.setAttribute('aria-label', translated
      ? 'Language: ' + (state.english[code] || code) + ' (translated). Choose a language'
      : 'Language: original. Choose a language');
  }

  /* ---- picker */

  function item(code, primary, secondary, current) {
    var li = document.createElement('li');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ym-lang__item';
    b.setAttribute('data-code', code);
    b.setAttribute('data-search', fold(primary + ' ' + secondary + ' ' + code));
    if (current) b.setAttribute('aria-current', 'true');
    var p = document.createElement('span');
    p.className = 'ym-lang__native';
    p.setAttribute('lang', code === SOURCE ? SOURCE : (CLDR[code] || code));
    p.textContent = primary;
    var s = document.createElement('span');
    s.className = 'ym-lang__english';
    s.textContent = secondary;
    b.appendChild(p);
    b.appendChild(s);
    li.appendChild(b);
    return li;
  }

  function build() {
    if (state.built) return Promise.resolve();
    ui.note.textContent = 'Loading languages…';
    return provider.languages().then(function (langs) {
      langs.forEach(function (l) { state.english[l.code] = l.english; });
      langs.sort(function (a, b) { return a.english.localeCompare(b.english, 'en'); });
      var frag = document.createDocumentFragment();
      frag.appendChild(item(SOURCE, nativeName(SOURCE) || 'English', 'Original', state.current === SOURCE));
      langs.forEach(function (l) {
        var n = nativeName(l.code);
        var primary = n || l.english;
        var secondary = n && fold(n) !== fold(l.english) ? l.english : l.code;
        frag.appendChild(item(l.code, primary, secondary, state.current === l.code));
      });
      ui.list.textContent = '';
      ui.list.appendChild(frag);
      ui.note.textContent = langs.length + ' languages, translated by ' + provider.name +
        ' in your browser when you choose one. Code, commands and addresses stay as written.';
      ui.foot.textContent = 'Your choice is remembered on this device. Choose “Original” to return to the text as written.';
      state.built = true;
    }, function () {
      ui.note.textContent = 'The list of languages could not be loaded. Check your connection and open this again.';
    });
  }

  function visibleItems() {
    return Array.prototype.filter.call(ui.list.querySelectorAll('.ym-lang__item'), function (b) {
      return !b.parentElement.hidden;
    });
  }

  function openPicker() {
    if (ui.dialog.open) return;
    ui.filter.value = '';
    Array.prototype.forEach.call(ui.list.children, function (li) { li.hidden = false; });
    ui.dialog.showModal();
    build().then(function () {
      Array.prototype.forEach.call(ui.list.querySelectorAll('.ym-lang__item'), function (b) {
        if (b.getAttribute('data-code') === state.current) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
      var cur = ui.list.querySelector('[aria-current="true"]');
      if (cur) cur.scrollIntoView({ block: 'center' });
      ui.filter.focus();
    });
  }

  ui.filter.addEventListener('input', function () {
    var q = fold(ui.filter.value.trim());
    Array.prototype.forEach.call(ui.list.querySelectorAll('.ym-lang__item'), function (b) {
      b.parentElement.hidden = q !== '' && b.getAttribute('data-search').indexOf(q) === -1;
    });
  });

  ui.dialog.addEventListener('keydown', function (e) {
    var items = visibleItems();
    if (!items.length) return;
    var i = items.indexOf(document.activeElement);
    var next = null;
    if (e.key === 'ArrowDown') next = items[Math.min(i + 1, items.length - 1)] || items[0];
    else if (e.key === 'ArrowUp') next = i <= 0 ? ui.filter : items[i - 1];
    else if ((e.key === 'Home' || e.key === 'End') && i !== -1) next = e.key === 'Home' ? items[0] : items[items.length - 1];
    else if (e.key === 'Enter' && document.activeElement === ui.filter) {
      /* Enter in the filter picks the first match. preventDefault stops the
         same keypress from "clicking" the language button once focus
         returns to it, which would open the picker again. */
      e.preventDefault();
      items[0].click();
      return;
    }
    if (next) { e.preventDefault(); next.focus(); }
  });

  ui.list.addEventListener('click', function (e) {
    var b = e.target.closest('.ym-lang__item');
    if (!b) return;
    ui.dialog.close();
    choose(b.getAttribute('data-code'));
  });

  /* Click on the backdrop closes the picker. */
  ui.dialog.addEventListener('click', function (e) {
    if (e.target === ui.dialog) ui.dialog.close();
  });

  ui.btn.addEventListener('click', openPicker);

  /* ---- the one entry point */

  function choose(code, auto) {
    if (state.busy) return;
    if (code === SOURCE) {
      store(KEY, null);
      root.classList.remove('ym-translating');
      if (state.current === SOURCE) { show('hidden'); return; }
      state.busy = true;
      provider.restore().then(function () {
        state.current = SOURCE;
        state.busy = false;
        syncButton();
        show('hidden');
      });
      return;
    }

    state.busy = true;
    store(KEY, code);
    root.classList.add('ym-translating');
    var englishReady = state.english[code] ? Promise.resolve() : provider.languages().then(function (langs) {
      langs.forEach(function (l) { state.english[l.code] = l.english; });
    }, function () {});
    englishReady.then(function () {
      show('loading', code, { compact: !!auto });
      guard();
      return provider.translate(code);
    }).then(function () {
      state.current = code;
      state.busy = false;
      root.classList.remove('ym-translating');
      syncButton();
      show('done', code, { compact: !!auto });
      if (!auto) {
        window.setTimeout(function () {
          if (ui.ribbon && !ui.ribbon.matches(':hover, :focus-within')) ui.ribbon.classList.add('is-compact');
        }, 6000);
      }
    }, function (e) {
      state.busy = false;
      root.classList.remove('ym-translating');
      var kind = e && e.kind === 'unsupported' ? 'unsupported' : 'error';
      if (kind === 'unsupported') store(KEY, null);
      state.current = SOURCE;
      syncButton();
      show(kind, code, { reason: e && e.kind });
    });
  }

  /* ---- start */

  ui.btn.hidden = false;
  syncButton();

  try {
    var y = sessionStorage.getItem('ym-scroll');
    if (y !== null) {
      sessionStorage.removeItem('ym-scroll');
      window.addEventListener('load', function () { window.scrollTo(0, parseInt(y, 10) || 0); });
    }
  } catch (e) { /* ignore */ }

  var saved = store(KEY);
  if (saved && saved !== SOURCE) {
    var begin = function () { choose(saved, true); };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin);
  }
})();

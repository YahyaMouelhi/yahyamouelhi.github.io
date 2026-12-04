/* =============================================================
 * term.js: the Whoami terminal (_tabs/whoami.md)
 *
 * The page's HTML already holds the whole session (about, skills,
 * links, discord), so it reads fine without this file. With it:
 *   - the session is typed out on arrival (instantly when motion is
 *     unwelcome; any key or click finishes it at once);
 *   - a live prompt follows, with history (up/down), tab completion,
 *     one-tap command buttons and a few extra commands.
 * Outputs are reused from the page's [data-out] blocks, so the content
 * lives in one place.
 * ============================================================= */
(function () {
  'use strict';

  var doc = document;
  var term = doc.querySelector('[data-term]');
  if (!term) return;

  var screen = term.querySelector('[data-term-screen]');
  var log = term.querySelector('[data-term-log]');
  var form = term.querySelector('[data-term-form]');
  var input = term.querySelector('#wt-input');
  var keys = term.querySelector('[data-term-keys]');
  var PS = 'root@4n7h4r4x:~#';

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the outputs printed by the page, kept as templates */
  var outs = {};
  Array.prototype.forEach.call(log.querySelectorAll('[data-out]'), function (el) {
    outs[el.getAttribute('data-out')] = el.cloneNode(true);
  });

  var esc = function (s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  var toBottom = function () { screen.scrollTop = screen.scrollHeight; };

  /* ---------------------------------------------------- commands */

  var full = {
    about: 'readelf -s libc.so.6 | grep "4n7h4r4x"',
    skills: './skills --level',
    links: 'ls -l ~/links',
    discord: 'discord --whoami'
  };

  var text = function (html) {
    var pre = doc.createElement('pre');
    pre.className = 'wt-out';
    pre.innerHTML = html;
    return pre;
  };

  var started = Date.now();

  /* ---- the flag: a small puzzle ----------------------------------
     flag.txt starts with no permission bits at all. chmod works on it
     (octal or symbolic; +X does nothing on a file with no x bit, like
     the real one), ls -l shows the bits, and once the owner can read
     it, cat prints base64 that decodes to the flag. */
  var FLAG = '4N7H4R4X{r34d_th3_m4n_p4g3s_th3n_th3_wr1t3ups}';
  var FLAG64 = window.btoa(FLAG);
  var perm = [false, false, false, false, false, false, false, false, false];
  var FILES = ['flag.txt', 'skills', 'libc.so.6', 'links'];

  var permStr = function () {
    var c = 'rwxrwxrwx';
    return '-' + perm.map(function (on, i) { return on ? c[i] : '-'; }).join('');
  };
  var canRead = function () { return perm[0]; };
  var denied = function (what) {
    return text('<span class="wt-err">' + esc(what) + ': flag.txt: Permission denied</span>');
  };

  var chmod = function (line) {
    var args = line.split(' ').slice(1).filter(function (a) { return a.charAt(0) !== '-' || /^-[rwxX]+$/.test(a); });
    if (args.length < 2) return text('<span class="wt-err">chmod: missing operand</span>\n<span class="wt-d">Try \'chmod --help\' for more information.</span>');
    var mode = args[0];
    var file = args[args.length - 1].replace(/^\.\//, '');
    if (FILES.indexOf(file) < 0) return text('<span class="wt-err">chmod: cannot access \'' + esc(file) + '\': No such file or directory</span>');
    if (file !== 'flag.txt') return null;
    if (/^[0-7]{3,4}$/.test(mode)) {
      var o = mode.slice(-3);
      for (var d = 0; d < 3; d++) {
        var v = parseInt(o.charAt(d), 10);
        perm[d * 3] = !!(v & 4); perm[d * 3 + 1] = !!(v & 2); perm[d * 3 + 2] = !!(v & 1);
      }
      return null;
    }
    var parts = mode.split(',');
    for (var p = 0; p < parts.length; p++) {
      var m = /^([ugoa]*)([+\-=])([rwxX]*)$/.exec(parts[p]);
      if (!m) return text('<span class="wt-err">chmod: invalid mode: \'' + esc(mode) + '\'</span>');
      var who = m[1] || 'a';
      if (who.indexOf('a') >= 0) who = 'ugo';
      var hasX = perm[2] || perm[5] || perm[8];
      ['u', 'g', 'o'].forEach(function (w, wi) {
        if (who.indexOf(w) < 0) return;
        var bits = [m[3].indexOf('r') >= 0, m[3].indexOf('w') >= 0, m[3].indexOf('x') >= 0 || (m[3].indexOf('X') >= 0 && hasX)];
        for (var b = 0; b < 3; b++) {
          var k = wi * 3 + b;
          if (m[2] === '+') { if (bits[b]) perm[k] = true; }
          else if (m[2] === '-') { if (bits[b]) perm[k] = false; }
          else perm[k] = bits[b];
        }
      });
    }
    return null;
  };

  var lsLong = function () {
    return text(
      '<span class="wt-d">total 16</span>\n' +
      'drwxr-xr-x 2 root root 4096 Dec  3 13:37 <span class="wt-l">links</span>\n' +
      '-rwxr-xr-x 1 root root 2.2M Dec  3 13:37 <span class="wt-k">libc.so.6</span>\n' +
      '-rwxr-xr-x 1 root root 1337 Dec  3 13:37 <span class="wt-k">skills</span>\n' +
      '<span class="' + (canRead() ? 'wt-s' : 'wt-err') + '">' + permStr() + '</span> 1 root root   ' + (FLAG64.length + 1) + ' Dec  3 13:37 flag.txt'
    );
  };

  var COMMANDS = {
    help: function () {
      return text(
        '<span class="wt-d">commands:</span>\n' +
        '  <span class="wt-k">about</span>     ' + esc(full.about) + '\n' +
        '  <span class="wt-k">skills</span>    ' + full.skills + '\n' +
        '  <span class="wt-k">links</span>     ' + full.links + '\n' +
        '  <span class="wt-k">discord</span>   ' + full.discord + '\n' +
        '  <span class="wt-k">clear</span>     wipe the screen\n' +
        '<span class="wt-d">a few others are hiding. ls is a good start.</span>'
      );
    },
    about: function () { return outs.about.cloneNode(true); },
    skills: function () { return outs.skills.cloneNode(true); },
    links: function () { return outs.links.cloneNode(true); },
    discord: function () { return outs.discord.cloneNode(true); },
    whoami: function () { return text('4n7h4r4x'); },
    id: function () { return text('uid=0(root) gid=0(root) groups=0(root),1337(ctf)'); },
    ls: function () { return text('<span class="wt-l">links</span>  libc.so.6  <span class="wt-k">skills</span>  flag.txt'); },
    pwd: function () { return text('/root'); },
    date: function () { return text(esc(new Date().toString())); },
    uptime: function () {
      var s = Math.round((Date.now() - started) / 1000);
      return text('up ' + Math.floor(s / 60) + ' min ' + (s % 60) + ' s, 1 user, load average: 0.13, 0.37, 0.00');
    },
    uname: function () { return text('Linux 4n7h4r4x 6.6.6-pwn #1 SMP x86_64 GNU/Linux'); },
    'cat flag.txt': function () {
      if (!canRead()) return text('<span class="wt-err">cat: flag.txt: Permission denied</span>\n<span class="wt-d">hint: ls -l</span>');
      return text('<span class="wt-s">' + FLAG64 + '</span>');
    },
    'base64 -d flag.txt': function () {
      if (!canRead()) return denied('base64');
      return text('<span class="wt-k">' + esc(FLAG) + '</span>\n<span class="wt-d">gg. now go read the writeups.</span>');
    },
    exit: function () { return text('<span class="wt-d">logout</span>\n<span class="wt-d">... no. you live here now.</span>'); },
    'rm -rf /': function () { return text('<span class="wt-err">rm: it is dangerous to operate recursively on \'/\'</span>\n<span class="wt-d">nice try.</span>'); },
    history: function () {
      return text(hist.map(function (h, i) { return '  ' + (i + 1) + '  ' + esc(h); }).join('\n') || ' ');
    }
  };

  /* what a typed line means: the short names, the full commands, a few strays */
  var resolve = function (raw) {
    var line = raw.trim().replace(/\s+/g, ' ');
    var low = line.toLowerCase();
    if (!line) return { skip: true };
    if (low === 'clear' || low === 'cls') return { clear: true };
    if (COMMANDS[low]) return { out: COMMANDS[low] };
    for (var k in full) {
      if (full[k].toLowerCase() === low) return { out: COMMANDS[k] };
    }
    if (/^readelf\b/.test(low) || low === 'whoami.sh' || low === './whoami.sh') return { out: COMMANDS.about };
    if (/^(\.\/)?skills\b/.test(low)) return { out: COMMANDS.skills };
    if (/^ls\b.*links/.test(low) || /^cat\b.*links/.test(low)) return { out: COMMANDS.links };
    if (/^discord\b/.test(low)) return { out: COMMANDS.discord };
    if (/^ls\s+-[a-z]*l/.test(low) && !/links/.test(low)) return { out: lsLong };
    if (/^chmod\b/.test(low)) return { out: function () { return chmod(line); } };
    if (/^(sudo\s+)?(cat\s+(\.\/)?flag\.txt\s*\|\s*base64\s+(-d|--decode)|base64\s+(-d|--decode)\s+(\.\/)?flag\.txt)\s*$/.test(low)) return { out: COMMANDS['base64 -d flag.txt'] };
    if (/^(sudo\s+)?cat\b.*flag/.test(low)) return { out: COMMANDS['cat flag.txt'] };
    if (/^rm\b.*-rf?\s*\//.test(low) || /^rm -fr/.test(low)) return { out: COMMANDS['rm -rf /'] };
    if (/^sudo\b/.test(low)) return { out: function () { return text('<span class="wt-d">you are already root. root is not the problem here.</span>'); } };
    if (/^echo\b/.test(low)) return { out: function () { return text(esc(line.slice(5))); } };
    if (/^ls\b/.test(low)) return { out: COMMANDS.ls };
    if (/^uname\b/.test(low)) return { out: COMMANDS.uname };
    var name = line.split(' ')[0];
    return { out: function () { return text('<span class="wt-err">bash: ' + esc(name) + ': command not found</span>  <span class="wt-d">(try help)</span>'); } };
  };

  /* ----------------------------------------------------- printing */

  var echo = function (cmd) {
    var blk = doc.createElement('div');
    blk.className = 'wt-blk';
    blk.innerHTML = '<p class="wt-in"><span class="wt-ps">' + PS + '</span> <span class="wt-cmd">' + esc(cmd) + '</span></p>';
    log.appendChild(blk);
    return blk;
  };

  var hist = [];
  var hpos = 0;

  var run = function (raw) {
    var r = resolve(raw);
    if (raw.trim()) { hist.push(raw.trim()); }
    hpos = hist.length;
    if (r.clear) { log.innerHTML = ''; toBottom(); return; }
    var blk = echo(raw);
    var out = r.skip ? null : r.out();
    if (out) blk.appendChild(out);
    toBottom();
  };

  /* --------------------------------------------- the copy button */

  term.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tcopy]');
    if (!b) return;
    var v = b.getAttribute('data-tcopy');
    var ok = function () {
      b.classList.add('is-done');
      b.textContent = '[ copied ]';
      window.setTimeout(function () { b.classList.remove('is-done'); b.textContent = '[ copy ]'; }, 1500);
    };
    var fallback = function () {
      var ta = doc.createElement('textarea');
      ta.value = v;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      try { if (doc.execCommand('copy')) ok(); } catch (err) {}
      doc.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, fallback);
    else fallback();
  });

  /* ------------------------------------------------- the prompt */

  var names = Object.keys(COMMANDS).filter(function (k) { return k.indexOf(' ') < 0; }).concat(['clear', 'chmod', 'cat', 'base64', 'flag.txt']);

  var openPrompt = function () {
    form.hidden = false;
    keys.hidden = false;
    toBottom();
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true });
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value;
    input.value = '';
    run(v);
  });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp') {
      if (hpos > 0) { hpos--; input.value = hist[hpos]; }
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      if (hpos < hist.length - 1) { hpos++; input.value = hist[hpos]; }
      else { hpos = hist.length; input.value = ''; }
      e.preventDefault();
    } else if (e.key === 'Tab') {
      var whole = input.value;
      if (!whole.trim()) return;
      var cut = whole.lastIndexOf(' ') + 1;
      var v = whole.slice(cut).toLowerCase();
      var pool = cut ? FILES : names;
      var hit = pool.filter(function (n) { return n.indexOf(v) === 0; });
      if (hit.length === 1) { input.value = whole.slice(0, cut) + hit[0]; e.preventDefault(); }
      else if (hit.length > 1) {
        e.preventDefault();
        var blk = echo(input.value);
        blk.appendChild(text(hit.join('  ')));
        toBottom();
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      log.innerHTML = '';
    }
  });

  keys.addEventListener('click', function (e) {
    var b = e.target.closest('[data-run]');
    if (!b) return;
    var c = b.getAttribute('data-run');
    run(full[c] || c);
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true });
  });

  /* a click on the screen (not on a link, a button or a selection) goes to the prompt */
  screen.addEventListener('click', function (e) {
    if (form.hidden || e.target.closest('a, button')) return;
    var sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return;
    input.focus({ preventScroll: true });
  });

  /* ------------------------------------------------ the intro */

  var blocks = Array.prototype.slice.call(log.querySelectorAll('.wt-blk'));

  if (calm || !blocks.length) { openPrompt(); return; }

  /* hide the session, then type it back in */
  var steps = blocks.map(function (b) {
    var cmd = b.querySelector('.wt-cmd');
    var out = b.querySelector('.wt-out');
    var full = cmd ? cmd.textContent : '';
    if (cmd) cmd.textContent = '';
    b.style.display = 'none';
    if (out) out.style.visibility = 'hidden';
    return { b: b, cmd: cmd, out: out, text: full };
  });

  var timers = [];
  var later = function (fn, ms) { timers.push(window.setTimeout(fn, ms)); };
  var caret = doc.createElement('span');
  caret.className = 'wt-caret';
  caret.setAttribute('aria-hidden', 'true');
  var done = false;

  var finish = function () {
    if (done) return;
    done = true;
    timers.forEach(window.clearTimeout);
    if (caret.parentNode) caret.parentNode.removeChild(caret);
    steps.forEach(function (s) {
      s.b.style.display = '';
      if (s.cmd) s.cmd.textContent = s.text;
      if (s.out) s.out.style.visibility = '';
    });
    window.removeEventListener('keydown', skip, true);
    term.removeEventListener('pointerdown', skip, true);
    openPrompt();
  };
  var skip = function (e) {
    if (e && e.target && e.target.closest && e.target.closest('a')) return;
    finish();
  };
  window.addEventListener('keydown', skip, true);
  term.addEventListener('pointerdown', skip, true);

  var t = 350;
  steps.forEach(function (s) {
    later(function () {
      s.b.style.display = '';
      if (s.cmd) s.cmd.parentNode.appendChild(caret);
      toBottom();
    }, t);
    if (s.cmd) {
      var n = s.text.length;
      var speed = Math.max(14, Math.min(32, 900 / n));
      for (var i = 1; i <= n; i++) {
        (function (k) {
          later(function () { s.cmd.textContent = s.text.slice(0, k); }, t + k * speed);
        })(i);
      }
      t += n * speed + 260;
    }
    later(function () {
      if (caret.parentNode) caret.parentNode.removeChild(caret);
      if (s.out) s.out.style.visibility = '';
      toBottom();
    }, t);
    t += s.cmd ? 380 : 120;
  });
  later(finish, t);
})();

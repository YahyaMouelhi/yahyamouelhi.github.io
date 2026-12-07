/**
 * The home page's eclipse: a black sun with a living corona, drawn by one
 * WebGL fragment shader on the hero's canvas.
 *
 *  - Where: centred on .hero__sun (CSS decides the place and size; the CSS
 *    version of the sun is what shows without WebGL).
 *  - Pointer: the bright "diamond" on the rim turns toward the pointer and
 *    the disc leans a little the other way. The listener only stores the
 *    coordinates (no layout reads); the drawing loop does the easing.
 *  - Scroll: as the hero leaves, the sun grows and the corona flares. The
 *    black disc is CSS, so this script scales and moves it with the same
 *    numbers the shader uses for the corona, in the same frame: the ring of
 *    light always sits flush against the disc, with no gap between them.
 *  - Theme: light ink on dark, or a solid black disc with crimson ink on
 *    the light page; follows <html data-mode>.
 *  - Cost: only the corona is drawn (the disc and rim are CSS), at half
 *    resolution, and only while the hero is on screen and the tab is
 *    visible; pixels far from the sun return at once. About 20 fps at rest,
 *    30 while the diamond is following the pointer or the page is
 *    scrolling. Nothing in the loop reads layout. It starts after the page
 *    has settled. With less motion asked for, one still frame.
 */
(function () {
  'use strict';

  var hero = document.querySelector('[data-hero]');
  var canvas = hero && hero.querySelector('.hero__gl');
  var sun = hero && hero.querySelector('.hero__sun');
  var disc = sun && sun.querySelector('i');
  if (!canvas || !sun || !disc) return;

  function start() {
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  } catch (e) { gl = null; }
  if (!gl) return;
  var root = document.documentElement;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

  /* The corona only: the black disc and its hot rim are CSS (.hero__sun i),
     crisp at any size, so the shader can run at a low resolution. Four
     layers, all from the same cheap value noise:
       - the inner corona, turbulent and close to the rim;
       - long streamers reaching out, turning very slowly;
       - prominences, small crimson flares licking off the rim;
       - the diamond: a white-hot bead on the rim with a four-point flare,
         turning toward the pointer;
     plus a slow breath and a few faint stars. Pixels far from the sun
     leave at once; angles are sampled twice to hide the wrap seam. */
  var FRAG = [
    'precision mediump float;',
    'uniform vec2 uRes;uniform vec2 uC;uniform float uR;uniform float uT;',
    'uniform vec2 uM;uniform float uS;uniform float uLight;uniform float uIn;',
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=.5*n(p);p=p*2.03+vec2(1.7,9.2);v+=.25*n(p);p=p*2.03+vec2(1.7,9.2);v+=.125*n(p);return v/.875;}',
    'float wrap(float a,float k,float y,float o){',
    ' float w=smoothstep(.72,1.,(a+3.14159)/6.28318);',
    ' float v=fbm(vec2(a*k+o,y));',
    ' if(w>0.)v=mix(v,fbm(vec2((a-6.28318)*k+o,y)),w);',
    ' return v;}',
    'void main(){',
    ' vec2 fc=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);',
    ' float R=uR*(1.+uS*.55);',
    ' vec2 c=uC-uM*R*.05+vec2(0.,-uS*uRes.y*.08);',
    ' vec2 d=(fc-c)/R;',
    ' float r=length(d);',
    ' float breath=1.+.08*sin(uT*.7)+.04*sin(uT*1.9);',
    ' float a=atan(d.y,d.x);',
    /* faint stars in the dark around it */
    ' vec2 sp=floor(fc);float st=step(.9988,h(sp))*(.45+.55*sin(uT*1.6+h(sp+3.)*40.))*smoothstep(1.5,2.6,r)*smoothstep(7.,4.5,r)*.8;',
    ' if(r>4.6||r<.98){gl_FragColor=vec4(vec3(st*.55),st*.55)*uIn*(1.-uLight);return;}',
    /* inner corona */
    ' float s=log(r)*3.2-uT*.22;',
    ' float f=wrap(a,2.2,s,uT*.05);',
    ' float cor=pow(f,2.2)*2.1*exp(-(r-1.)*(2.35-uS*.9))+exp(-(r-1.)*9.)*.6;',
    /* streamers: low angular frequency, stretched along the radius, slow turn */
    ' float sa=a+uT*.012;',
    ' float sf=wrap(sa,1.4,log(r)*.55-uT*.04,7.3);',
    ' float sf2=wrap(sa,4.1,log(r)*.9-uT*.07,3.1);',
    ' float str=pow(smoothstep(.45,.95,sf*.65+sf2*.45),1.6)*exp(-(r-1.)*.85)*1.15;',
    /* prominences: hot crimson flares, tight to the rim */
    ' float pf=wrap(a,9.,uT*.18,1.9);',
    ' float pr=smoothstep(.62,.9,pf)*exp(-(r-1.)*(9.-pf*5.))*1.6;',
    /* the diamond and its flare */
    ' float md=atan(uM.y+.0001,uM.x+.0001);',
    ' float da=abs(mod(a-md+3.14159,6.28318)-3.14159);',
    ' float pin=.65+.35*length(uM);',
    ' float dia=exp(-da*da*11.)*exp(-(r-1.)*16.)*pin;',
    ' vec2 dp=vec2(cos(md),sin(md))*1.02;vec2 q=d-dp;',
    ' float fl=(exp(-abs(q.y)*60.)*exp(-abs(q.x)*2.2)+exp(-abs(q.x)*60.)*exp(-abs(q.y)*2.2))*.55*pin;',
    ' fl+=exp(-dot(q,q)*40.)*.9*pin;',
    ' float fade=smoothstep(4.6,3.4,r);',
    ' float glow=((cor*breath+str)*(1.+uS*1.4)+dia*1.6)*uIn*fade;',
    ' float hot=(pr*breath)*uIn*fade;',
    ' float spark=fl*uIn;',
    ' vec3 col;float al;',
    ' if(uLight<.5){',
    '  vec3 base=mix(vec3(.85,.1,.17),vec3(1.,.36,.36),clamp(exp(-(r-1.)*3.),0.,1.));',
    '  base=mix(base,vec3(1.,.9,.86),clamp(dia+exp(-(r-1.)*16.)*.7,0.,1.));',
    '  vec3 c2=base*glow+vec3(1.,.12,.2)*hot*1.3+vec3(1.,.93,.9)*spark;',
    '  al=clamp(glow+hot+spark,0.,1.);',
    '  col=c2;',
    '  col+=vec3(st*.5);al=max(al,st*.5);',
    ' }else{',
    '  vec3 c2=vec3(.74,.03,.1)*(glow+hot*.45)+vec3(.12,.02,.03)*spark;',
    '  al=clamp((glow+hot*.4)*.85+spark*.6,0.,1.);',
    '  col=c2;',
    ' }',
    ' gl_FragColor=vec4(clamp(col,0.,1.),al);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;
  var prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ['uRes', 'uC', 'uR', 'uT', 'uM', 'uS', 'uLight', 'uIn'].forEach(function (k) {
    U[k] = gl.getUniformLocation(prog, k);
  });

  /* Shader constants, mirrored below for the CSS disc. Keep these in step
     with the shader: R = uR * (1 + uS * GROW); the centre moves by
     -uM * R * LEAN, and up by uS * canvasHeight * RISE. */
  var GROW = 0.55, LEAN = 0.05, RISE = 0.08;

  var scale = 1;
  var cx = 0, cy = 0, rad = 0;            /* canvas pixels, for the shader */
  var radCss = 0, canvasH = 0;            /* CSS pixels, for the disc */
  var sunX = 0, sunY = 0;                 /* the sun's centre: x in the viewport, y in the page */
  var heroTop = 0, heroH = 1;             /* the hero's place in the page */
  function measure() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    /* the corona is soft: half resolution is plenty, and much cheaper */
    scale = w * h > 1400000 ? 0.42 : 0.5;
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    var cb = canvas.getBoundingClientRect();
    var sb = sun.getBoundingClientRect();
    var hb = hero.getBoundingClientRect();
    var sy = window.pageYOffset;
    cx = (sb.left + sb.width / 2 - cb.left) * scale;
    cy = (sb.top + sb.height / 2 - cb.top) * scale;
    rad = sb.width * 0.36 * scale;
    radCss = sb.width * 0.36;             /* the disc is inset 14% on each side */
    canvasH = h;
    sunX = sb.left + sb.width / 2;
    sunY = sb.top + sb.height / 2 + sy;
    heroTop = hb.top + sy;
    heroH = Math.max(1, hb.height);
    /* these only change here, so they are set once, not on every frame */
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform2f(U.uC, cx, cy);
    gl.uniform1f(U.uR, rad);
    gl.clearColor(0, 0, 0, 0);
  }

  /* the diamond's place on the rim: eased (mx, my) toward the pointer (tx, ty) */
  var mx = 0.55, my = -0.45, tx = mx, ty = my;
  var px = 0, py = 0, hasPointer = false;
  function clamp1(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }

  var light = root.getAttribute('data-mode') === 'light' ? 1 : 0;
  new MutationObserver(function () {
    light = root.getAttribute('data-mode') === 'light' ? 1 : 0;
    if (!running) draw(performance.now());
  }).observe(root, { attributes: true, attributeFilter: ['data-mode'] });

  var t0 = performance.now();
  var intro = still ? 1 : 0;
  var raf = 0, running = false, visible = true, onScreen = true;
  var dirty = false, settling = false, lastT = 0, lastTf = '';

  function draw(now) {
    var dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
    lastT = now;
    var t = (now - t0) / 1000;
    if (intro < 1) intro = Math.min(1, intro + dt * 0.36);    /* about 2.8 s, whatever the frame rate */
    var ease = 1 - Math.pow(1 - intro, 3);

    var s = 0;
    if (!still) {
      var sy = window.pageYOffset;
      s = clamp1((sy - heroTop) / heroH);
      s = s < 0 ? 0 : s;
      /* the diamond turns toward the pointer, wherever the sun is now */
      if (hasPointer) {
        tx = clamp1((px - sunX) / (window.innerWidth * 0.5));
        ty = clamp1((py - (sunY - sy)) / (window.innerHeight * 0.5));
      }
      var k = 1 - Math.exp(-dt * 1.4);
      mx += (tx - mx) * k;
      my += (ty - my) * k;
      settling = Math.abs(tx - mx) > 0.002 || Math.abs(ty - my) > 0.002;

      /* The disc grows and leans exactly as the corona does (same numbers
         as the shader), so the two stay glued together. */
      var g = 1 + s * GROW;
      var tf = 'translate3d(' + (-mx * radCss * g * LEAN).toFixed(2) + 'px,' +
        (-my * radCss * g * LEAN - s * canvasH * RISE).toFixed(2) + 'px,0) scale(' + g.toFixed(4) + ')';
      if (tf !== lastTf) { lastTf = tf; disc.style.transform = tf; }
    }

    gl.uniform1f(U.uT, still ? 12.0 : t);
    gl.uniform2f(U.uM, mx, my);
    gl.uniform1f(U.uS, s);
    gl.uniform1f(U.uLight, light);
    gl.uniform1f(U.uIn, ease);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var lastDraw = 0;
  function frame(now) {
    raf = window.requestAnimationFrame(frame);
    /* about 20 fps at rest (every 3rd tick at 60 Hz): the corona drifts slowly.
       30 fps while it has something to follow: the pointer, or the scroll. */
    if (now - lastDraw < (dirty || settling ? 33 : 45)) return;
    dirty = false;
    lastDraw = now;
    draw(now);
  }
  function play() {
    if (running || still || !visible || !onScreen) return;
    running = true;
    raf = window.requestAnimationFrame(frame);
  }
  function pause() {
    running = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  measure();
  draw(performance.now());
  canvas.classList.add('is-live');

  /* The listeners only store a number or raise a flag; the loop above does
     the work, at most once per frame. */
  if (!still) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      px = e.clientX;
      py = e.clientY;
      hasPointer = true;
    }, { passive: true });
    window.addEventListener('scroll', function () { dirty = true; }, { passive: true });
  }

  var rt = 0;
  window.addEventListener('resize', function () {
    window.clearTimeout(rt);
    rt = window.setTimeout(function () { measure(); dirty = true; if (!running) draw(performance.now()); }, 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { measure(); dirty = true; if (!running) draw(performance.now()); });
  }

  document.addEventListener('visibilitychange', function () {
    visible = !document.hidden;
    if (visible) play(); else pause();
  });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) {
      onScreen = es[0].isIntersecting;
      if (onScreen) play(); else pause();
    }).observe(hero);
  }

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    pause();
    canvas.classList.remove('is-live');
    disc.style.transform = '';    /* back to the plain CSS sun */
    lastTf = '';
  });

  play();
  }

  /* Start once the page has settled (after the loader and the title's
     entrance), so compiling the shader never stalls the first second. */
  var go = function () { if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 1500 }); else start(); };
  var wait = document.documentElement.classList.contains('ym-gate-intro') ? 1900 : 700;
  if (document.readyState === 'complete') window.setTimeout(go, wait);
  else window.addEventListener('load', function () { window.setTimeout(go, wait); });
})();

/* Первый экран: объёмный кадр из игры, пыль в лучах заката и дождь.
   Если браузер не умеет WebGL, остаётся обычная картинка, всё остальное работает. */
(function () {
  'use strict';

  var MSV = window.MSV;
  var $ = MSV.$, $$ = MSV.$$;
  var hero = $('.hero');
  if (!hero) return;

  var land = $('.hero-land', hero);
  var photo = $('.hero-land picture img', hero);
  var glCanvas = $('.hero-gl', hero);
  var airCanvas = $('.hero-air', hero);
  var calm = MSV.calm;

  var aim = { x: 0, y: 0 };      // куда смотрит мышь, от -1 до 1
  var eye = { x: 0, y: 0 };      // то же, но с плавным догоном
  var scrolled = 0;              // 0 вверху страницы, 1 когда экран ушёл
  var rain = 0, rainTo = 0;      // 0 ясно, 1 дождь
  var W = 0, H = 0, landW = 0;
  var visible = true;

  /* ---------- объёмный кадр ---------- */

  var VERT = 'attribute vec2 a; varying vec2 v; void main() { v = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }';
  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 v;',
    'uniform vec2 uSize, uCrop, uMove;',
    'uniform vec4 uRect;',
    'uniform float uRain, uDusk;',
    'uniform sampler2D uA, uAd, uB, uBd;',
    // сдвигаем каждую точку кадра по её глубине: ближнее едет сильнее дальнего
    'vec4 look(sampler2D img, sampler2D dep, vec2 uv) {',
    '  vec2 p = uv;',
    '  for (int i = 0; i < 7; i++) p = uv - uMove * (texture2D(dep, p).r - .3);',
    '  return texture2D(img, p);',
    '}',
    'void main() {',
    '  vec2 uv = (v * uSize - uRect.xy) / uRect.zw;',
    '  uv.x = (uv.x - uCrop.x) / uCrop.y;',
    '  if (uv.y < 0.) { gl_FragColor = vec4(0.); return; }',
    '  vec4 c = vec4(0.);',
    '  if (uRain < 1.) c += look(uA, uAd, uv) * (1. - uRain);',
    '  if (uRain > 0.) c += look(uB, uBd, uv) * uRain;',
    '  c.rgb *= mix(vec3(1.), vec3(.4, .33, .46), uDusk);',
    '  gl_FragColor = c;',
    '}',
  ].join('\n');

  var gl = null, uni = {}, tex = {};
  var ready = false;             // первый кадр собран, можно прятать обычную картинку
  var rainReady = false;

  function shader(type, code) {
    var s = gl.createShader(type);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function startGL() {
    gl = glCanvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    var prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['uSize', 'uCrop', 'uMove', 'uRect', 'uRain', 'uDusk', 'uA', 'uAd', 'uB', 'uBd'].forEach(function (n) { uni[n] = gl.getUniformLocation(prog, n); });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    ['uA', 'uAd', 'uB', 'uBd'].forEach(function (n, i) {
      tex[n] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex[n]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(uni[n], i);
    });
  }

  function upload(name, img) {
    gl.activeTexture(gl.TEXTURE0 + ['uA', 'uAd', 'uB', 'uBd'].indexOf(name));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  function loaded(img, src) {
    return new Promise(function (ok, fail) {
      img.onload = function () { ok(img); };
      img.onerror = fail;
      img.src = src;
    });
  }
  function fetchImage(src) {
    var img = new Image();
    return loaded(img, src);
  }

  function isTall() { return matchMedia('(max-aspect-ratio: 4/5)').matches; }
  function kind() { return isTall() ? '-m' : ''; }

  var shown = null;              // какой размер кадра уже загружен
  function loadDay() {
    if (!gl) return;
    var k = kind();
    if (shown === k) return;
    shown = k;
    ready = false;
    hero.classList.remove('has-gl');
    Promise.all([fetchImage('assets/img/hero-day' + k + '.webp'), fetchImage('assets/img/hero-day' + k + '-depth.webp')]).then(function (im) {
      if (shown !== k) return;
      upload('uA', im[0]);
      upload('uAd', im[1]);
      ready = true;
      measure();
      paint();
      hero.classList.add('has-gl');
      wake();
    }).catch(dropGL);
    if (rainReady) { rainReady = false; loadRain(); }
  }

  function dropGL() { gl = null; ready = false; hero.classList.remove('has-gl'); }

  function loadRain() {
    if (rainReady) return Promise.resolve();
    var k = kind();
    var jobs = $$('[data-late]', hero).map(function (img) {
      return loaded(img, k && img.dataset.lateM || img.dataset.late);
    });
    if (gl) {
      jobs.push(Promise.all([fetchImage('assets/img/hero-rain' + k + '.webp'), fetchImage('assets/img/hero-rain' + k + '-depth.webp')]).then(function (im) {
        upload('uB', im[0]);
        upload('uBd', im[1]);
      }));
    }
    return Promise.all(jobs).then(function () { rainReady = true; });
  }

  var rect = [0, 0, 1, 1];
  function measure() {
    var h = hero.getBoundingClientRect();
    var l = land.getBoundingClientRect();
    W = h.width; H = h.height; landW = l.width;
    var top = Math.max(0, l.top - h.top);
    var bottom = Math.min(H, l.bottom - h.top);
    var dpr = Math.min(devicePixelRatio || 1, 1.6);
    if (gl) {
      glCanvas.style.top = top + 'px';
      glCanvas.style.width = W + 'px';
      glCanvas.style.height = bottom - top + 'px';
      glCanvas.width = Math.round(W * dpr);
      glCanvas.height = Math.round((bottom - top) * dpr);
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.uniform2f(uni.uSize, W, bottom - top);
      rect = [l.left - h.left, l.top - h.top - top, l.width, l.height];
      gl.uniform4f(uni.uRect, rect[0], rect[1], rect[2], rect[3]);
      gl.uniform2f(uni.uCrop, isTall() ? .23013 : 0, isTall() ? .58577 : 1);
    }
    airDpr = Math.min(dpr, 1.5);
    airCanvas.width = Math.round(W * airDpr);
    airCanvas.height = Math.round(H * airDpr);
    seed();
  }

  function paint() {
    var amp = Math.min(.016, 26 / Math.max(landW, 1));   // не больше 26 точек экрана
    hero.style.setProperty('--sx', (eye.x * amp * landW * .5).toFixed(1) + 'px');
    hero.style.setProperty('--sy', (scrolled * 42 + eye.y * 5).toFixed(1) + 'px');
    hero.style.setProperty('--tx', (eye.x * amp * landW * .36).toFixed(1) + 'px');
    hero.style.setProperty('--ty', (eye.y * 4).toFixed(1) + 'px');
    if (!gl || !ready) return;
    var crop = isTall() ? .58577 : 1;
    gl.uniform2f(uni.uMove, eye.x * amp / crop, eye.y * amp * .8 - scrolled * .05);
    gl.uniform1f(uni.uRain, rain);
    gl.uniform1f(uni.uDusk, Math.min(1, scrolled * 1.05));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- пыль и дождь ---------- */

  var air = airCanvas.getContext('2d');
  var airDpr = 1;
  var dust = [], drops = [], rings = [];
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function seed() {
    var many = Math.min(1, W / 1300);
    dust = [];
    for (var i = 0; i < 30 + 54 * many; i++) {
      var big = Math.random() < .13;
      dust.push({ x: Math.random(), y: rnd(.2, .98), r: big ? rnd(2.6, 5.4) : rnd(.6, 1.9), a: big ? rnd(.05, .13) : rnd(.24, .8), vx: rnd(-7, 13), vy: rnd(-7, 3), w: rnd(.3, 1.1), f: rnd(0, 6.28) });
    }
    drops = [];
    for (i = 0; i < 70 + 130 * many; i++) {
      var z = Math.random();     // 0 далеко, 1 близко
      drops.push({ x: rnd(-.05, 1.15), y: Math.random(), z: z, len: 11 + z * 27, v: 760 + z * 860 });
    }
    rings = [];
    for (i = 0; i < 16 + 26 * many; i++) rings.push({ x: Math.random(), y: rnd(.73, .97), t: Math.random() });
  }

  function drawAir(t, dt) {
    air.setTransform(airDpr, 0, 0, airDpr, 0, 0);
    air.clearRect(0, 0, W, H);
    var fade = 1 - Math.min(1, scrolled * 1.4);
    if (fade <= 0) return;
    var i, d;
    if (rain < 1) {
      for (i = 0; i < dust.length; i++) {
        d = dust[i];
        d.x += (d.vx + Math.sin(t * d.w + d.f) * 7) * dt / W;
        d.y += (d.vy + Math.cos(t * d.w * .8 + d.f) * 5) * dt / H;
        if (d.x > 1.03) d.x = -.03; if (d.x < -.03) d.x = 1.03;
        if (d.y < .16) d.y = .98; if (d.y > 1) d.y = .18;
        // ярче там, где проходят лучи
        var beam = .5 + .5 * Math.sin((d.x * W * .55 - d.y * H * .9) / 118 + t * .16);
        var x = d.x * W - eye.x * d.r * 5, y = d.y * H;
        air.globalAlpha = d.a * (.16 + beam * .84) * (1 - rain) * fade * (.72 + .28 * Math.sin(t * 1.7 * d.w + d.f));
        air.fillStyle = '#ffdba0';
        air.beginPath();
        air.arc(x, y, d.r, 0, 6.2832);
        air.fill();
      }
    }
    if (rain > 0) {
      var slant = .16;
      air.lineCap = 'round';
      air.strokeStyle = '#dfe6f2';
      for (i = 0; i < drops.length; i++) {
        d = drops[i];
        d.y += d.v * dt / H;
        d.x -= d.v * slant * dt / W;
        if (d.y > 1.04) { d.y = -.06; d.x = rnd(-.02, 1.18); }
        air.globalAlpha = (.09 + d.z * .24) * rain * fade;
        air.lineWidth = .7 + d.z * .9;
        air.beginPath();
        air.moveTo(d.x * W, d.y * H);
        air.lineTo(d.x * W + d.len * slant, d.y * H - d.len);
        air.stroke();
      }
      air.lineWidth = 1;
      for (i = 0; i < rings.length; i++) {
        d = rings[i];
        d.t += dt * 2.3;
        if (d.t > 1) { d.t = 0; d.x = Math.random(); d.y = rnd(.73, .97); }
        var size = (2 + d.t * 11) * (.45 + (d.y - .7) * 2.4);
        air.globalAlpha = (1 - d.t) * .42 * rain * fade;
        air.beginPath();
        air.ellipse(d.x * W, d.y * H, size, size * .32, 0, 0, 6.2832);
        air.stroke();
      }
    }
    air.globalAlpha = 1;
  }

  /* ---------- движение ---------- */

  var raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    var dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    var t = now / 1000;
    var swayX = Math.sin(t * .42) * .42, swayY = Math.sin(t * .31 + 1) * .3;
    var pull = 1 - Math.pow(.02, dt);
    eye.x += (aim.x + swayX - eye.x) * pull;
    eye.y += (aim.y + swayY - eye.y) * pull;
    if (rain !== rainTo) {
      rain += Math.sign(rainTo - rain) * dt / 1.1;
      if (Math.abs(rainTo - rain) < .02) rain = rainTo;
      rain = Math.max(0, Math.min(1, rain));
    }
    paint();
    drawAir(t, dt);
    if (visible && !document.hidden) wake();
  }
  function wake() { if (!raf && !calm) raf = requestAnimationFrame(frame); }

  function onScroll() {
    scrolled = Math.max(0, Math.min(1, scrollY / Math.max(H, 1)));
    if (scrolled < 1 || hero.style.getPropertyValue('--p') !== '1') hero.style.setProperty('--p', calm ? 0 : scrolled.toFixed(3));
  }

  addEventListener('scroll', onScroll, { passive: true });
  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    aim.x = e.clientX / W * 2 - 1;
    aim.y = e.clientY / H * 2 - 1;
  });
  hero.addEventListener('pointerleave', function () { aim.x = aim.y = 0; });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) wake(); }).observe(hero);
  }

  var wait = 0;
  addEventListener('resize', function () {
    clearTimeout(wait);
    wait = setTimeout(function () { measure(); loadDay(); onScroll(); paint(); }, 120);
  });

  /* ---------- погода ---------- */

  $$('[data-weather-set]', hero).forEach(function (b) {
    b.addEventListener('click', function () {
      var want = b.dataset.weatherSet;
      $$('[data-weather-set]', hero).forEach(function (n) { n.setAttribute('aria-pressed', String(n === b)); });
      hero.dataset.want = want;
      (want === 'rain' ? loadRain() : Promise.resolve()).then(function () {
        if (hero.dataset.want !== want) return;
        hero.dataset.weather = want;
        rainTo = want === 'rain' ? 1 : 0;
        if (calm) { rain = rainTo; paint(); drawAir(1, 0); }
        wake();
      }).catch(function () { /* картинки дождя не загрузились: остаётся ясно */ });
    });
  });

  /* ---------- запуск ---------- */

  try { startGL(); } catch (e) { dropGL(); }
  glCanvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dropGL(); });
  measure();
  onScroll();
  if (photo.complete) loadDay(); else photo.addEventListener('load', loadDay, { once: true });
  if (calm) { paint(); drawAir(1, 0); } else wake();
})();

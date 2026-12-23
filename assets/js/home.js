/* Главная страница: болты, гараж с покраской, время в деревне, лёгкая глубина при прокрутке. */
(function () {
  'use strict';

  var MSV = window.MSV;
  var $ = MSV.$, $$ = MSV.$$, el = MSV.el, t = MSV.t;
  var calm = MSV.calm;

  /* ---------- болты ---------- */

  (function () {
    var bolt = $('.bolt');
    var pic = $('img', bolt);
    var place = $('.bolt-say');
    var leftBox = $('[data-bolt-left]');
    var TOTAL = 404;
    var left = TOTAL;
    try { left = Number(localStorage.getItem('msv_bolts')) || TOTAL; } catch (e) { /* счётчик не сохранится */ }

    // закисший болт надо смазать, масляный отмыть
    var KINDS = {
      rust: { src: 'assets/img/bolt-rust.webp', stuck: ['Закис. Так не пойдёт', 'Seized. Not like this'], fix: ['Смазать', 'Oil it'], free: ['Пошёл! Крути дальше', 'It moves! Keep turning'] },
      oil: { src: 'assets/img/bolt-oil.webp', stuck: ['Весь в масле, ключ скользит', 'Covered in oil, the wrench slips'], fix: ['Отмыть', 'Clean it'], free: ['Чистый. Крути', 'Clean. Turn it'] },
    };
    var kind = 'rust', free = false, turn = 0, busy = false, out = 0;
    new Image().src = KINDS.oil.src;

    var phrase = null;
    function say(pair, button) {
      phrase = [pair, button];
      place.replaceChildren(el('span', { textContent: t(pair[0], pair[1]) }));
      if (button) {
        var b = el('button', { type: 'button', className: 'btn btn-turn', textContent: t(button[0], button[1]) });
        b.addEventListener('click', unlock);
        place.append(b);
      }
    }
    function count() { leftBox.textContent = left; }

    function unlock() {
      free = true;
      bolt.classList.add('is-wet');
      say(KINDS[kind].free);
      bolt.focus({ preventScroll: true });
    }
    function stuck() {
      bolt.classList.remove('is-stuck');
      void bolt.offsetWidth;
      bolt.classList.add('is-stuck');
      say(KINDS[kind].stuck, KINDS[kind].fix);
    }
    function rotate(deg) {
      turn = Math.min(0, turn + deg);           // против часовой, иначе закрутится обратно
      bolt.style.setProperty('--turn', turn + 'deg');
      bolt.style.setProperty('--lift', (1 + Math.min(1, -turn / 360) * .16).toFixed(3));
      if (turn <= -360) release();
    }
    function release() {
      busy = true;
      out += 1;
      left -= 1;
      bolt.classList.add('is-out');
      if (left <= 0) {
        left = TOTAL;
        say(['Всё, 404. Теперь закручивай обратно', 'All 404 are out. Now put them back in']);
      } else if (out === 1) say(['Один есть', 'One down']);
      else if (out === 5) say(['Рука набита', 'You have got the knack']);
      else if (out === 20) say(['Может, уже скачаешь игру?', 'Maybe just download the game already?']);
      else say(['Следующий', 'Next one']);
      try { localStorage.setItem('msv_bolts', left); } catch (e) { /* не страшно */ }
      count();
      setTimeout(function () {
        kind = kind === 'rust' ? 'oil' : 'rust';
        free = false; turn = 0;
        bolt.classList.add('is-new');
        bolt.classList.remove('is-out', 'is-wet', 'is-stuck');
        bolt.style.setProperty('--turn', '0deg');
        bolt.style.setProperty('--lift', '1');
        pic.src = KINDS[kind].src;
        void bolt.offsetWidth;
        bolt.classList.remove('is-new');
        busy = false;
      }, calm ? 60 : 900);
    }

    // клик или пробел: шаг ключа на одну грань; мышью можно крутить по кругу
    var drag = null, dragged = 0;
    function angle(e) {
      var r = bolt.getBoundingClientRect();
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
    }
    bolt.addEventListener('pointerdown', function (e) {
      dragged = 0;
      if (e.pointerType !== 'mouse' || e.button || busy) return;
      drag = angle(e);
      bolt.setPointerCapture(e.pointerId);
    });
    bolt.addEventListener('pointermove', function (e) {
      if (drag === null || busy) return;
      var a = angle(e), d = a - drag;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      drag = a;
      dragged += Math.abs(d);
      if (dragged < 6) return;
      if (!free) { drag = null; stuck(); return; }
      bolt.classList.add('is-drag');
      rotate(d);
    });
    function drop() { drag = null; bolt.classList.remove('is-drag'); }
    bolt.addEventListener('pointerup', drop);
    bolt.addEventListener('pointercancel', drop);
    bolt.addEventListener('click', function () {
      if (busy || dragged > 6) { dragged = 0; return; }
      if (!free) stuck(); else rotate(-60);
    });

    count();
    say(['Попробуй открутить', 'Try to unscrew it']);
    MSV.onLang.push(function () { say(phrase[0], phrase[1]); });
  })();

  /* ---------- гараж ---------- */

  (function () {
    var tabs = $$('.veh-tab');
    var at = 0;
    function show(i, focus) {
      if (i === at) return;
      var from = i > at ? 180 : -180;
      at = i;
      tabs.forEach(function (tab, n) {
        var on = n === i;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        var veh = document.getElementById(tab.getAttribute('aria-controls'));
        veh.style.setProperty('--from', from + 'px');
        veh.classList.toggle('is-on', on);
      });
      if (focus) tabs[i].focus();
      tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm ? 'auto' : 'smooth' });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { show(i); });
      tab.addEventListener('keydown', function (e) {
        var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (e.key === 'Home') show(0, true);
        else if (e.key === 'End') show(tabs.length - 1, true);
        else if (step) show((at + step + tabs.length) % tabs.length, true);
        else return;
        e.preventDefault();
      });
    });
  })();

  /* ---------- покраска «Девятки» ---------- */

  (function () {
    var COLORS = [
      ['Вишня', 'Cherry', '#7a1026'],
      ['Баклажан', 'Aubergine', '#421e5c'],
      ['Мокрый асфальт', 'Wet asphalt', '#545c68'],
      ['Сафари', 'Safari', '#d6be92'],
      ['Изумруд', 'Emerald', '#0c6854'],
      ['Балтика', 'Baltic', '#1e5896'],
      ['Белый', 'White', '#ece9e2'],
      ['Рубин', 'Ruby', '#ce3c1c'],
    ];
    var view = $('[data-paint]');
    var box = $('[data-cans]');
    var name = $('[data-can-name]');
    var W = view.width, H = view.height;
    var ctx = view.getContext('2d');
    var body = null, wanted = null;
    var chosen = -1, job = 0;

    function layer() { var c = el('canvas', { width: W, height: H }); return c.getContext('2d'); }
    var tint = layer();      // какой краской облито
    var cover = layer();     // где краска уже легла
    var empty = true;

    function draw() {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      if (empty || !body) return;
      ctx.drawImage(tint.canvas, 0, 0);
      ctx.globalCompositeOperation = 'hard-light';
      ctx.drawImage(body, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(cover.canvas, 0, 0);
      ctx.drawImage(body, 0, 0);
    }

    function puff(x, y, size, power) {
      var color = COLORS[chosen][2];
      if (empty) { tint.fillStyle = color; tint.fillRect(0, 0, W, H); empty = false; }
      [[tint, color], [cover, '#000000']].forEach(function (pair) {
        var g = pair[0].createRadialGradient(x, y, 0, x, y, size);
        var hex = Math.round(power * 255).toString(16).padStart(2, '0');
        g.addColorStop(0, pair[1] + hex);
        g.addColorStop(.45, pair[1] + Math.round(power * 150).toString(16).padStart(2, '0'));
        g.addColorStop(1, pair[1] + '00');
        pair[0].fillStyle = g;
        pair[0].fillRect(x - size, y - size, size * 2, size * 2);
      });
    }

    // баллончик сам проходит по кузову в три захода
    function sprayAll() {
      cancelAnimationFrame(job);
      var LEN = 1500, start = 0, was = 0;
      var spot = function (k) {
        var row = Math.min(2, Math.floor(k * 3)), f = k * 3 - row;
        return [(row % 2 ? 1 - f : f) * (W + 120) - 60, H * (.24 + row * .27)];
      };
      function finish() {
        tint.fillStyle = COLORS[chosen][2]; tint.fillRect(0, 0, W, H);
        cover.fillStyle = '#000'; cover.fillRect(0, 0, W, H);
        empty = false;
        draw();
      }
      if (calm) { finish(); return; }
      job = requestAnimationFrame(function step(now) {
        if (!start) start = now;
        var k = Math.min(1, (now - start) / LEN);
        for (var q = was; q < k; q += .006) { var p = spot(q); puff(p[0], p[1], 92, .34); }
        was = k;
        if (now - start > LEN * .82) {      // под конец закрываем пропуски
          tint.globalAlpha = cover.globalAlpha = .12;
          tint.fillStyle = COLORS[chosen][2]; tint.fillRect(0, 0, W, H);
          cover.fillStyle = '#000'; cover.fillRect(0, 0, W, H);
          tint.globalAlpha = cover.globalAlpha = 1;
        }
        draw();
        if (now - start < LEN * 1.25) job = requestAnimationFrame(step); else finish();
      });
    }

    function getBody() {
      if (!wanted) {
        var img = new Image();
        img.src = 'assets/img/car-2109-body.webp';
        wanted = img.decode().then(function () { body = img; });
      }
      return wanted;
    }

    function label() { name.textContent = chosen < 0 ? '' : t(COLORS[chosen][0], COLORS[chosen][1]); }
    function pick(i, all) {
      chosen = i;
      cans.forEach(function (c, n) { c.setAttribute('aria-pressed', String(n === i)); });
      label();
      wash.hidden = false;
      getBody().then(function () { if (all) sprayAll(); });
    }
    var cans = COLORS.map(function (c, i) {
      var b = el('button', { type: 'button', className: 'can', style: '--c: ' + c[2] });
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { pick(i, true); });
      return b;
    });
    var wash = el('button', { type: 'button', className: 'can-wash', hidden: true });
    wash.addEventListener('click', function () {
      cancelAnimationFrame(job);
      tint.clearRect(0, 0, W, H); cover.clearRect(0, 0, W, H);
      empty = true; chosen = -1;
      cans.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
      wash.hidden = true;
      label(); draw();
    });
    cans.forEach(function (c) { box.append(c); });
    box.append(wash);

    // ручной режим: вести мышью или пальцем по кузову
    var from = null;
    function point(e) {
      var r = view.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
    }
    function stroke(to) {
      var a = from || to, len = Math.hypot(to[0] - a[0], to[1] - a[1]), n = Math.max(1, Math.ceil(len / 12));
      for (var i = 1; i <= n; i++) puff(a[0] + (to[0] - a[0]) * i / n, a[1] + (to[1] - a[1]) * i / n, 46, .3);
      from = to;
      draw();
    }
    view.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      if (chosen < 0) pick(0, false);
      cancelAnimationFrame(job);
      var p = point(e);
      from = null;
      view.setPointerCapture(e.pointerId);
      getBody().then(function () { stroke(p); });
    });
    view.addEventListener('pointermove', function (e) { if (from) stroke(point(e)); });
    function stop() { from = null; }
    view.addEventListener('pointerup', stop);
    view.addEventListener('pointercancel', stop);

    function words() {
      cans.forEach(function (c, i) { c.setAttribute('aria-label', t(COLORS[i][0], COLORS[i][1])); c.title = t(COLORS[i][0], COLORS[i][1]); });
      wash.textContent = t('Смыть', 'Strip it');
      label();
    }
    words();
    MSV.onLang.push(words);
  })();

  /* ---------- деревня: время суток ---------- */

  (function () {
    var scene = $('[data-scene]');
    var slider = $('[data-time]');
    var out = $('[data-clock]');
    var live = $('[data-now]');
    var touched = false;

    // время, верх неба, середина, горизонт, цвет и сила затемнения, звёзды
    var SKY = [
      [0, '#0b0b22', '#171638', '#2a2350', '#0f1030', .84, 1],
      [255, '#0f0f2a', '#231d48', '#493058', '#121234', .82, .9],
      [330, '#2c2b5c', '#8a5474', '#e8935f', '#5a4470', .56, .25],
      [400, '#5a8cc4', '#a9c2d2', '#f7d3a0', '#c9a08e', .3, 0],
      [540, '#4b93d8', '#8dbfe6', '#d3e7ee', '#ffffff', 0, 0],
      [960, '#4a90d4', '#92c0e2', '#dbe6e0', '#ffffff', 0, 0],
      [1110, '#4f6fa8', '#c79a92', '#ffc477', '#eaa678', .34, 0],
      [1190, '#3a3768', '#a4506a', '#ff8d4c', '#a9606a', .56, .1],
      [1260, '#1a1a42', '#4a2c58', '#a04c4c', '#2b2350', .74, .5],
      [1330, '#0d0d28', '#1c1940', '#33274f', '#11122f', .83, .95],
      [1440, '#0b0b22', '#171638', '#2a2350', '#0f1030', .84, 1],
    ];
    function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); }); }
    function mix(a, b, k) { return a + (b - a) * k; }
    function mixColor(a, b, k) { var x = rgb(a), y = rgb(b); return 'rgb(' + x.map(function (v, i) { return Math.round(mix(v, y[i], k)); }).join(' ') + ')'; }
    function ramp(m, a, b) { return Math.max(0, Math.min(1, (m - a) / (b - a))); }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function text(m) { return Math.floor(m / 60) + ':' + two(m % 60); }

    function show(m) {
      var i = 0;
      while (SKY[i + 1][0] < m) i++;
      var a = SKY[i], b = SKY[i + 1], k = (m - a[0]) / (b[0] - a[0]);
      var set = function (n, v) { scene.style.setProperty(n, v); };
      set('--c1', mixColor(a[1], b[1], k));
      set('--c2', mixColor(a[2], b[2], k));
      set('--c3', mixColor(a[3], b[3], k));
      set('--shade', mixColor(a[4], b[4], k));
      set('--dim', mix(a[5], b[5], k).toFixed(3));
      set('--star', mix(a[6], b[6], k).toFixed(3));
      // свет в окнах: вечером зажигают, под утро гасят
      var lamp = m > 720 ? ramp(m, 1165, 1200) : 1 - ramp(m, 60, 80) + ramp(m, 290, 310) * (1 - ramp(m, 385, 410));
      set('--lamp', Math.min(1, lamp).toFixed(3));
      var day = (m - 330) / (1225 - 330);
      var night = ((m + 1440 - 1240) % 1440) / 500;
      var sunUp = day > -.04 && day < 1.04;
      var pos = sunUp ? day : night;
      set('--x', (4 + pos * 84).toFixed(2) + '%');
      set('--y', (74 - Math.sin(Math.max(0, Math.min(1, pos)) * Math.PI) * 56).toFixed(2) + '%');
      scene.classList.toggle('is-night', !sunUp);
      out.textContent = text(m);
      slider.setAttribute('aria-valuetext', text(m));
    }

    function nowThere() {
      var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Almaty', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':');
      return parts[0] * 60 + Number(parts[1]);
    }
    function tick() {
      var m = nowThere();
      live.textContent = text(m);
      if (!touched) { slider.value = m; show(m); }
    }
    slider.addEventListener('input', function () { touched = true; show(Number(slider.value)); });
    tick();
    setInterval(tick, 15000);
  })();

  /* ---------- лёгкая глубина при прокрутке ---------- */

  if (!calm) {
    var floats = $$('[data-depth]');
    var road = $('.road picture img');
    var roadBox = $('.road');
    var queued = false;
    var move = function () {
      queued = false;
      var vh = innerHeight;
      floats.forEach(function (n) {
        var r = n.parentElement.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        n.style.transform = 'translate3d(0,' + ((r.top + r.height / 2 - vh / 2) * n.dataset.depth).toFixed(1) + 'px,0)';
      });
      var q = roadBox.getBoundingClientRect();
      if (q.bottom > 0 && q.top < vh) road.style.setProperty('--py', ((q.top + q.height / 2 - vh / 2) / (vh + q.height) * -11).toFixed(2) + '%');
    };
    addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(move); } }, { passive: true });
    addEventListener('resize', move);
    move();
  }
})();

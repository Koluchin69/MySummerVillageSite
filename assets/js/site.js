/* Общее для всех страниц: меню, язык, просмотр кадров, новости, донатеры, roadmap. */
(function () {
  'use strict';

  var doc = document;
  var TZ = 'Asia/Almaty';
  var MSV = window.MSV = {
    lang: window.MSV_LANG || 'ru',
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    t: function (ru, en) { return MSV.lang === 'en' ? en : ru; },
    onLang: [],
  };

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  function el(tag, props) {
    var node = doc.createElement(tag);
    Object.keys(props || {}).forEach(function (key) {
      if (key === 'style') node.setAttribute('style', props[key]);
      else if (key in node) node[key] = props[key];
      else node.setAttribute(key, props[key]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child !== null && child !== undefined) node.append(child);
    }
    return node;
  }
  MSV.$ = $; MSV.$$ = $$; MSV.el = el;

  /* ---------- меню ---------- */

  var top = $('.top');
  var burger = $('.burger');
  function setMenu(open) {
    doc.documentElement.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
  }
  burger.addEventListener('click', function () { setMenu(!doc.documentElement.classList.contains('menu-open')); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  matchMedia('(min-width: 861px)').addEventListener('change', function () { setMenu(false); });
  function onScroll() { top.classList.toggle('is-solid', scrollY > 40); }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  $$('[data-year]').forEach(function (n) { n.textContent = new Date().getFullYear(); });

  /* ---------- язык: русский текст лежит прямо в страницах, английский в en.js ---------- */

  function applyLang() {
    var dict = window.MSV_EN || {};
    $$('[data-i18n]').forEach(function (n) {
      if (n.msvRu === undefined) n.msvRu = n.innerHTML;
      var en = dict[n.getAttribute('data-i18n')];
      n.innerHTML = MSV.lang === 'en' && en ? en : n.msvRu;
    });
    $$('[data-i18n-label]').forEach(function (n) {
      if (n.msvRuLabel === undefined) n.msvRuLabel = n.getAttribute('aria-label');
      var en = dict[n.getAttribute('data-i18n-label')];
      n.setAttribute('aria-label', MSV.lang === 'en' && en ? en : n.msvRuLabel);
    });
    if (!MSV.ruTitle) MSV.ruTitle = doc.title;
    doc.title = MSV.lang === 'en' && dict['title_' + doc.body.dataset.page] || MSV.ruTitle;
    doc.documentElement.lang = MSV.lang;
    $$('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === MSV.lang)); });
    MSV.onLang.forEach(function (fn) { fn(); });
    doc.documentElement.classList.remove('is-loading-en');
  }

  function setLang(lang) {
    MSV.lang = lang;
    if (lang !== 'en' || window.MSV_EN) return applyLang();
    var base = $('script[src*="site.js"]').src.replace('site.js', 'en.js');
    doc.head.append(el('script', { src: base, onload: applyLang, onerror: function () { MSV.lang = 'ru'; applyLang(); } }));
  }

  $$('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () {
      try { localStorage.setItem('msv_lang', b.dataset.lang); } catch (e) { /* не сохранится, но язык сменится */ }
      if (/[?&]lang=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
      setLang(b.dataset.lang);
    });
  });

  /* ---------- появление блоков при прокрутке ---------- */

  var waiting = $$('.rise');
  var asked = false;
  function reveal() {
    asked = false;
    waiting = waiting.filter(function (n) {
      if (!MSV.calm && n.getBoundingClientRect().top > innerHeight * .94) return true;
      n.classList.add('is-in');
      return false;
    });
  }
  function askReveal() { if (!asked && waiting.length) { asked = true; requestAnimationFrame(reveal); } }
  addEventListener('scroll', askReveal, { passive: true });
  addEventListener('resize', askReveal);
  addEventListener('load', askReveal);
  reveal();

  /* ---------- даты и ссылки в тексте постов ---------- */

  function part(iso, options) {
    options.timeZone = TZ;
    return new Intl.DateTimeFormat(MSV.lang === 'en' ? 'en-GB' : 'ru-RU', options).format(new Date(iso));
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fullDate(iso) { return iso ? part(iso, { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }

  function withLinks(text) {
    var box = doc.createDocumentFragment();
    text.split(/((?:https?:\/\/|\bt\.me\/)[^\s<>"»)]+)/g).forEach(function (piece, i) {
      if (i % 2 === 0) { box.append(piece); return; }
      var tail = (piece.match(/[.,!?:;]+$/) || [''])[0];
      var clean = tail ? piece.slice(0, -tail.length) : piece;
      box.append(el('a', { href: /^http/.test(clean) ? clean : 'https://' + clean, target: '_blank', rel: 'noopener', textContent: clean.replace(/^https?:\/\//, '') }), tail);
    });
    return box;
  }

  function picture(m, alt, lazy) {
    return el('img', { src: m.src, alt: alt, width: m.w || 800, height: m.h || 450, loading: lazy === false ? 'eager' : 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' });
  }
  function altFor(m, text) {
    var line = (text || '').split('\n')[0].slice(0, 110);
    return (m.type === 'video' ? MSV.t('Видео: ', 'Video: ') : MSV.t('Кадр: ', 'Shot: ')) + (line || 'MySummerVillage');
  }

  /* ---------- просмотр кадров на весь экран ---------- */

  var ARROW = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M5 5l14 14M19 5L5 19' };
  function arrow(kind, click) {
    var b = el('button', { type: 'button', className: 'arrow is-' + kind });
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ARROW[kind] + '"/></svg>';
    b.addEventListener('click', click);
    return b;
  }

  var box, boxItems, boxAt;
  function makeBox() {
    var pic = el('div', { className: 'box-pic' });
    var text = el('div', { className: 'box-text' });
    var num = el('div', { className: 'box-num' });
    box = el('dialog', { className: 'box' }, pic, el('div', { className: 'box-foot' }, text, num));
    box.pic = pic; box.text = text; box.num = num;
    box.prev = arrow('prev', function () { move(-1); });
    box.next = arrow('next', function () { move(1); });
    box.shut = arrow('close', function () { box.close(); });
    box.append(box.prev, box.next, box.shut);
    box.addEventListener('close', function () { pic.replaceChildren(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
    });
    pic.addEventListener('click', function (e) { if (e.target === pic) box.close(); });
    var x0 = null;
    pic.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
    pic.addEventListener('pointerup', function (e) {
      if (x0 !== null && Math.abs(e.clientX - x0) > 60) move(e.clientX > x0 ? -1 : 1);
      x0 = null;
    });
    doc.body.append(box);
    addEventListener('message', function (e) {
      if (e.origin !== 'https://t.me' || typeof e.data !== 'string') return;
      var frame = $('iframe', pic);
      try {
        var d = JSON.parse(e.data);
        if (frame && d.event === 'resize' && d.height) frame.style.height = Number(d.height) + 'px';
      } catch (err) { /* чужое сообщение */ }
    });
  }

  function draw() {
    var m = boxItems[boxAt];
    var view;
    if (m.big) {
      view = el('a', { className: 'box-out', href: m.link, target: '_blank', rel: 'noopener' }, picture(m, altFor(m, m.text), false),
        el('span', { className: 'btn btn-turn', textContent: MSV.t('Смотреть в Telegram', 'Watch on Telegram') }));
    } else if (m.type === 'video') {
      view = el('iframe', { src: m.link + '?embed=1&single&dark=1&color=ff8a2b&dark_color=ffb45f', title: altFor(m, m.text), allow: 'autoplay; fullscreen', allowFullscreen: true });
    } else {
      view = picture(m, altFor(m, m.text), false);
      view.draggable = false;
    }
    box.pic.replaceChildren(view);
    box.text.replaceChildren(withLinks(m.type === 'video' && !m.big ? '' : m.text || ''));
    box.num.replaceChildren(
      fullDate(m.date) + ' · ' + (boxAt + 1) + ' / ' + boxItems.length + ' · ',
      el('a', { href: m.link, target: '_blank', rel: 'noopener', textContent: MSV.t('Открыть пост', 'Open post') })
    );
    box.prev.setAttribute('aria-label', MSV.t('Назад', 'Back'));
    box.next.setAttribute('aria-label', MSV.t('Вперёд', 'Next'));
    box.shut.setAttribute('aria-label', MSV.t('Закрыть', 'Close'));
    box.prev.hidden = box.next.hidden = boxItems.length < 2;
    [boxAt - 1, boxAt + 1].forEach(function (i) {
      var near = boxItems[i];
      if (near && near.type === 'image') new Image().src = near.src;
    });
  }
  function move(step) { boxAt = (boxAt + step + boxItems.length) % boxItems.length; draw(); }
  function openBox(items, at) {
    if (!box) makeBox();
    boxItems = items; boxAt = at;
    draw();
    box.showModal();
    box.shut.focus({ focusVisible: false });
  }

  function thumb(items, i, cls) {
    var m = items[i];
    var b = el('button', { type: 'button', className: cls + (m.type === 'video' ? ' is-video' : '') }, picture(m, altFor(m, m.text)), m.type === 'video' ? el('span', { className: 'play-mark' }) : null, m.time ? el('span', { className: 'dur', textContent: m.time }) : null);
    b.addEventListener('click', function () { openBox(items, i); });
    return b;
  }

  /* ---------- данные от робота ---------- */

  function load(name) {
    return fetch(name, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(name + ' ' + r.status);
      return r.json();
    });
  }
  function noNews(where) {
    where.replaceChildren(el('p', { className: 'empty' }, MSV.t('Не получилось загрузить. Всё есть в ', 'Could not load. Everything is on '), el('a', { href: 'https://t.me/MSVgame', target: '_blank', rel: 'noopener', textContent: MSV.t('Telegram-канале', 'the Telegram channel') }), '.'));
  }

  /* галерея */
  var shots = $('[data-shots]');
  if (shots) {
    load('slides.json').then(function (items) {
      var paint = function () {
        shots.replaceChildren.apply(shots, items.map(function (m, i) {
          var b = thumb(items, i, 'shot');
          b.style.setProperty('--r', Math.min(2.3, Math.max(.8, (m.w || 16) / (m.h || 9))).toFixed(3));
          return b;
        }));
        edges();
      };
      paint();
      MSV.onLang.push(paint);
    }).catch(function () { noNews(shots); });

    var buttons = $$('[data-strip]');
    var edges = function () {
      buttons[0].disabled = shots.scrollLeft < 8;
      buttons[1].disabled = shots.scrollLeft + shots.clientWidth > shots.scrollWidth - 8;
    };
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { shots.scrollBy({ left: b.dataset.strip * shots.clientWidth * .72, behavior: MSV.calm ? 'auto' : 'smooth' }); });
    });
    shots.addEventListener('scroll', edges, { passive: true });
    addEventListener('resize', edges);
  }

  /* листок календаря */
  function leafDay(post) {
    var week = part(post.date, { weekday: 'long' });
    var holiday = /^(суб|вос|sat|sun)/i.test(week);
    return el('div', { className: 'leaf-day' + (holiday ? ' is-weekend' : '') },
      el('span', { className: 'leaf-num', textContent: part(post.date, { day: 'numeric' }) }),
      el('span', { className: 'leaf-month', textContent: cap(part(post.date, { month: 'long' })) }),
      el('span', { className: 'leaf-week', textContent: week }));
  }
  function withText(post) {
    return post.media.map(function (m) { return Object.assign({ text: post.text, date: post.date }, m); });
  }

  var leaves = $('[data-leaves]');
  var feed = $('[data-feed]');
  if (leaves || feed) {
    load('news.json').then(function (posts) {
      var paint = function () {
        if (leaves) {
          leaves.replaceChildren.apply(leaves, posts.filter(function (p) { return p.text; }).slice(0, 3).map(function (p) {
            var items = withText(p);
            var text = el('p', {});
            text.append(withLinks(p.text));
            return el('article', { className: 'leaf' }, leafDay(p),
              items.length ? thumb(items, 0, 'leaf-pic') : null,
              el('div', { className: 'leaf-text' }, text),
              el('a', { className: 'link', href: 'news.html#p' + p.id, textContent: MSV.t('Читать целиком', 'Read in full') }));
          }));
        }
        if (feed) {
          feed.replaceChildren.apply(feed, posts.map(function (p) {
            var items = withText(p);
            var text = el('div', { className: 'post-text' });
            text.append(withLinks(p.text));
            var pics = el('div', { className: 'post-pics' });
            items.forEach(function (m, i) { pics.append(thumb(items, i, '')); });
            return el('article', { className: 'post', id: 'p' + p.id },
              el('div', { className: 'leaf' }, leafDay(p)),
              el('div', {}, p.text ? text : null, items.length ? pics : null,
                el('a', { className: 'link', href: p.link, target: '_blank', rel: 'noopener', textContent: MSV.t('Открыть в Telegram', 'Open in Telegram') })));
          }));
        }
      };
      paint();
      MSV.onLang.push(paint);
      var target = feed && location.hash && doc.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'instant' });
    }).catch(function () { noNews(leaves || feed); });
  }

  /* ---------- донатеры ---------- */

  var donors = $('[data-donors]');
  if (donors && window.DONORS) {
    var people = window.DONORS.slice().sort(function (a, b) { return b.sum - a.sum; });
    var paintDonors = function () {
      $('[data-donors-top]').textContent = MSV.t('Топ-' + people.length + ' донатеров на Boosty.', 'Top ' + people.length + ' supporters on Boosty.');
      var row = function (d, i) {
        return [el('span', { className: 'place', textContent: i + 1 }), el('span', { className: 'who', textContent: d.name }), el('span', { className: 'sum', textContent: d.sum + ' ₽' })];
      };
      var first = el('ol', { className: 'podium' });
      var rest = el('ol', { className: 'rest', start: 4 });
      people.forEach(function (d, i) {
        var cells = row(d, i);
        if (i < 3) first.append(el('li', {}, cells[0], cells[1], cells[2]));
        else rest.append(el('li', {}, cells[0], cells[1], el('i', {}), cells[2]));
      });
      donors.replaceChildren(first, rest);
    };
    paintDonors();
    MSV.onLang.push(paintDonors);
  }

  /* ---------- roadmap ---------- */

  var plan = window.ROADMAP;
  if (plan) {
    var all = plan.done.length + plan.progress.length + plan.planned.length;
    var paintPlan = function () {
      $$('[data-plan]').forEach(function (ul) {
        ul.replaceChildren.apply(ul, plan[ul.dataset.plan].map(function (it) { return el('li', { textContent: MSV.t(it.ru, it.en || it.ru) }); }));
      });
      $$('[data-plan-count]').forEach(function (n) { n.textContent = plan[n.dataset.planCount].length; });
      $$('[data-plan-score]').forEach(function (n) {
        n.innerHTML = MSV.t('Готово <b>' + plan.done.length + '</b> из ' + all, '<b>' + plan.done.length + '</b> of ' + all + ' done');
      });
    };
    paintPlan();
    MSV.onLang.push(paintPlan);
    var track = $('.track');
    if (track) requestAnimationFrame(function () { requestAnimationFrame(function () { track.style.setProperty('--at', (plan.done.length / all * 100).toFixed(1)); }); });
  }

  /* ---------- вопросы: открыть нужный по ссылке и рассказать о них поисковикам ---------- */

  var questions = $$('.qa');
  if (questions.length) {
    var openByHash = function () {
      var q = location.hash && doc.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (q && q.matches('.qa')) { q.open = true; q.scrollIntoView({ behavior: 'instant' }); }
    };
    addEventListener('hashchange', openByHash);
    openByHash();
    doc.head.append(el('script', { type: 'application/ld+json', textContent: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: questions.map(function (q) {
        return { '@type': 'Question', name: $('summary', q).textContent.trim(), acceptedAnswer: { '@type': 'Answer', text: $('div', q).textContent.trim().replace(/\s+/g, ' ') } };
      }),
    }) }));
  }

  /* ---------- ночная деревня в подвале: в окнах то зажигают, то гасят свет ---------- */

  var night = $('.night');
  if (night && !MSV.calm && 'IntersectionObserver' in window) {
    var wins = $$('.win', night);
    var timer = 0;
    new IntersectionObserver(function (e) {
      clearInterval(timer);
      if (e[0].isIntersecting) timer = setInterval(function () { wins[Math.random() * wins.length | 0].classList.toggle('off'); }, 1300);
    }).observe(night);
  }

  if (MSV.lang === 'en') setLang('en');
})();

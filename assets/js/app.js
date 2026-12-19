/* =========================================================
   经典文库 · 交互
   ---------------------------------------------------------
   路由：#/  首页（五位导师版画）
         #/marx  #/engels  #/lenin  #/stalin  #/mao  人物页
   人物生平和书目全部来自 books.js，本文件只管呈现。
   点书名 = 新标签页打开对应检索结果（官方学术库 / 公版书库）。
   ========================================================= */
(function () {
  'use strict';

  var L = window.LIBRARY;
  var root = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };

  var viewHome = $('#view-home');
  var viewFig = $('#view-fig');
  var spotsBox = $('#spots');
  var namesBox = $('#heroNames');
  var bioBox = $('#figBio');
  var worksList = $('#works');
  var workCount = $('#worksCount');
  var figName = $('#figName');
  var figMeta = $('#figMeta');
  var figTag = $('#figTag');
  var topbar = $('#topbar');

  var current = null;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- 深浅色 ---------------- */
  var THEME_KEY = 'lib-theme';
  var mq = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(name, persist) {
    root.setAttribute('data-theme', name === 'dark' ? 'dark' : 'light');
    var btn = $('#themeBtn');
    if (btn) {
      btn.setAttribute('aria-label', name === 'dark' ? '切换为浅色' : '切换为深色');
      btn.setAttribute('aria-pressed', name === 'dark' ? 'true' : 'false');
    }
    if (persist) { try { localStorage.setItem(THEME_KEY, name); } catch (e) {} }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', name === 'dark' ? '#000000' : '#fbfbfd');
  }

  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  applyTheme(saved || (mq.matches ? 'dark' : 'light'), false);

  if (mq.addEventListener) {
    mq.addEventListener('change', function (e) {
      var s = null;
      try { s = localStorage.getItem(THEME_KEY); } catch (err) {}
      if (!s) applyTheme(e.matches ? 'dark' : 'light', false);
    });
  }

  $('#themeBtn').addEventListener('click', function () {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });

  /* ---------------- 顶栏滚动状态 ---------------- */
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      if (topbar) topbar.classList.toggle('is-scrolled', window.pageYOffset > 8);
      ticking = false;
    });
  }, { passive: true });

  /* ---------------- 首页：版画热区 + 姓名 ---------------- */
  L.figures.forEach(function (f) {
    var left = f.zone[0];
    var width = f.zone[1] - f.zone[0];

    var spot = document.createElement('a');
    spot.className = 'hero__spot';
    spot.href = '#/' + f.key;
    spot.tabIndex = -1;
    spot.style.left = left + '%';
    spot.style.width = width + '%';
    spotsBox.appendChild(spot);

    var name = document.createElement('a');
    name.className = 'hero__name';
    name.href = '#/' + f.key;
    name.textContent = f.name;
    name.style.left = left + '%';
    name.style.width = width + '%';
    namesBox.appendChild(name);

    spot.addEventListener('mouseenter', function () { name.classList.add('is-hot'); });
    spot.addEventListener('mouseleave', function () { name.classList.remove('is-hot'); });
    name.addEventListener('mouseenter', function () { spot.classList.add('is-hot'); });
    name.addEventListener('mouseleave', function () { spot.classList.remove('is-hot'); });
  });

  /* ---------------- 检索地址 ---------------- */
  function b64utf8(s) {
    return btoa(unescape(encodeURIComponent(s)));
  }

  function searchUrl(b) {
    var q = b.q || b.t;
    if (b.s === 'gut') {
      return 'https://www.gutenberg.org/ebooks/search/?query=' + encodeURIComponent(q);
    }
    var expr = '(IKTE="' + q + '" OR IKPYTE="' + q + '"  OR IKST="' + q + '")';
    return 'https://www.ncpssd.org/Literature/articlelist?sType=0&search=' + encodeURIComponent(b64utf8(expr));
  }

  /* ---------------- 人物页渲染 ---------------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function paintFigure(f) {
    figName.textContent = f.name;
    figMeta.textContent = f.en + ' · ' + f.life;
    figTag.textContent = f.tag;

    bioBox.innerHTML = f.bio.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');

    worksList.innerHTML = '';
    f.books.forEach(function (b) {
      var li = document.createElement('li');
      li.innerHTML =
        '<a class="work" href="' + esc(searchUrl(b)) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="work__t">' + esc(b.t) + '</span>' +
          '<span class="work__y">' + esc(b.y) + '</span>' +
          '<svg class="work__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"></path></svg>' +
        '</a>';
      worksList.appendChild(li);
    });
    workCount.textContent = f.books.length + ' 部';
  }

  /* ---------------- 视图切换 ---------------- */
  /* 入场动画外加保险：动画被节流/禁用时，640ms 后强制回到可见终态 */
  function enterView(el) {
    if (!el || reduced) return;
    el.classList.remove('enter', 'enter-done');
    void el.offsetWidth;
    el.classList.add('enter');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('enter-done'); }, 640);
  }

  function showHome() {
    current = null;
    viewFig.hidden = true;
    viewHome.hidden = false;
    document.body.classList.remove('on-figure');
    document.body.classList.add('on-home');
    document.title = '经典文库 · 马恩列斯毛';
    enterView(viewHome);
    window.scrollTo(0, 0);
  }

  function showFigure(key) {
    var f = null;
    L.figures.forEach(function (x) { if (x.key === key) f = x; });
    if (!f) { location.hash = '#/'; return; }

    current = f;
    viewHome.hidden = true;
    viewFig.hidden = false;
    document.body.classList.add('on-figure');
    document.body.classList.remove('on-home');

    paintFigure(f);
    document.title = f.name + ' · 经典文库';
    enterView(viewFig);
    window.scrollTo(0, 0);
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    var key = (location.hash || '').replace(/^#\/?/, '').trim();
    if (key) showFigure(key); else showHome();
  }
  window.addEventListener('hashchange', route);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current) location.hash = '#/';
  });

  route();
})();

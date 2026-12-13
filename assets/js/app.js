/* =========================================================
   经典文库 · 交互
   ---------------------------------------------------------
   路由：#/  首页    #/marx  #/engels  #/lenin  #/stalin  #/mao
   书目全部来自 books.js，本文件只管呈现与筛选。
   ========================================================= */
(function () {
  'use strict';

  var L = window.LIBRARY;
  var root = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };

  var viewHome = $('#view-home');
  var viewFig = $('#view-figure');
  var figuresNav = $('#figures');
  var booksList = $('#books');
  var emptyBox = $('#empty');
  var figName = $('#figName');
  var figMeta = $('#figMeta');
  var figDesc = $('#figDesc');
  var figCount = $('#figCount');
  var searchBox = $('#q');
  var segBar = $('#seg');
  var topbar = $('#topbar');

  var current = null;      /* 当前人物对象 */
  var filterKind = 'all';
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

  /* ---------------- 首页人物卡 ---------------- */
  L.figures.forEach(function (f, i) {
    var a = document.createElement('a');
    a.className = 'fig-card';
    a.href = '#/' + f.key;
    a.setAttribute('data-key', f.key);
    a.innerHTML =
      '<span class="fig-card__idx">' + String(i + 1).padStart(2, '0') + '</span>' +
      '<span class="fig-card__char" aria-hidden="true">' + f.char + '</span>' +
      '<span class="fig-card__foot">' +
        '<span class="fig-card__name">' + f.name + '</span>' +
        '<span class="fig-card__life">' + f.en + ' · ' + f.life + '</span>' +
        '<span class="fig-card__n">' + f.books.length + ' 部</span>' +
      '</span>';
    figuresNav.appendChild(a);
  });

  var totalBooks = L.figures.reduce(function (s, f) { return s + f.books.length; }, 0);
  var totalEl = $('#homeTotal');
  if (totalEl) totalEl.textContent = totalBooks;

  /* ---------------- 书单渲染 ---------------- */
  function kindOf(book) {
    if (book.l.some(function (x) { return x.f === 'EPUB'; })) return 'download';
    if (book.l.some(function (x) { return x.f === '在线'; })) return 'read';
    return 'archive';
  }

  var KIND_LABEL = { read: '在线阅读', download: '可下载', archive: '馆藏检索' };
  var ACT_LABEL = { '在线': '在线阅读', 'EPUB': '下载 EPUB', '馆藏': '馆藏检索' };

  function buildSeg(figure) {
    var n = { all: figure.books.length, read: 0, download: 0, archive: 0 };
    figure.books.forEach(function (b) { n[kindOf(b)] += 1; });
    var items = [
      ['all', '全部', n.all],
      ['read', KIND_LABEL.read, n.read],
      ['download', KIND_LABEL.download, n.download],
      ['archive', KIND_LABEL.archive, n.archive]
    ].filter(function (it) { return it[0] === 'all' || it[2] > 0; });

    segBar.innerHTML = '';
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg__btn' + (filterKind === it[0] ? ' is-on' : '');
      b.setAttribute('data-kind', it[0]);
      b.innerHTML = it[1] + '<i>' + it[2] + '</i>';
      b.addEventListener('click', function () {
        filterKind = it[0];
        Array.prototype.forEach.call(segBar.children, function (c) {
          c.classList.toggle('is-on', c.getAttribute('data-kind') === filterKind);
        });
        paint();
      });
      segBar.appendChild(b);
    });
  }

  function paint() {
    if (!current) return;
    var q = (searchBox.value || '').trim().toLowerCase();
    var rows = current.books.filter(function (b) {
      if (filterKind !== 'all' && kindOf(b) !== filterKind) return false;
      if (!q) return true;
      return (b.t + ' ' + b.a + ' ' + b.y).toLowerCase().indexOf(q) > -1;
    });

    booksList.innerHTML = '';
    emptyBox.hidden = rows.length > 0;

    rows.forEach(function (b, i) {
      var li = document.createElement('li');
      li.className = 'book';

      var acts = b.l.map(function (x) {
        var src = L.sources[x.s] ? L.sources[x.s].name : '';
        return '<a class="pill pill--' + kindClass(x.f) + '" href="' + x.u + '"' +
               ' target="_blank" rel="noopener noreferrer"' +
               ' title="' + ACT_LABEL[x.f] + ' · 来源：' + src + (x.n ? ' · ' + x.n : '') + '">' +
               ACT_LABEL[x.f] +
               (x.n ? '<em>' + x.n + '</em>' : '') + '</a>';
      }).join('');

      var srcName = L.sources[b.l[0].s] ? L.sources[b.l[0].s].name : '';
      li.innerHTML =
        '<span class="book__idx">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="book__main">' +
          '<span class="book__title">' + b.t + '</span>' +
          '<span class="book__meta">' + b.a + ' · ' + b.y + '<span class="book__src">' + srcName + '</span></span>' +
        '</span>' +
        '<span class="book__acts">' + acts + '</span>';
      booksList.appendChild(li);
    });

    figCount.textContent = rows.length + ' / ' + current.books.length + ' 部';
  }

  function kindClass(f) {
    return f === 'EPUB' ? 'dl' : (f === '在线' ? 'rd' : 'ar');
  }

  /* ---------------- 视图切换 ---------------- */
  function showHome() {
    current = null;
    viewFig.hidden = true;
    viewHome.hidden = false;
    document.body.classList.remove('on-figure');
    document.title = '经典文库 · 马恩列斯毛';
    if (!reduced) {
      viewHome.classList.remove('enter');
      void viewHome.offsetWidth;
      viewHome.classList.add('enter');
    }
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  function showFigure(key) {
    var f = L.figures.filter(function (x) { return x.key === key; })[0];
    if (!f) { location.hash = '#/'; return; }

    current = f;
    filterKind = 'all';
    searchBox.value = '';
    viewHome.hidden = true;
    viewFig.hidden = false;
    document.body.classList.add('on-figure');

    figName.textContent = f.name;
    figMeta.innerHTML = '<span>' + f.en + '</span><span>' + f.life + '</span><span>' + f.tag + '</span>';
    figDesc.textContent = f.desc;

    var lifeCard = $('#lifeEntry');
    if (lifeCard) lifeCard.hidden = f.key !== 'mao';

    buildSeg(f);
    paint();

    document.title = f.name + ' · 经典文库';

    if (!reduced) {
      viewFig.classList.remove('enter');
      void viewFig.offsetWidth;
      viewFig.classList.add('enter');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    var key = (location.hash || '').replace(/^#\/?/, '').trim();
    if (key) showFigure(key); else showHome();
  }
  window.addEventListener('hashchange', route);

  searchBox.addEventListener('input', paint);

  /* 图内点击返回时若在页面中部，恢复到顶部 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current) location.hash = '#/';
  });

  route();
})();

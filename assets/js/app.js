/* =========================================================
   经典文库 · 交互
   ---------------------------------------------------------
   路由：#/  首页（五位导师版画，只点五个姓名进入）
         #/marx  #/engels  #/lenin  #/stalin  #/mao  人物页
   人物生平和书目全部来自 books.js。
   站内文章全文按篇拆分为 assets/js/full/<人物>/NN.js，由 FULL_INDEX 索引；
   点击时按需加载该篇全文，在站内 78% 弹窗阅读完整原文；
   其余超大书籍新标签页打开对应检索结果（官方学术库 / 公版书库）。
   ========================================================= */
(function () {
  'use strict';

  var L = window.LIBRARY;
  var FULL_INDEX = window.FULL_INDEX || {};
  var FULL_FOOT = window.FULL_FOOT || {};
  var root = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };

  var viewHome = $('#view-home');
  var viewFig = $('#view-fig');
  var namesBox = $('#heroNames');
  var bioBox = $('#figBio');
  var worksList = $('#works');
  var worksPanel = $('#worksPanel');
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
  /* 直接切换类名，不依赖 requestAnimationFrame：后台标签页或节流时也不会漏掉 */
  function syncBar() {
    if (topbar) topbar.classList.toggle('is-scrolled', window.pageYOffset > 8);
  }
  window.addEventListener('scroll', syncBar, { passive: true });
  syncBar();

  /* ---------------- 首页：只有五个姓名可点，头像不参与交互 ---------------- */
  /* 五个姓名严格等宽：每个占 20%，间隔自然一致 */
  L.figures.forEach(function (f, i) {
    var name = document.createElement('a');
    name.className = 'hero__name';
    name.href = '#/' + f.key;
    name.textContent = f.name;
    name.style.left = (i * 20) + '%';
    name.style.width = '20%';
    namesBox.appendChild(name);
  });

  /* ---------------- 检索地址（改书源只动这一个函数） ---------------- */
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

  /* ---------------- 站内短文弹窗（78% 居中，带进出场动画） ---------------- */
  var reader = $('#reader');
  var readerPanel = $('#readerPanel');
  var readerScroll = $('#readerScroll');
  var readerMeta = $('#readerMeta');
  var readerWinTitle = $('#readerWinTitle');
  var readerWinBy = $('#readerWinBy');
  var readerTitle = $('#readerTitle');
  var readerByline = $('#readerByline');
  var readerBody = $('#readerBody');
  var readerFoot = $('#readerFoot');
  var readerOpen = false;
  var readerTimer = null;
  var readerSettleTimer = null;
  var lastFocus = null;

  var fullState = {};
  var fullQueue = {};

  function fullBody(b) {
    return (window.FULLTEXT && window.FULLTEXT[b.t]) || null;
  }

  function hasInSite(f, b) {
    return !!(f && FULL_INDEX[f.key] && FULL_INDEX[f.key][b.t]);
  }

  function loadFullSrc(src, cb) {
    var st = fullState[src];
    if (st === 'ok') { cb(true); return; }
    if (st === 'err') { cb(false); return; }
    if (st === 'loading') { fullQueue[src].push(cb); return; }
    fullState[src] = 'loading';
    fullQueue[src] = [cb];
    function finish(ok) {
      fullState[src] = ok ? 'ok' : 'err';
      var q = fullQueue[src] || [];
      delete fullQueue[src];
      q.forEach(function (fn) { try { fn(ok); } catch (e) {} });
    }
    var script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = function () { finish(true); };
    script.onerror = function () { finish(false); };
    document.head.appendChild(script);
  }

  function ensureFull(f, b, cb) {
    if (!hasInSite(f, b)) { cb(false); return; }
    if (fullBody(b)) { cb(true); return; }
    loadFullSrc(FULL_INDEX[f.key][b.t], function () { cb(!!fullBody(b)); });
  }

  function openReader(f, b) {
    var body = fullBody(b);
    if (!body || !body.length) return;
    lastFocus = document.activeElement;
    readerMeta.textContent = '站内阅读';
    readerTitle.textContent = b.t;
    readerByline.textContent = (b.a || f.name) + ' · ' + (b.y || '');
    readerWinTitle.textContent = b.t;
    readerWinTitle.title = b.t;
    readerWinBy.textContent = (b.a || f.name) + ' · ' + (b.y || '');
    readerBody.innerHTML = body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    readerFoot.textContent = FULL_FOOT[f.key] || '全文';

    clearTimeout(readerTimer);
    reader.hidden = false;
    void reader.offsetWidth;
    reader.classList.add('is-open');
    root.classList.add('reader-open');
    readerOpen = true;
    readerScroll.scrollTop = 0;
    try { readerPanel.focus({ preventScroll: true }); } catch (e) { readerPanel.focus(); }
    /* 兜底：若过渡动画被节流卡在初始帧，700ms 后直接落到终态，保证弹窗一定可见 */
    clearTimeout(readerSettleTimer);
    readerSettleTimer = setTimeout(function () {
      if (!readerOpen) return;
      if (parseFloat(getComputedStyle(readerPanel).opacity) < 0.99) {
        reader.classList.add('is-settled');
      }
    }, 700);
  }

  function closeReader(instant) {
    if (!readerOpen) return;
    readerOpen = false;
    clearTimeout(readerSettleTimer);
    if (reader.classList.contains('is-settled')) {
      reader.classList.remove('is-settled');
      void readerPanel.offsetWidth;
    }
    reader.classList.remove('is-open');
    root.classList.remove('reader-open');
    clearTimeout(readerTimer);
    if (instant) {
      reader.hidden = true;
    } else {
      readerTimer = setTimeout(function () { reader.hidden = true; }, reduced ? 0 : 420);
    }
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocus = null;
  }

  worksList.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-read]') : null;
    if (!btn || !current) return;
    var idx = parseInt(btn.getAttribute('data-read'), 10);
    var b = current.books[idx];
    var f = current;
    if (!b || !hasInSite(f, b)) return;
    e.preventDefault();
    ensureFull(f, b, function (ok) {
      if (ok && current === f) openReader(f, b);
    });
  });
  $('#readerClose').addEventListener('click', function () { closeReader(); });
  reader.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('reader__scrim')) closeReader();
  });
  reader.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var items = readerPanel.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])');
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === readerPanel)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  });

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
    f.books.forEach(function (b, idx) {
      var li = document.createElement('li');
      var read = hasInSite(f, b);
      var inner =
        '<span class="work__t">' + esc(b.t) + '</span>' +
        (read ? '<span class="work__badge">站内</span>' : '') +
        '<span class="work__y">' + esc(b.y) + '</span>' +
        (read
          ? '<svg class="work__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>'
          : '<svg class="work__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"></path></svg>');
      if (read) {
        li.innerHTML = '<button class="work work--read" type="button" data-read="' + idx + '" aria-haspopup="dialog">' + inner + '</button>';
      } else {
        li.innerHTML = '<a class="work" href="' + esc(searchUrl(b)) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>';
      }
      worksList.appendChild(li);
    });
    workCount.textContent = f.books.length + ' 部';
    if (worksPanel) worksPanel.scrollTop = 0;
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
    if (readerOpen) closeReader(true);
    var key = (location.hash || '').replace(/^#\/?/, '').trim();
    if (key) showFigure(key); else showHome();
  }
  window.addEventListener('hashchange', route);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (readerOpen) { closeReader(); return; }
    if (current) location.hash = '#/';
  });

  route();
})();

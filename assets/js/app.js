/* =========================================================
   经典文库 · 交互
   ---------------------------------------------------------
   路由：#/  首页（五位导师版画，只点五个姓名进入）
         #/marx  #/engels  #/lenin  #/stalin  #/mao  人物页
   人物生平和书目全部来自 books.js。
   站内文章全文按篇拆分为 assets/js/full/<人物>/NN.js，由 FULL_INDEX 索引；
   点击后窗口立即弹出并显示加载态，全文按需载入后无跳动替换（空暇时也会提前载入）。
   阅读窗口支持：78% 居中 / 绿灯全屏 / 黄灯最小化为右下角药丸 / 红灯关闭。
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

  /* ---------------- 站内文章弹窗：78% 窗口 / 全屏 / 药丸最小化 ---------------- */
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
  var readerPill = $('#readerPill');
  var readerPillTitle = $('#readerPillTitle');
  var readerMin = $('#readerMin');
  var readerMax = $('#readerMax');

  var readerOpen = false;
  var readerMode = 'normal';      // normal | full | mini
  var readerBook = null;          // { f, b }
  var readerRenderToken = 0;
  var readerTimer = null;
  var readerSettleTimer = null;
  var miniTimer = null;
  var miniUiTimer = null;
  var wasFullBeforeMini = false;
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
    if (st === 'loading') { fullQueue[src].push(cb); return; }
    fullState[src] = 'loading';
    fullQueue[src] = [cb];
    function finish(ok) {
      if (ok) fullState[src] = 'ok'; else delete fullState[src];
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

  /* 空闲时把当前人物页的全部全文逐篇提前载入：首次点击也不必等网络 */
  var prefetchToken = 0;
  function idle(fn, timeout) {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: timeout || 1200 });
    else setTimeout(fn, 120);
  }
  function prefetchFigure(f) {
    var map = FULL_INDEX[f.key];
    if (!map) return;
    var token = ++prefetchToken;
    var titles = Object.keys(map);
    var i = 0;
    function next() {
      if (token !== prefetchToken) return;
      /* 正在阅读时不抢主线程，最小化或关闭后继续 */
      if (readerOpen && readerMode !== 'mini') { idle(next, 900); return; }
      while (i < titles.length) {
        var src = map[titles[i++]];
        if (!fullState[src]) {
          loadFullSrc(src, function () {});
          idle(next, 900);
          return;
        }
      }
    }
    idle(next, 1800);
  }

  function clearBody() {
    readerBody.className = 'reader__body';
    readerBody.removeAttribute('aria-busy');
    readerBody.textContent = '';
  }

  function showLoading() {
    readerRenderToken++;
    clearBody();
    readerBody.className = 'reader__body is-loading';
    readerBody.setAttribute('aria-busy', 'true');
    var note = document.createElement('p');
    note.className = 'reader__loadnote';
    note.textContent = '正在加载全文…';
    readerBody.appendChild(note);
    var skel = document.createElement('div');
    skel.className = 'skel';
    skel.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 6; i++) skel.appendChild(document.createElement('span'));
    readerBody.appendChild(skel);
    readerFoot.hidden = true;
    readerFoot.textContent = '';
  }

  function showLoadError(rec) {
    readerRenderToken++;
    clearBody();
    readerBody.className = 'reader__body is-loading';
    var note = document.createElement('p');
    note.className = 'reader__loadnote';
    note.textContent = '全文加载失败，请检查网络后重试。';
    readerBody.appendChild(note);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'reader__retry';
    btn.textContent = '重新加载';
    btn.addEventListener('click', function () {
      if (readerBook !== rec) return;
      showLoading();
      startLoad(rec);
    });
    readerBody.appendChild(btn);
    readerFoot.hidden = true;
  }

  function renderArticleBody(paras) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < paras.length; i++) {
      var p = document.createElement('p');
      p.textContent = paras[i];
      frag.appendChild(p);
    }
    clearBody();
    readerBody.appendChild(frag);
  }

  /* 等弹窗动画起跑后再把大段正文放进 DOM，避免阻塞第一帧过渡 */
  function scheduleFill(rec) {
    var token = ++readerRenderToken;
    var ran = false;
    function run() {
      if (ran) return;
      ran = true;
      if (token !== readerRenderToken) return;
      if (!readerOpen || readerBook !== rec) return;
      var body = fullBody(rec.b);
      if (!body || !body.length) return;
      renderArticleBody(body);
      readerFoot.hidden = false;
      readerFoot.textContent = FULL_FOOT[rec.f.key] || '全文';
    }
    requestAnimationFrame(function () { requestAnimationFrame(run); });
    setTimeout(run, 150);
  }

  function startLoad(rec) {
    var f = rec.f, b = rec.b;
    loadFullSrc(FULL_INDEX[f.key][b.t], function (ok) {
      if (readerBook !== rec) return;
      if (!ok || !fullBody(b)) { if (readerOpen) showLoadError(rec); return; }
      scheduleFill(rec);
    });
  }

  function resetReaderVisual() {
    clearTimeout(readerTimer);
    clearTimeout(readerSettleTimer);
    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);
    reader.classList.remove('is-open', 'is-full', 'is-mini', 'is-mini-done', 'is-settled');
    readerPanel.style.transform = '';
    readerPanel.style.transition = '';
    readerPanel.style.transformOrigin = '';
    if (readerPill) {
      readerPill.classList.remove('is-on');
      readerPill.setAttribute('aria-hidden', 'true');
      readerPill.tabIndex = -1;
    }
    root.classList.remove('reader-open');
  }

  function setHeader(f, b) {
    readerMeta.textContent = '站内阅读';
    readerTitle.textContent = b.t;
    readerByline.textContent = (b.a || f.name) + ' · ' + (b.y || '');
    readerWinTitle.textContent = b.t;
    readerWinTitle.title = b.t;
    readerWinBy.textContent = (b.a || f.name) + ' · ' + (b.y || '');
    readerMax.setAttribute('aria-label', '进入全屏');
    readerMax.setAttribute('aria-pressed', 'false');
  }

  function openReader(f, b) {
    if (!hasInSite(f, b)) return;
    resetReaderVisual();
    reader.hidden = true;

    var rec = { f: f, b: b };
    readerBook = rec;
    wasFullBeforeMini = false;
    lastFocus = document.activeElement;
    setHeader(f, b);
    readerScroll.scrollTop = 0;

    var body = fullBody(b);
    if (body && body.length) { clearBody(); readerFoot.hidden = true; }
    else showLoading();

    reader.hidden = false;
    void reader.offsetWidth;
    reader.classList.add('is-open');
    readerMode = 'normal';
    readerOpen = true;
    root.classList.add('reader-open');
    try { readerPanel.focus({ preventScroll: true }); } catch (e) { readerPanel.focus(); }

    if (body && body.length) scheduleFill(rec);
    else startLoad(rec);

    /* 兜底：若过渡动画被节流卡在初始帧，700ms 后直接落到终态，保证弹窗一定可见 */
    clearTimeout(readerSettleTimer);
    readerSettleTimer = setTimeout(function () {
      if (!readerOpen || readerMode === 'mini') return;
      if (parseFloat(getComputedStyle(readerPanel).opacity) < 0.99) {
        reader.classList.add('is-settled');
      }
    }, 700);
  }

  function closeReader(instant) {
    if (!readerOpen) return;
    var visible = readerMode !== 'mini';
    readerOpen = false;
    readerBook = null;
    readerRenderToken++;
    clearTimeout(readerSettleTimer);
    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);
    readerMode = 'normal';
    wasFullBeforeMini = false;

    if (reader.classList.contains('is-settled')) {
      reader.classList.remove('is-settled');
      void readerPanel.offsetWidth;
    }
    reader.classList.remove('is-full', 'is-mini', 'is-mini-done');
    readerPanel.style.transform = '';
    readerPill.classList.remove('is-on');
    readerPill.setAttribute('aria-hidden', 'true');
    readerPill.tabIndex = -1;
    readerMeta.textContent = '站内阅读';
    readerMax.setAttribute('aria-label', '进入全屏');
    readerMax.setAttribute('aria-pressed', 'false');
    reader.classList.remove('is-open');
    root.classList.remove('reader-open');

    clearTimeout(readerTimer);
    if (instant || !visible) {
      reader.hidden = true;
    } else {
      readerTimer = setTimeout(function () { reader.hidden = true; }, reduced ? 0 : 420);
    }
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocus = null;
  }

  /* 绿灯：78% 窗口 ↔ 全屏。用 FLIP：布局瞬间切到目标尺寸，再以合成层 transform 补间 */
  function setFullscreen(on) {
    if (!readerOpen || readerMode === 'mini') return;
    var want = typeof on === 'boolean' ? on : readerMode !== 'full';
    if ((readerMode === 'full') === want) return;

    var oldRect = readerPanel.getBoundingClientRect();
    reader.classList.remove('is-settled');
    readerPanel.style.transition = 'none';
    reader.classList.toggle('is-full', want);
    readerMode = want ? 'full' : 'normal';
    var newRect = readerPanel.getBoundingClientRect();
    var dx = (oldRect.left + oldRect.width / 2) - (newRect.left + newRect.width / 2);
    var dy = (oldRect.top + oldRect.height / 2) - (newRect.top + newRect.height / 2);
    var sx = oldRect.width / newRect.width;
    var sy = oldRect.height / newRect.height;
    readerPanel.style.transformOrigin = 'center center';
    readerPanel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    void readerPanel.offsetWidth;
    readerPanel.style.transition = '';
    readerPanel.style.transform = '';

    readerMax.setAttribute('aria-label', want ? '还原窗口' : '进入全屏');
    readerMax.setAttribute('aria-pressed', want ? 'true' : 'false');
    readerMeta.textContent = want ? '全屏阅读' : '站内阅读';
  }

  /* 黄灯：窗口整体缩成右下角药丸，页面恢复可滚动、可点击 */
  function minimizeReader() {
    if (!readerOpen || readerMode === 'mini') return;
    wasFullBeforeMini = readerMode === 'full';
    var rec = readerBook;
    readerPillTitle.textContent = rec ? rec.b.t : '阅读窗口';
    readerPill.setAttribute('aria-label', '恢复阅读窗口：' + (rec ? rec.b.t : ''));

    var pr = readerPanel.getBoundingClientRect();
    /* 药丸此刻透明但已在右下角布局；先去掉它自身的入场位移再量最终位置 */
    readerPill.style.transition = 'none';
    if (!readerPill.classList.contains('is-on')) readerPill.style.transform = 'none';
    var tr = readerPill.getBoundingClientRect();
    readerPill.style.transition = '';
    readerPill.style.transform = '';

    var dx = (tr.left + tr.width / 2) - (pr.left + pr.width / 2);
    var dy = (tr.top + tr.height / 2) - (pr.top + pr.height / 2);
    var sx = tr.width / pr.width;
    var sy = tr.height / pr.height;

    clearTimeout(readerSettleTimer);
    reader.classList.remove('is-settled');
    reader.classList.add('is-mini');
    readerMode = 'mini';
    readerPanel.style.transformOrigin = 'center center';
    readerPanel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    root.classList.remove('reader-open');

    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);
    if (reduced) {
      reader.classList.add('is-mini-done');
      readerPill.classList.add('is-on');
      readerPill.removeAttribute('aria-hidden');
      readerPill.tabIndex = 0;
      return;
    }
    /* 先让窗口缩向药丸，药丸随后浮现，最后隐藏窗口层 */
    miniUiTimer = setTimeout(function () {
      if (readerMode !== 'mini') return;
      readerPill.classList.add('is-on');
      readerPill.removeAttribute('aria-hidden');
      readerPill.tabIndex = 0;
    }, 360);
    miniTimer = setTimeout(function () {
      if (readerMode !== 'mini') return;
      reader.classList.add('is-mini-done');
    }, 520);
  }

  /* 点击药丸：从右下角平滑放大回原来的窗口（若最小化前是全屏则回到全屏） */
  function restoreReader() {
    if (!readerOpen || readerMode !== 'mini') return;
    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);
    readerPill.classList.remove('is-on');
    readerPill.setAttribute('aria-hidden', 'true');
    readerPill.tabIndex = -1;
    reader.classList.remove('is-mini-done');
    void readerPanel.offsetWidth;
    reader.classList.remove('is-mini');
    readerMode = wasFullBeforeMini ? 'full' : 'normal';
    root.classList.add('reader-open');
    void readerPanel.offsetWidth;
    readerPanel.style.transform = '';
    wasFullBeforeMini = false;
    try { readerPanel.focus({ preventScroll: true }); } catch (e) { readerPanel.focus(); }
  }

  worksList.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-read]') : null;
    if (!btn || !current) return;
    var idx = parseInt(btn.getAttribute('data-read'), 10);
    var b = current.books[idx];
    var f = current;
    if (!b || !hasInSite(f, b)) return;
    e.preventDefault();
    openReader(f, b);
  });

  /* 鼠标悬停 / 手指按下 / 键盘聚焦时就把该篇全文预热，点击基本零等待 */
  function warmFull(e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-read]') : null;
    if (!btn || !current) return;
    var b = current.books[parseInt(btn.getAttribute('data-read'), 10)];
    if (!b || !hasInSite(current, b) || fullBody(b)) return;
    loadFullSrc(FULL_INDEX[current.key][b.t], function () {});
  }
  worksList.addEventListener('pointerover', warmFull, { passive: true });
  worksList.addEventListener('touchstart', warmFull, { passive: true });
  worksList.addEventListener('focusin', warmFull);

  $('#readerClose').addEventListener('click', function () { closeReader(); });
  readerMin.addEventListener('click', minimizeReader);
  readerMax.addEventListener('click', function () { setFullscreen(); });
  readerPill.addEventListener('click', restoreReader);
  reader.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('reader__scrim')) closeReader();
  });
  reader.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || readerMode === 'mini') return;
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
    prefetchFigure(f);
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
    if (readerOpen) {
      if (readerMode === 'mini') { restoreReader(); return; }
      if (readerMode === 'full') { setFullscreen(false); return; }
      closeReader();
      return;
    }
    if (current) location.hash = '#/';
  });

  route();
})();

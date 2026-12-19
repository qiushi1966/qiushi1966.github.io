/* =========================================================
   经典文库 · 交互
   ---------------------------------------------------------
   路由：#/  首页（五位导师版画，只点五个姓名进入）
         #/marx  #/engels  #/lenin  #/stalin  #/mao  人物页
   人物生平和书目全部来自 books.js。
   站内文章全文按篇拆分为 assets/js/full/<人物>/NN.js，由 FULL_INDEX 索引；
   点击后窗口立即弹出并显示加载态，全文按需载入后无跳动替换（空暇时也会提前载入）。
   阅读窗口支持：78% 居中 / 绿灯全屏 / 黄灯最小化为右下角迷你窗口托盘
   （托盘最多同时收 3 篇，超出时最旧的一篇自动关闭；点哪个迷你窗口就还原哪篇）。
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
    if (typeof dm !== 'undefined' && dm && dm.running) dmBuildSprites();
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

  /* ---------------- 首页背景弹幕 ----------------
     单张 Canvas 渲染 200 条循环弹幕：
     · 内存最低：只有一张 1x 分辨率的画布（约 W×H×4 字节），12 句文字预渲染成小 sprite 复用，不建 200 个 DOM 层；
       关闭开关 / 离开首页 / 切到后台标签页都会停掉 rAF；关闭开关与离开首页还会销毁画布、释放位图内存。
     · 中间五位导师版画区域用 evenodd 裁剪切掉，弹幕被完全挡住，不会从版画底下透出来。
     · 顶栏按钮可随时开关，选择记在 localStorage（默认开启）。 */
  var DM_KEY = 'lib-danmaku';
  var DM_COUNT = 200;
  var DM_LINES = [
    '阶级斗争', '一万年太久 只争朝夕', '资产阶级法权', '共产主义',
    '萧瑟秋风今又是 换了人间', '歌未竟 东方白',
    '全世界无产者 联合起来', '星星之火 可以燎原', '雄关漫道真如铁 而今迈步从头越',
    '天若有情天亦老 人间正道是沧桑', '数风流人物 还看今朝', '为人民服务'
  ];
  var dmBox = $('#danmaku');
  var dmBtn = $('#danmakuBtn');
  var dmOn = true;
  try { dmOn = localStorage.getItem(DM_KEY) !== '0'; } catch (e) {}
  if (reduced) dmOn = false;

  var dm = {
    canvas: null, ctx: null, raf: 0, running: false,
    W: 0, H: 0, alpha: 0.09, size: 16, itemGap: 24,
    sprites: [], lanes: [], hole: null,
    last: 0, home: false
  };
  var dmHomeTimer = null;
  var dmResizeTimer = null;

  function dmSyncBtn() {
    if (!dmBtn) return;
    var label = dmOn ? '关闭弹幕' : '开启弹幕';
    dmBtn.setAttribute('aria-pressed', dmOn ? 'true' : 'false');
    dmBtn.setAttribute('aria-label', label);
    dmBtn.title = label;
  }

  function dmBuildSprites(size) {
    var dark = root.getAttribute('data-theme') === 'dark';
    var color = dark ? '#f5f5f7' : '#1d1d1f';
    dm.alpha = dark ? 0.09 : 0.075;
    size = size || dm.size || 16;
    dm.size = size;
    dm.itemGap = Math.max(16, size * 1.5);   /* 同一行相邻两条之间的最小空隙（保证不重叠） */
    var gap = size * 0.15;
    var font = '500 ' + size + 'px -apple-system, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", sans-serif';
    var mctx = dm.ctx;
    mctx.font = font;
    dm.sprites = DM_LINES.map(function (text) {
      var w = 0, i, ch;
      for (i = 0; i < text.length; i++) w += mctx.measureText(text.charAt(i)).width + gap;
      w -= gap;
      var c = document.createElement('canvas');
      c.width = Math.ceil(w) + 2;
      c.height = Math.ceil(size * 1.6);
      var g = c.getContext('2d');
      g.font = font;
      g.textBaseline = 'middle';
      g.fillStyle = color;
      var x = 1;
      for (i = 0; i < text.length; i++) {
        ch = text.charAt(i);
        g.fillText(ch, x, c.height / 2);
        x += g.measureText(ch).width + gap;
      }
      return { el: c, w: c.width };
    });
  }

  /* 选字号与轨道数：从 16px 往下试，取能让 200 条同时在屏且互不重叠的最大字号；
     实在放不下（窄手机屏）就用最小字号，200 条仍在同一批轨道里排队循环，位置约束保证永不重叠 */
  function dmChooseLayout() {
    var W = dm.W, H = dm.H, lines = DM_LINES;
    var pick = null;
    for (var size = 16; size >= 11; size -= 0.5) {
      var cg = size * 0.15, maxW = 0, i, w;
      for (i = 0; i < lines.length; i++) {
        w = lines[i].length * (size + cg) - cg;
        if (w > maxW) maxW = w;
      }
      var G = Math.max(16, size * 1.5);
      var perLane = Math.max(1, Math.floor((W + maxW) / (maxW + G)));
      var lanes = Math.max(1, Math.floor((H - 10) / (size + 6)));
      pick = { size: size, lanes: lanes, perLane: perLane };
      if (lanes * perLane >= DM_COUNT) break;
    }
    return pick;
  }

  /* 轨道式排布：每条轨道同速，轨道内相邻两条横坐标间距恒 >= 字宽 + 空隙；
     行高 = 字号 + 6px 以上，行与行竖向也不会叠在一起 */
  function dmSeedItems(lay) {
    dm.lanes = [];
    var N = DM_COUNT, L = lay.lanes, W = dm.W, H = dm.H, G = dm.itemGap;
    var base = Math.floor(N / L), rem = N % L;
    var pitch = (H - 6) / L;
    var idx = 0, l, k;
    for (l = 0; l < L; l++) {
      var n = base + (l < rem ? 1 : 0);
      var lane = { y: 3 + pitch * (l + 0.5), v: 30 + Math.random() * 34, items: [] };
      var right = W - Math.random() * (W * 0.35);   /* 从右往左按每条自身宽度排开，间隙恒 >= G */
      for (k = 0; k < n; k++) {
        var sp = dm.sprites[idx % dm.sprites.length];
        idx++;
        var ix = right - sp.w;
        lane.items.push({ s: sp, x: ix });
        right = ix - G - Math.random() * (W * 0.05);
      }
      dm.lanes.push(lane);
    }
  }

  /* 中间禁区（五位导师版画 + 五个姓名所在的 .hero 整块）：相对画布坐标；弹幕经过这里会被完全裁掉 */
  function dmMeasureHole() {
    var art = document.querySelector('.hero');
    if (!art || !dm.canvas) { dm.hole = null; return; }
    var cr = dm.canvas.getBoundingClientRect();
    var ar = art.getBoundingClientRect();
    if (!ar.width || !ar.height) { dm.hole = null; return; }
    dm.hole = { x: ar.left - cr.left, y: ar.top - cr.top, w: ar.width, h: ar.height };
  }

  function dmResize() {
    if (!dmBox || !dm.canvas) return;
    var W = dmBox.clientWidth || document.documentElement.clientWidth;
    var H = dmBox.clientHeight || window.innerHeight;
    if (W === dm.W && H === dm.H) return;
    dm.W = W; dm.H = H;
    dm.canvas.width = W;              /* 1x 分辨率：单层位图，Retina 下也只有约 W×H×4 字节 */
    dm.canvas.height = H;
    var lay = dmChooseLayout();
    dmBuildSprites(lay.size);
    dmSeedItems(lay);
    dmMeasureHole();
    dmPaint(0);                       /* 改尺寸会清空画布，立刻补画一帧，rAF 被节流时也不留白 */
  }

  function dmPaint(dt) {
    var ctx = dm.ctx;
    if (!ctx) return;
    var W = dm.W, H = dm.H;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (dm.hole && dm.hole.w > 0) {
      var h = dm.hole;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.rect(h.x, h.y, h.w, h.h);
      ctx.clip('evenodd');
    }
    ctx.globalAlpha = dm.alpha;
    var lanes = dm.lanes, G = dm.itemGap, l, i, j, it, jt, lane, its, maxR, r;
    for (l = 0; l < lanes.length; l++) {
      lane = lanes[l];
      its = lane.items;
      var dv = lane.v * dt;
      for (i = 0; i < its.length; i++) {
        it = its[i];
        it.x -= dv;
        if (it.x + it.s.w < -4) {
          /* 滑出左边后回到该行最右一条的右侧（至少离开屏幕右缘再进场），间距不足就排队等下一轮 */
          maxR = -1e9;
          for (j = 0; j < its.length; j++) {
            if (j === i) continue;
            jt = its[j];
            r = jt.x + jt.s.w;
            if (r > maxR) maxR = r;
          }
          it.x = Math.max(W + 2, maxR + G);
        }
        ctx.drawImage(it.s.el, it.x | 0, (lane.y - it.s.el.height / 2) | 0);
      }
    }
    ctx.restore();
  }

  function dmFrame(ts) {
    if (!dm.running) return;
    if (!dm.last) dm.last = ts;
    var dt = Math.min(0.05, (ts - dm.last) / 1000);
    dm.last = ts;
    dmPaint(dt);
    dm.raf = requestAnimationFrame(dmFrame);
  }

  function dmStart() {
    if (!dmOn || reduced || !dm.home || !dmBox || dm.running) return;
    if (!dm.canvas) {
      dm.canvas = document.createElement('canvas');
      dm.canvas.setAttribute('aria-hidden', 'true');
      dmBox.appendChild(dm.canvas);
      dm.ctx = dm.canvas.getContext('2d');
    }
    dm.W = 0; dm.H = 0;
    dmResize();
    dm.last = 0;
    dm.running = true;
    dmPaint(0);                       /* 先同步画一帧：首屏立即可见 */
    dm.raf = requestAnimationFrame(dmFrame);
    clearTimeout(dmHomeTimer);
    dmHomeTimer = setTimeout(dmMeasureHole, 720);
  }

  function dmStop() {
    dm.running = false;
    if (dm.raf) cancelAnimationFrame(dm.raf);
    dm.raf = 0;
    clearTimeout(dmHomeTimer);
    dm.lanes = [];
    dm.sprites = [];
    dm.hole = null;
    if (dm.canvas) {
      dm.canvas.width = 0;            /* 释放整张位图画布的内存 */
      dm.canvas.height = 0;
      if (dm.canvas.parentNode) dm.canvas.parentNode.removeChild(dm.canvas);
      dm.canvas = null;
      dm.ctx = null;
    }
    dm.W = 0; dm.H = 0;
  }

  function dmSync() {
    dmSyncBtn();
    if (dm.home && dmOn) dmStart(); else dmStop();
  }

  if (dmBtn) {
    dmSyncBtn();
    dmBtn.addEventListener('click', function () {
      dmOn = !dmOn;
      try { localStorage.setItem(DM_KEY, dmOn ? '1' : '0'); } catch (e) {}
      dmSync();
    });
  }
  window.addEventListener('resize', function () {
    if (!dm.running) return;
    clearTimeout(dmResizeTimer);
    dmResizeTimer = setTimeout(dmResize, 150);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (dm.running) {
        dm.running = false;
        if (dm.raf) cancelAnimationFrame(dm.raf);
        dm.raf = 0;
      }
    } else if (dm.home && dmOn && !dm.running) {
      dmStart();
    }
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

  /* ---------------- 站内文章弹窗：78% 窗口 / 全屏 / 托盘最小化 ---------------- */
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
  var readerMin = $('#readerMin');
  var readerMax = $('#readerMax');
  var dock = $('#readerDock');

  var MAX_MINI = 3;
  var readerOpen = false;        // 当前是否有在屏阅读窗口
  var readerMode = 'normal';     // normal | full
  var readerBook = null;         // { f, b } 当前在屏阅读的文章
  var readerRenderToken = 0;
  var readerTimer = null;
  var readerSettleTimer = null;
  var miniTimer = null;
  var miniUiTimer = null;
  var flyTimer = null;
  var dockHideTimer = null;
  var lastFocus = null;
  var minis = [];                // 已最小化的窗口：{ id, rec, full, scrollTop }
  var miniSeq = 0;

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
      /* 正在阅读时不抢主线程，关窗或最小化后继续 */
      if (readerOpen) { idle(next, 900); return; }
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
  function scheduleFill(rec, scrollTop) {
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
      /* 从托盘还原时回到最小化前的阅读进度 */
      if (scrollTop) {
        readerScroll.scrollTop = scrollTop;
        requestAnimationFrame(function () {
          if (readerOpen && readerBook === rec) readerScroll.scrollTop = scrollTop;
        });
      }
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
    clearTimeout(flyTimer);
    reader.classList.remove('is-open', 'is-full', 'is-mini', 'is-mini-done', 'is-settled', 'is-flying');
    readerPanel.style.transform = '';
    readerPanel.style.transition = '';
    readerPanel.style.transformOrigin = '';
    readerPanel.style.borderRadius = '';
    readerPanel.style.opacity = '';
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

  /* 兜底：若过渡动画被节流卡在初始帧，700ms 后直接落到终态，保证弹窗一定可见 */
  function armSettle() {
    clearTimeout(readerSettleTimer);
    readerSettleTimer = setTimeout(function () {
      if (!readerOpen) return;
      if (parseFloat(getComputedStyle(readerPanel).opacity) < 0.99) {
        reader.classList.add('is-settled');
      }
    }, 580);
  }

  function applyModeUi() {
    var full = readerMode === 'full';
    readerMax.setAttribute('aria-label', full ? '还原窗口' : '进入全屏');
    readerMax.setAttribute('aria-pressed', full ? 'true' : 'false');
    readerMeta.textContent = full ? '全屏阅读' : '站内阅读';
  }

  /* 托盘在阅读窗口打开时淡出，关窗 / 最小化后重新出现 */
  function syncDockAway() {
    dock.classList.toggle('is-away', readerOpen);
  }

  function openReader(f, b) {
    if (!hasInSite(f, b)) return;
    if (readerOpen) closeReader(true);
    resetReaderVisual();
    reader.hidden = true;

    var rec = { f: f, b: b };
    readerBook = rec;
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
    syncDockAway();
    try { readerPanel.focus({ preventScroll: true }); } catch (e) { readerPanel.focus(); }

    if (body && body.length) scheduleFill(rec);
    else startLoad(rec);
    armSettle();
  }

  function closeReader(instant) {
    if (!readerOpen) return;
    readerOpen = false;
    readerBook = null;
    readerRenderToken++;
    clearTimeout(readerSettleTimer);
    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);
    readerMode = 'normal';

    if (reader.classList.contains('is-settled')) {
      reader.classList.remove('is-settled');
      void readerPanel.offsetWidth;
    }
    clearTimeout(flyTimer);
    reader.classList.remove('is-full', 'is-mini', 'is-mini-done', 'is-flying');
    readerPanel.style.transform = '';
    readerPanel.style.borderRadius = '';
    readerPanel.style.opacity = '';
    readerMeta.textContent = '站内阅读';
    readerMax.setAttribute('aria-label', '进入全屏');
    readerMax.setAttribute('aria-pressed', 'false');
    reader.classList.remove('is-open');
    root.classList.remove('reader-open');
    syncDockAway();

    clearTimeout(readerTimer);
    if (instant) {
      reader.hidden = true;
    } else {
      readerTimer = setTimeout(function () { reader.hidden = true; }, reduced ? 0 : 340);
    }
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocus = null;
  }

  /* 绿灯：78% 窗口 ↔ 全屏。用 FLIP：布局瞬间切到目标尺寸，再以合成层 transform 补间 */
  function setFullscreen(on) {
    if (!readerOpen) return;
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

    applyModeUi();
  }

  /* ---------------- 黄灯：最小化为右下角托盘里的迷你窗口 ---------------- */
  function buildMiniItem(m) {
    var item = document.createElement('div');
    item.className = 'dock__item';
    item.setAttribute('data-mini', m.id);

    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'dock__card';
    card.title = m.rec.b.t + ' · ' + (m.rec.b.a || m.rec.f.name) + ' · ' + (m.rec.b.y || '');
    card.setAttribute('aria-label', '还原阅读：' + m.rec.b.t + '（' + (m.rec.b.a || m.rec.f.name) + '）');
    var title = document.createElement('span');
    title.className = 'dock__title';
    title.textContent = m.rec.b.t;
    card.appendChild(title);

    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'dock__x';
    x.setAttribute('aria-label', '关闭：' + m.rec.b.t);
    x.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"></path></svg>';

    item.appendChild(card);
    item.appendChild(x);
    return item;
  }

  function miniItem(id) {
    return dock.querySelector('[data-mini="' + id + '"]');
  }

  /* 重建托盘：剩下的卡片用 FLIP 滑到新位置；measureId 对应的卡片先隐形占位并返回它的落点 */
  function renderDock(measureId) {
    var prev = {};
    Array.prototype.forEach.call(dock.children, function (el) {
      prev[el.getAttribute('data-mini')] = el.getBoundingClientRect();
    });
    dock.textContent = '';
    var measured = null;
    minis.forEach(function (m) {
      var item = buildMiniItem(m);
      dock.appendChild(item);
      if (m.id === measureId) measured = item;
    });
    clearTimeout(dockHideTimer);
    if (!minis.length) {
      dock.classList.remove('is-on', 'is-away');
      dockHideTimer = setTimeout(function () {
        if (!minis.length) dock.hidden = true;
      }, 300);
      return null;
    }
    dock.hidden = false;
    void dock.offsetWidth;
    dock.classList.add('is-on');
    dock.classList.toggle('is-away', readerOpen);

    var target = null;
    if (measured) {
      target = measured.getBoundingClientRect();
      measured.classList.add('is-pre');
    }
    Array.prototype.forEach.call(dock.children, function (el) {
      if (el === measured) return;
      var oldR = prev[el.getAttribute('data-mini')];
      if (!oldR) {
        el.classList.add('is-pre');
        void el.offsetWidth;
        el.classList.remove('is-pre');
        return;
      }
      var newR = el.getBoundingClientRect();
      var dx = oldR.left - newR.left;
      var dy = oldR.top - newR.top;
      if (dx || dy) {
        el.style.transition = 'none';
        el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        void el.offsetWidth;
        el.style.transition = '';
        el.style.transform = '';
      }
    });
    return target;
  }

  /* 黄灯：窗口收进右下角托盘里的迷你窗口（矩形小窗，不再变圆弧）；页面恢复可滚动、可点击 */
  function minimizeReader() {
    if (!readerOpen) return;
    var rec = readerBook;
    var wasFull = readerMode === 'full';
    var scrollTop = readerScroll.scrollTop;
    var pr = readerPanel.getBoundingClientRect();

    clearTimeout(readerSettleTimer);
    clearTimeout(readerTimer);
    clearTimeout(miniTimer);
    clearTimeout(miniUiTimer);

    /* 托盘最多 3 篇：再最小化第 4 篇时，自动收掉最旧的一篇 */
    while (minis.length >= MAX_MINI) minis.shift();
    var m = { id: ++miniSeq, rec: rec, full: wasFull, scrollTop: scrollTop };
    minis.push(m);

    readerOpen = false;
    readerBook = null;
    readerRenderToken++;
    readerMode = 'normal';
    root.classList.remove('reader-open');

    var target = renderDock(m.id);

    reader.classList.remove('is-settled');
    reader.classList.add('is-mini', 'is-flying');
    readerPanel.style.transformOrigin = 'center center';
    if (target) {
      var dx = (target.left + target.width / 2) - (pr.left + pr.width / 2);
      var dy = (target.top + target.height / 2) - (pr.top + pr.height / 2);
      var sx = target.width / pr.width;
      var sy = target.height / pr.height;
      readerPanel.style.transform =
        'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    }

    function finish() {
      var it = miniItem(m.id);
      if (it) it.classList.remove('is-pre');
      if (readerOpen) return;             /* 期间又打开了别的窗口，不覆盖新状态 */
      reader.classList.add('is-mini-done');
      reader.classList.remove('is-full');
      readerPanel.style.transform = '';
      readerPanel.style.transformOrigin = '';
    }
    if (reduced || !target) { finish(); return; }
    /* 窗口先缩向迷你窗口，卡片随后浮现，最后隐藏窗口层 */
    miniUiTimer = setTimeout(function () {
      var it = miniItem(m.id);
      if (it) it.classList.remove('is-pre');
    }, 270);
    miniTimer = setTimeout(finish, 430);
  }

  /* 从迷你窗口平滑放大还原（最小化前是全屏就还原成全屏，并回到原阅读位置） */
  function openFromMini(m, from) {
    resetReaderVisual();
    reader.hidden = true;

    var rec = m.rec;
    readerBook = rec;
    setHeader(rec.f, rec.b);
    readerScroll.scrollTop = 0;
    readerFoot.hidden = true;
    var body = fullBody(rec.b);
    if (body && body.length) clearBody(); else showLoading();

    reader.classList.remove('is-open', 'is-mini', 'is-mini-done', 'is-settled');
    reader.classList.toggle('is-full', !!m.full);
    readerMode = m.full ? 'full' : 'normal';
    applyModeUi();

    /* 目标布局（无过渡、无基础位移） */
    readerPanel.style.transition = 'none';
    readerPanel.style.transform = 'none';
    readerPanel.style.transformOrigin = 'center center';
    reader.hidden = false;
    var to = readerPanel.getBoundingClientRect();

    /* 起点 = 迷你窗口的位置与大小 */
    var dx = (from.left + from.width / 2) - (to.left + to.width / 2);
    var dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    var sx = from.width / to.width;
    var sy = from.height / to.height;
    readerPanel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
    readerPanel.style.borderRadius = '180px';
    readerPanel.style.opacity = '1';
    reader.classList.add('is-flying');          /* 飞行中只合成纯色圆角面板，文字与毛玻璃等落定后再淡入 */
    void reader.offsetWidth;

    readerPanel.style.transition = '';
    readerPanel.style.transform = '';
    readerPanel.style.transformOrigin = '';
    readerPanel.style.borderRadius = '';
    readerPanel.style.opacity = '';
    reader.classList.add('is-open');
    readerOpen = true;
    root.classList.add('reader-open');
    syncDockAway();
    clearTimeout(flyTimer);
    flyTimer = setTimeout(function () {
      if (readerOpen && readerBook === rec) reader.classList.remove('is-flying');
    }, 290);

    try { readerPanel.focus({ preventScroll: true }); } catch (e) { readerPanel.focus(); }
    if (body && body.length) scheduleFill(rec, m.scrollTop || 0);
    else startLoad(rec);
    armSettle();
  }

  function restoreMini(id) {
    var idx = -1;
    for (var i = 0; i < minis.length; i++) if (minis[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    if (readerOpen) closeReader(true);
    var m = minis[idx];
    var item = miniItem(m.id);
    var from = item ? item.getBoundingClientRect() : null;
    minis.splice(idx, 1);
    renderDock();
    if (!from) { openReader(m.rec.f, m.rec.b); return; }
    openFromMini(m, from);
  }

  function closeMini(id) {
    for (var i = 0; i < minis.length; i++) {
      if (minis[i].id === id) {
        minis.splice(i, 1);
        renderDock();
        return;
      }
    }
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
  dock.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var x = t.closest('.dock__x');
    if (x) {
      var it = x.closest('[data-mini]');
      if (it) closeMini(parseInt(it.getAttribute('data-mini'), 10));
      return;
    }
    var card = t.closest('.dock__card');
    if (card) {
      var it2 = card.closest('[data-mini]');
      if (it2) restoreMini(parseInt(it2.getAttribute('data-mini'), 10));
    }
  });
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
    dm.home = true;
    dmSync();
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
    dm.home = false;
    dmSync();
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
      if (readerMode === 'full') { setFullscreen(false); return; }
      closeReader();
      return;
    }
    if (current) location.hash = '#/';
  });

  route();
})();

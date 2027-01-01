/* =========================================================
   Internationale · 交互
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
    if (typeof dm !== 'undefined' && dm && dm.canvas) dmBuildSprites();
    if (typeof dmSet !== 'undefined' && dmSet) dmSyncSetUI(false);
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
     · 200 条弹幕循环播放：默认是站内收录的书籍名（自动加书名号《》），长按顶栏弹幕按钮可打开设置，
       自定义满屏文字、速度、不透明度与颜色（存 localStorage.lib-danmaku-cfg）；单张 1x Canvas 渲染；
       关闭开关 / 离开首页会销毁画布、图集与剪影遮罩并停掉 rAF，内存立即释放。
     · 每条轨道同速，轨道内按左缘等距循环（间距 P 恒 >= 最长书名宽 + 24px），
       整屏始终均匀，不会一段挤一段空，也永不重叠。
     · 遮挡用五人版画的实心剪影遮罩（hero-five-mask.webp，由底稿的墨迹轮廓生成）做 destination-out：
       弹幕只在五个头像轮廓之外可见，经过人像内部（含脸部的白色留白）被完全挡住，轮廓外的空白处照常穿过。 */
  var DM_KEY = 'lib-danmaku';
  var DM_CFG_KEY = 'lib-danmaku-cfg';
  var DM_COUNT_MIN = 20, DM_COUNT_MAX = 400, DM_COUNT_DEF = 200;
  var DM_BASE_SPEED = 44;               /* 基准速度 px/s，实际速度 = 基准 × 设置倍率 */
  var DM_SPD_MIN = 0.3, DM_SPD_MAX = 100;   /* 设置里可调速度范围：0.3× ~ 100×（滑杆按对数刻度映射） */
  var DM_FALLBACK = [
    '《阶级斗争》', '《一万年太久 只争朝夕》', '《资产阶级法权》', '《共产主义》',
    '《萧瑟秋风今又是 换了人间》', '《歌未竟 东方白》', '《全世界无产者 联合起来》',
    '《星星之火 可以燎原》', '《雄关漫道真如铁 而今迈步从头越》',
    '《天若有情天亦老 人间正道是沧桑》', '《数风流人物 还看今朝》', '《为人民服务》'
  ];
  var DM_BOOKS = (function () {
    var seen = {}, out = [];
    (L && L.figures ? L.figures : []).forEach(function (f) {
      (f.books || []).forEach(function (b) {
        if (!b || !b.t) return;
        var t = b.t.indexOf('《') >= 0 ? b.t : '《' + b.t + '》';
        if (!seen[t]) { seen[t] = 1; out.push(t); }
      });
    });
    return out.length >= 12 ? out : DM_FALLBACK;
  })();

  /* 弹幕设置：text 自定义文字（空 = 书籍名）、speed 倍率、opacity 不透明度（null = 跟随主题）、color 颜色（空 = 跟随主题）、
     count 同屏弹幕总条数、blur 高速拖尾残影开关 */
  var dmCfg = { text: '', speed: 1, opacity: null, color: '', count: DM_COUNT_DEF, blur: true };
  (function loadDmCfg() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(DM_CFG_KEY) || 'null'); } catch (e) {}
    if (!o || typeof o !== 'object') return;
    if (typeof o.text === 'string') dmCfg.text = o.text.slice(0, 400);
    if (typeof o.speed === 'number' && isFinite(o.speed)) dmCfg.speed = Math.max(DM_SPD_MIN, Math.min(DM_SPD_MAX, o.speed));
    if (typeof o.opacity === 'number' && isFinite(o.opacity)) dmCfg.opacity = Math.max(0.02, Math.min(1, o.opacity));
    if (typeof o.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.color)) dmCfg.color = o.color.toLowerCase();
    if (typeof o.count === 'number' && isFinite(o.count)) dmCfg.count = Math.round(Math.max(DM_COUNT_MIN, Math.min(DM_COUNT_MAX, o.count)) / 10) * 10;
    if (typeof o.blur === 'boolean') dmCfg.blur = o.blur;
  })();

  /* 输入框文字拆成若干条弹幕：换行、中英文逗号、顿号、分号分隔，去重，每条最长 28 字 */
  function dmParseText(raw) {
    var parts = String(raw || '').split(/[\r\n,，、;；]+/);
    var out = [], seen = {}, i, t;
    for (i = 0; i < parts.length && out.length < 30; i++) {
      t = parts[i].replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if (t.length > 28) t = t.slice(0, 28);
      if (!seen[t]) { seen[t] = 1; out.push(t); }
    }
    return out;
  }
  var dmLines = dmParseText(dmCfg.text);
  if (!dmLines.length) dmLines = DM_BOOKS;
  function dmApplyText() {
    var custom = dmParseText(dmCfg.text);
    dmLines = custom.length ? custom : DM_BOOKS;
  }
  function dmIsDark() { return root.getAttribute('data-theme') === 'dark'; }
  function dmEffAlpha() {
    if (dmCfg.opacity != null) return dmCfg.opacity;
    return dmIsDark() ? 0.09 : 0.075;
  }
  function dmEffColor() { return dmCfg.color || (dmIsDark() ? '#f5f5f7' : '#1d1d1f'); }
  function dmSaveCfg() {
    try { localStorage.setItem(DM_CFG_KEY, JSON.stringify(dmCfg)); } catch (e) {}
  }

  var dmBox = $('#danmaku');
  var dmBtn = $('#danmakuBtn');
  var dmOn = true;
  try { dmOn = localStorage.getItem(DM_KEY) !== '0'; } catch (e) {}
  if (reduced) dmOn = false;

  var dm = {
    canvas: null, ctx: null, raf: 0, running: false, gen: 0,
    W: 0, H: 0, alpha: 0.09, size: 16, itemGap: 24,
    atlas: null, sprites: [], lanes: null, artRect: null,
    mask: null, maskLoading: false, maskFailed: false,
    last: 0, home: false, inView: true
  };
  var dmHomeTimer = null;
  var dmResizeTimer = null;

  function dmSyncBtn() {
    if (!dmBtn) return;
    var label = dmOn ? '关闭弹幕' : '开启弹幕';
    dmBtn.setAttribute('aria-pressed', dmOn ? 'true' : 'false');
    dmBtn.setAttribute('aria-label', label + '（长按打开弹幕设置）');
    dmBtn.title = label + ' · 长按设置';
  }

  /* 宽度估算（用于挑字号与分轨）：中文按 1em、数字字母按 0.56em，字距 0.15em */
  function dmEstW(text, size) {
    var cg = size * 0.15, w = 0;
    for (var i = 0; i < text.length; i++) w += (text.charCodeAt(i) > 255 ? size : size * 0.56) + cg;
    return w - cg;
  }

  /* 把所有弹幕文字渲染进一张图集 Canvas（单张位图，比几十个小 canvas 省内存） */
  function dmBuildSprites(size) {
    dm.spriteTheme = root.getAttribute('data-theme');
    var color = dmEffColor();
    size = size || dm.size || 16;
    dm.size = size;
    dm.itemGap = Math.max(16, size * 1.5);
    var gap = size * 0.15;
    var font = '500 ' + size + 'px -apple-system, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", sans-serif';
    var mctx = dm.ctx;
    mctx.font = font;
    var H = Math.ceil(size * 1.6);
    var sprites = [], totalW = 0, i, j, text, ch, w, x;
    for (i = 0; i < dmLines.length; i++) {
      text = dmLines[i];
      w = 0;
      for (j = 0; j < text.length; j++) w += mctx.measureText(text.charAt(j)).width + gap;
      w = Math.ceil(w - gap) + 2;
      sprites.push({ x: totalW + 1, w: w });
      totalW += w + 3;
    }
    var atlas = document.createElement('canvas');
    atlas.width = Math.max(1, totalW);
    atlas.height = H;
    var g = atlas.getContext('2d');
    g.font = font;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    for (i = 0; i < dmLines.length; i++) {
      text = dmLines[i];
      x = sprites[i].x;
      for (j = 0; j < text.length; j++) {
        ch = text.charAt(j);
        g.fillText(ch, x, H / 2);
        x += g.measureText(ch).width + gap;
      }
    }
    dm.atlas = atlas;
    dm.sprites = sprites;
  }

  /* 选字号与轨道：从 16px 往下试，取能让 200 条同时上屏、互不重叠的最大字号。
     长书名只放进条数较少的轨道；若屏太窄装不下，则退回按最紧间距排队（仍不重叠）。 */
  function dmChooseLayout() {
    var W = dm.W, H = dm.H, N = dmCfg.count, lines = dmLines, size, i;
    var fallback = null;
    for (size = 16; size >= 11; size -= 0.5) {
      var G = Math.max(16, size * 1.5);
      var L = Math.min(N, Math.max(1, Math.floor((H - 8) / (size + 5))));
      var base = Math.floor(N / L), rem = N % L;
      var nBig = rem, nSmall = L - rem;
      var bigN = rem > 0 ? base + 1 : base;
      var Tb = nBig > 0 ? (bigN > 1 ? W / (bigN - 1) - G : 1e9) : -1;
      var Ts = nSmall > 0 ? (base > 1 ? W / (base - 1) - G : 1e9) : -1;
      var fitBig = [], fitSmall = [];
      for (i = 0; i < lines.length; i++) {
        var w = dmEstW(lines[i], size) + 2;
        if (Tb >= 0 && w <= Tb) fitBig.push(i);
        else if (Ts >= 0 && w <= Ts) fitSmall.push(i);
      }
      if (rem === 0) {                 /* 所有轨道条数相同：全部按 base 条的宽度上限筛 */
        fitBig = fitSmall.slice();
        fitSmall = [];
      }
      var nList = [];
      for (i = 0; i < L; i++) nList.push(i < nBig ? bigN : base);
      var needBig = Math.min(8, lines.length), needAll = Math.min(12, lines.length);
      var ok = (nBig === 0 || fitBig.length >= needBig) && fitBig.length + fitSmall.length >= needAll;
      if (nBig > 0 && fitBig.length < 1) ok = false;
      var cand = { size: size, nList: nList, nBig: nBig, fitBig: fitBig, fitSmall: fitSmall, G: G };
      fallback = cand;
      if (ok) return cand;
    }
    /* 极窄屏兜底：全部书名按最紧合法间距排队，部分在屏外等下一轮 */
    var all = [];
    for (i = 0; i < lines.length; i++) all.push(i);
    if (fallback && fallback.fitBig.length === 0) { fallback.fitBig = all; fallback.fitSmall = []; }
    return fallback;
  }

  /* 轨道排布：左缘等距 P，P 同时 >= 本轨最长书名宽 + 空隙；循环时回到最右一条的右侧 P 处 */
  function dmSeedItems(lay) {
    dm.lanes = [];
    var W = dm.W, H = dm.H, G = dm.itemGap;
    var nList = lay.nList, L = nList.length, nBig = lay.nBig;
    var pitch = (H - 6) / L;
    function shuffled(arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    var bigPool = shuffled(lay.fitBig);
    if (!bigPool.length) {              /* 兜底：没有可用池时退回全部书名，只保证间距合法 */
      var allIdx = [];
      for (var ai = 0; ai < dm.sprites.length; ai++) allIdx.push(ai);
      bigPool = shuffled(allIdx);
    }
    var longPool = shuffled(lay.fitSmall);
    var bigIdx = 0, smallIdx = 0, longIdx = 0, smallSeq = 0, l, k;
    for (l = 0; l < L; l++) {
      var n = nList[l], isBig = l < nBig;
      var picks = [];
      for (k = 0; k < n; k++) {
        if (isBig) picks.push(dm.sprites[bigPool[(bigIdx++) % bigPool.length]]);
        else {
          /* 小轨道里每 4 个位置插一条长书名，其余用普通书名，长短混排 */
          if (longPool.length && (smallSeq % 4 === 0)) picks.push(dm.sprites[longPool[(longIdx++) % longPool.length]]);
          else picks.push(dm.sprites[bigPool[(smallIdx++) % bigPool.length]]);
          smallSeq++;
        }
      }
      var maxW = 0;
      for (k = 0; k < n; k++) if (picks[k].w > maxW) maxW = picks[k].w;
      var P = Math.max((W + maxW + G) / n, maxW + G + 0.5);
      if (n > 1) P = Math.max(P, (W + 2) / (n - 1));   /* 保证循环回位永远落在 W+2 之外，间距恒为 P 不乱 */
      /* 所有轨道统一基准速度（44px/s），由设置里的速度倍率整体缩放，避免有的快有的慢 */
      var lane = { y: 3 + pitch * (l + 0.5), v: DM_BASE_SPEED, P: P, items: [] };
      var phase = -Math.random() * P;
      for (k = 0; k < n; k++) lane.items.push({ s: picks[k], x: phase + k * P });
      dm.lanes.push(lane);
    }
  }

  /* 五位导师版画在画布里的位置（相对画布坐标），剪影遮罩按这个矩形对齐 */
  function dmMeasureArt() {
    var art = document.querySelector('.hero__art');
    if (!art || !dm.canvas) { dm.artRect = null; return; }
    var cr = dm.canvas.getBoundingClientRect();
    var ar = art.getBoundingClientRect();
    if (!ar.width || !ar.height) { dm.artRect = null; return; }
    dm.artRect = { x: ar.left - cr.left, y: ar.top - cr.top, w: ar.width, h: ar.height };
  }

  function dmLoadMask(gen) {
    if (dm.mask || dm.maskLoading) return;
    dm.maskLoading = true;
    var img = new Image();
    img.onload = function () {
      dm.maskLoading = false;
      if (gen !== dm.gen || !dm.running) return;   /* 期间已关闭：丢弃，不保留解码位图 */
      dm.mask = img;
      dmPaint(0);
    };
    img.onerror = function () {
      dm.maskLoading = false;
      if (gen !== dm.gen || !dm.running) return;
      dm.maskFailed = true;
      dmPaint(0);
    };
    img.src = 'assets/img/hero-five-mask.webp';
  }

  function dmResize() {
    if (!dmBox || !dm.canvas) return;
    var W = dmBox.clientWidth || document.documentElement.clientWidth;
    var H = dmBox.clientHeight || window.innerHeight;
    if (W === dm.W && H === dm.H) return;
    dm.W = W; dm.H = H;
    dm.canvas.width = W;              /* 1x 分辨率：单层位图，约 W×H×4 字节 */
    dm.canvas.height = H;
    var lay = dmChooseLayout();
    dmBuildSprites(lay.size);
    dmSeedItems(lay);
    dmMeasureArt();
    dmPaint(0);                       /* 改尺寸会清空画布，立刻补画一帧 */
  }

  /* 速度滑杆超过 60% 后按比例叠加拖尾重影（0~1）；100× 时最强 */
  function dmBlurAmt() {
    if (dmCfg.blur === false) return 0;
    var f = dmSpeedToSlider(dmCfg.speed) / 1000;
    if (f <= 0.6) return 0;
    return Math.min(1, (f - 0.6) / 0.4);
  }
  function dmPaint(dt) {
    var ctx = dm.ctx;
    if (!ctx) return;
    var W = dm.W, H = dm.H;
    ctx.clearRect(0, 0, W, H);
    if (!dm.mask && !dm.maskFailed) return;   /* 等剪影遮罩就绪再画，避免头像上先闪出弹幕 */
    var atlas = dm.atlas, ah = atlas.height;
    var baseA = dmEffAlpha();
    var blur = dmBlurAmt();
    var ghosts = blur > 0.015 ? Math.min(5, 1 + Math.round(blur * 4)) : 0;   /* 1~5 层重影 */
    ctx.save();
    ctx.globalAlpha = baseA;
    var lanes = dm.lanes, l, i, j, k, it, its, lane, maxX, dv, step, gx, ga, gk;
    for (l = 0; l < lanes.length; l++) {
      lane = lanes[l];
      its = lane.items;
      dv = lane.v * dmCfg.speed * dt;
      step = dv * 0.36;
      for (i = 0; i < its.length; i++) {
        it = its[i];
        it.x -= dv;
        if (it.x + it.s.w < -4) {
          /* 左缘等距循环：接在最右一条右侧 P 处（至少从右缘外进场），节奏均匀且永不重叠 */
          maxX = -1e9;
          for (j = 0; j < its.length; j++) {
            if (j !== i && its[j].x > maxX) maxX = its[j].x;
          }
          it.x = (maxX < -1e8) ? W + 4 : Math.max(W + 2, maxX + lane.P);
        }
        if (ghosts) {
          /* 向左飞 → 残影落在右侧（身后），越远越淡 */
          for (k = ghosts; k >= 1; k--) {
            gx = it.x + step * k;
            if (gx > W + 2) continue;
            ga = baseA * blur * 0.42 * (1 - (k - 1) / (ghosts + 1));
            if (ga <= 0.004) continue;
            ctx.globalAlpha = ga;
            ctx.drawImage(atlas, it.s.x, 0, it.s.w, ah, gx | 0, (lane.y - ah / 2) | 0, it.s.w, ah);
          }
          ctx.globalAlpha = baseA;
        }
        ctx.drawImage(atlas, it.s.x, 0, it.s.w, ah, it.x | 0, (lane.y - ah / 2) | 0, it.s.w, ah);
      }
    }
    ctx.restore();
    /* 剪影遮罩：destination-out 擦掉落在五位导师人像内部的弹幕，轮廓外空白处照常穿过 */
    if (dm.mask && dm.artRect && dm.artRect.w > 0) {
      var r = dm.artRect;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.drawImage(dm.mask, r.x, r.y, r.w, r.h);
      ctx.restore();
    }
  }

  function dmTick(gen, ts) {
    if (!dm.running || gen !== dm.gen) return;
    dm.raf = requestAnimationFrame(function (t) { dmTick(gen, t); });
    if (!dm.last) { dm.last = ts; return; }
    var elapsed = ts - dm.last;
    if (elapsed < 32) return;                       /* 30fps 上限：缓慢飘动的背景弹幕足够顺，省一半以上绘制与电量 */
    dm.last = ts;
    dmPaint(Math.min(0.05, elapsed / 1000));
  }

  function dmStart() {
    if (!dmOn || reduced || !dm.home || !dmBox || dm.running || !dm.inView) return;
    if (!dm.canvas) {
      dm.canvas = document.createElement('canvas');
      dm.canvas.setAttribute('aria-hidden', 'true');
      dmBox.appendChild(dm.canvas);
      dm.ctx = dm.canvas.getContext('2d');
    }
    var gen = ++dm.gen;
    dm.W = 0; dm.H = 0;
    dmLoadMask(gen);
    dmResize();
    dm.last = 0;
    dm.running = true;
    if (dm.mask || dm.maskFailed) dmPaint(0);
    dm.raf = requestAnimationFrame(function (t) { dmTick(gen, t); });
    clearTimeout(dmHomeTimer);
    dmHomeTimer = setTimeout(dmMeasureArt, 720);
  }

  /* 彻底停机并释放：停 rAF、作废所有回调与定时器、销毁画布 / 图集 / 遮罩引用与位图 */
  function dmStop() {
    dm.running = false;
    dm.gen++;
    if (dm.raf) cancelAnimationFrame(dm.raf);
    dm.raf = 0;
    clearTimeout(dmHomeTimer);
    clearTimeout(dmResizeTimer);
    dm.lanes = null;
    dm.sprites = [];
    if (dm.atlas) { dm.atlas.width = 0; dm.atlas.height = 0; dm.atlas = null; }
    dm.mask = null;
    dm.maskLoading = false;
    dm.maskFailed = false;
    dm.artRect = null;
    if (dm.canvas) {
      dm.canvas.width = 0;
      dm.canvas.height = 0;
      if (dm.canvas.parentNode) dm.canvas.parentNode.removeChild(dm.canvas);
      dm.canvas = null;
      dm.ctx = null;
    }
    dm.W = 0; dm.H = 0;
    dm.last = 0;
  }

  /* 滚到第二屏歌词时只暂停 rAF（保留画布与轨道），滚回第一屏立即接着跑；切后台同理 */
  function dmPause() {
    if (!dm.running) return;
    dm.running = false;
    dm.gen++;
    if (dm.raf) cancelAnimationFrame(dm.raf);
    dm.raf = 0;
  }
  function dmResume() {
    if (dm.running || !dmOn || reduced || !dm.home || !dm.inView || !dmBox || !dm.canvas) return;
    dmResize();
    if (!dm.mask && !dm.maskFailed) dmLoadMask(dm.gen);
    if (dm.spriteTheme && dm.spriteTheme !== root.getAttribute('data-theme')) dmBuildSprites(dm.size);
    var gen = ++dm.gen;
    dm.last = 0;
    dm.running = true;
    dmPaint(0);
    dm.raf = requestAnimationFrame(function (t) { dmTick(gen, t); });
  }

  function dmSync() {
    dmSyncBtn();
    if (dm.home && dmOn) dmStart(); else dmStop();
  }

  if (dmBtn) {
    dmSyncBtn();
    var dmPressTimer = null, dmPressPoint = null, dmLongFired = false;
    function dmCancelPress() {
      if (dmPressTimer) { clearTimeout(dmPressTimer); dmPressTimer = null; }
      dmBtn.classList.remove('is-pressing');
    }
    /* 长按 480ms 打开弹幕设置；轻点仍是开关（滚到理论页时该按钮换成转速按钮，见 theory.js） */
    dmBtn.addEventListener('pointerdown', function (e) {
      if (document.body.classList.contains('on-theory')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dmLongFired = false;
      dmPressPoint = { x: e.clientX, y: e.clientY };
      dmBtn.classList.add('is-pressing');
      clearTimeout(dmPressTimer);
      dmPressTimer = setTimeout(function () {
        dmPressTimer = null;
        dmLongFired = true;
        dmBtn.classList.remove('is-pressing');
        openDmSet();
      }, 480);
    });
    dmBtn.addEventListener('pointermove', function (e) {
      if (!dmPressTimer || !dmPressPoint) return;
      if (Math.abs(e.clientX - dmPressPoint.x) > 9 || Math.abs(e.clientY - dmPressPoint.y) > 9) dmCancelPress();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      dmBtn.addEventListener(ev, dmCancelPress);
    });
    dmBtn.addEventListener('click', function (e) {
      if (document.body.classList.contains('on-theory')) return;
      if (dmLongFired) { dmLongFired = false; e.preventDefault(); return; }
      dmOn = !dmOn;
      try { localStorage.setItem(DM_KEY, dmOn ? '1' : '0'); } catch (err) {}
      dmSync();
    });
    dmBtn.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (document.body.classList.contains('on-theory')) return;
      openDmSet();
    });
  }
  window.addEventListener('resize', function () {
    if (!dm.running) return;
    clearTimeout(dmResizeTimer);
    dmResizeTimer = setTimeout(dmResize, 150);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      dmPause();
    } else if (dm.home && dmOn && dm.inView) {
      if (dm.canvas) dmResume(); else dmStart();
    }
  });
  window.addEventListener('pagehide', function () { if (dm.running) dmStop(); });

  /* 弹幕只在第一屏可见区域运行：滚到《国际歌》歌词处暂停绘制，回到顶部继续 */
  var homeHeroEl = $('#homeHero');
  function syncDmView() {
    if (!dm.home || !homeHeroEl) return;
    var h = homeHeroEl.offsetHeight || window.innerHeight;
    var inView = window.pageYOffset < h - 80;
    if (inView === dm.inView) return;
    dm.inView = inView;
    if (inView) { if (dm.canvas) dmResume(); else dmStart(); }
    else dmPause();
  }
  window.addEventListener('scroll', syncDmView, { passive: true });

  /* ---------------- 首页磁吸滚动：滑向第二屏（理论页）未滑完时自动补完对齐 ----------------
     · 向下滚时一旦滑过一半（离理论页顶只剩 < 50% 视口高）→ 自动平滑补完，正好对齐到理论页顶；
     · 滚动停住时若离理论页顶 / 页面顶很近（< 12% / 10% 视口高）→ 轻轻吸过去（磁吸回正）；
     · 用户再次滚轮 / 触摸 / 按键会立刻取消吸附，把控制权还回去；
     · 停稳位置记在 snapRestY：已经校准好的地方，非用户手势引起的 scroll 事件
       （切换主题、布局重排、字体加载等）即使冒出来也不会再次校准，杜绝反复回校 / 滚动条闪烁。 */
  var snapTheory = $('#theory');
  var snapAnim = false, snapRaf = 0, snapTarget = 0, snapLastY = window.pageYOffset || 0, snapIdleT = 0;
  var snapRestY = snapLastY;      /* 上一次吸附/校准停稳的位置；离它 < 2px 视为「已经对齐」 */
  function snapTop() {
    if (!snapTheory) return 0;
    var r = snapTheory.getBoundingClientRect();
    return Math.max(0, Math.round(r.top + (window.pageYOffset || 0)));
  }
  function snapAllowed() {
    if (!document.body.classList.contains('on-home')) return false;
    if (root.classList.contains('reader-open')) return false;
    if (document.hidden) return false;
    return true;
  }
  function snapDone() {
    snapAnim = false;
    snapLastY = snapRestY = window.pageYOffset || 0;
  }
  function snapGoTo(target) {
    var from = window.pageYOffset, dist = target - from;
    if (Math.abs(dist) < 1.5) {                      /* 已经对齐：不产生任何滚动 */
      if (Math.abs(dist) < 0.75) snapRestY = from;
      return;
    }
    if (reduced) { window.scrollTo(0, target); snapDone(); return; }
    if (snapAnim && Math.abs(snapTarget - target) < 2) return;
    if (snapAnim) cancelAnimationFrame(snapRaf);
    snapAnim = true; snapTarget = target;
    var t0 = performance.now();
    var dur = Math.max(260, Math.min(640, Math.abs(dist) * 0.6));
    function step(now) {
      if (!snapAnim) return;
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);              /* easeOutCubic，收尾柔和 */
      window.scrollTo(0, from + dist * e);
      if (p < 1) snapRaf = requestAnimationFrame(step);
      else snapDone();
    }
    snapRaf = requestAnimationFrame(step);
  }
  /* 用户插手（滚轮 / 触摸 / 按键）：若正吸附中则取消动画，并把中断处记为「已停稳」，不自动回吸 */
  function snapUserInput() {
    if (!snapAnim) return;
    snapAnim = false;
    cancelAnimationFrame(snapRaf);
    snapLastY = snapRestY = window.pageYOffset || 0;
  }
  function snapSettle() {
    if (snapAnim || !snapAllowed()) return;
    var y = window.pageYOffset;
    if (Math.abs(y - snapRestY) < 2) return;         /* 就在上次停稳处附近：不重新校准 */
    var top = snapTop(), vh = window.innerHeight || 1;
    if (Math.abs(y - top) <= vh * 0.12) snapGoTo(top);
    else if (y > 1 && y <= vh * 0.10) snapGoTo(0);
  }
  function onSnapScroll() {
    if (!snapAllowed()) return;
    var y = window.pageYOffset;
    if (snapAnim) { snapLastY = y; return; }
    var prev = snapLastY;
    snapLastY = y;
    if (Math.abs(y - snapRestY) < 2) return;         /* 没离开上次停稳的位置：忽略（主题切换 / 重排等杂音） */
    var top = snapTop(), vh = window.innerHeight || 1;
    clearTimeout(snapIdleT);
    if (y > prev + 0.5 && y > top - vh * 0.5 && y < top - 2) {
      snapGoTo(top);                               /* 向下滑过一半 → 自动补完到第二屏 */
      return;
    }
    snapIdleT = setTimeout(snapSettle, 150);
  }
  window.addEventListener('scroll', onSnapScroll, { passive: true });
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, snapUserInput, { passive: true });
  });

  /* ---------------- 弹幕设置面板（长按弹幕按钮弹出，改动实时预览） ---------------- */
  var dmSet = $('#dmSet');
  var dmText = $('#dmText');
  var dmSpeed = $('#dmSpeed');
  var dmOpacity = $('#dmOpacity');
  var dmColor = $('#dmColor');
  var dmColorAuto = $('#dmColorAuto');
  var dmSpeedVal = $('#dmSpeedVal');
  var dmCount = $('#dmCount');
  var dmCountVal = $('#dmCountVal');
  var dmBlur = $('#dmBlur');
  var dmCountTimer = null;
  /* 速度倍率 ⇄ 对数滑杆位置（0~1000）：低倍段细腻，右端直达 100× */
  function dmFmtSpeed(v) {
    return (v < 10 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v))) + '×';
  }
  function dmSpeedToSlider(v) {
    var t = Math.log(Math.max(DM_SPD_MIN, Math.min(DM_SPD_MAX, v)) / DM_SPD_MIN) / Math.log(DM_SPD_MAX / DM_SPD_MIN);
    return Math.round(t * 1000);
  }
  function dmSliderToSpeed(t) {
    var v = DM_SPD_MIN * Math.pow(DM_SPD_MAX / DM_SPD_MIN, Math.max(0, Math.min(1000, t)) / 1000);
    return v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  }
  function dmSyncSpeedUI() {
    if (!dmSpeed) return;
    dmSpeed.value = String(dmSpeedToSlider(dmCfg.speed));
    if (dmSpeedVal) dmSpeedVal.textContent = dmFmtSpeed(dmCfg.speed);
  }
  function dmSyncCountUI() {
    if (dmCount) dmCount.value = String(dmCfg.count);
    if (dmCountVal) dmCountVal.textContent = dmCfg.count + ' 条';
  }
  function dmSyncBlurUI() {
    if (!dmBlur) return;
    dmBlur.classList.toggle('is-on', dmCfg.blur !== false);
    dmBlur.setAttribute('aria-checked', dmCfg.blur !== false ? 'true' : 'false');
  }
  var dmOpacityVal = $('#dmOpacityVal');
  var dmColorVal = $('#dmColorVal');
  var dmSetTimer = null;
  var dmTextTimer = null;

  /* 文字/布局变化：重新挑字号分轨、重建图集与轨道 */
  function dmRelayout() {
    dmApplyText();
    if (!dm.canvas || !dm.ctx) return;
    var lay = dmChooseLayout();
    if (!lay) return;
    dmBuildSprites(lay.size);
    dmSeedItems(lay);
    dmPaint(0);
  }
  /* 颜色变化：只重建图集，轨道保持不动 */
  function dmRepaintSprites() {
    if (!dm.canvas || !dm.ctx) return;
    dmBuildSprites(dm.size);
    dmPaint(0);
  }
  function dmSyncSetUI(syncText) {
    if (!dmSet) return;
    if (syncText && dmText) dmText.value = dmCfg.text;
    dmSyncSpeedUI();
    dmSyncCountUI();
    dmSyncBlurUI();
    if (dmOpacity) {
      var a = dmEffAlpha();
      var lo = parseFloat(dmOpacity.min) || 0.02, hi = parseFloat(dmOpacity.max) || 1;
      dmOpacity.value = String(Math.max(lo, Math.min(hi, a)));
      dmOpacityVal.textContent = Math.round(a * 100) + '%';
    }
    if (dmColor) {
      dmColor.value = dmEffColor();
      dmColorVal.textContent = dmCfg.color ? dmCfg.color.toUpperCase() : '自动';
      dmColorAuto.classList.toggle('is-active', !dmCfg.color);
      dmColorAuto.setAttribute('aria-pressed', dmCfg.color ? 'false' : 'true');
    }
  }
  function openDmSet() {
    if (!dmSet) return;
    clearTimeout(dmSetTimer);
    if (!dmOn && !reduced) {         /* 打开设置时自动把弹幕点亮，方便实时预览 */
      dmOn = true;
      try { localStorage.setItem(DM_KEY, '1'); } catch (e) {}
      dmSync();
    }
    dmSyncSetUI(true);
    dmSet.hidden = false;
    void dmSet.offsetWidth;
    dmSet.classList.add('is-open');
    var panel = dmSet.querySelector('.dm-set__panel');
    if (panel) { try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); } }
  }
  function closeDmSet() {
    if (!dmSet || dmSet.hidden) return;
    dmLongFired = false;              /* 关掉面板后清掉长按标记，避免吞掉下一次点击 */
    clearTimeout(dmSetTimer);
    dmSet.classList.remove('is-open');
    dmSetTimer = setTimeout(function () { dmSet.hidden = true; }, 230);
    if (dmBtn) { try { dmBtn.focus({ preventScroll: true }); } catch (e) {} }
  }
  function dmResetCfg() {
    dmCfg.text = ''; dmCfg.speed = 1; dmCfg.opacity = null; dmCfg.color = ''; dmCfg.count = DM_COUNT_DEF; dmCfg.blur = true;
    dmSaveCfg();
    dmSyncSetUI(true);
    dmRelayout();
  }
  if (dmSet && dmText) {
    /* 在脚本里再钉一次范围：即便页面 HTML 还是旧缓存（上限 40%），也能拉到 100% */
    dmOpacity.min = '0.02'; dmOpacity.max = '1'; dmOpacity.step = '0.01';
    dmSpeed.min = '0'; dmSpeed.max = '1000'; dmSpeed.step = '1';
    if (dmCount) { dmCount.min = String(DM_COUNT_MIN); dmCount.max = String(DM_COUNT_MAX); dmCount.step = '10'; }
    dmSyncSetUI(true);
    $('#dmSetDone').addEventListener('click', closeDmSet);
    dmSet.addEventListener('click', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('dm-set__scrim')) closeDmSet();
    });
    dmText.addEventListener('input', function () {
      dmCfg.text = dmText.value.slice(0, 400);
      clearTimeout(dmTextTimer);
      dmTextTimer = setTimeout(function () { dmSaveCfg(); dmRelayout(); }, 180);
    });
    dmSpeed.addEventListener('input', function () {
      dmSpeed.value = String(Math.max(0, Math.min(1000, Math.round(parseFloat(dmSpeed.value) || 0))));
      dmCfg.speed = isFinite(parseFloat(dmSpeed.value)) ? dmSliderToSpeed(parseFloat(dmSpeed.value)) : 1;
      dmSyncSpeedUI();
      dmSaveCfg();
    });
    if (dmCount) dmCount.addEventListener('input', function () {
      var v = parseFloat(dmCount.value);
      dmCfg.count = isFinite(v) ? Math.round(Math.max(DM_COUNT_MIN, Math.min(DM_COUNT_MAX, v)) / 10) * 10 : DM_COUNT_DEF;
      dmCfg.count = Math.max(DM_COUNT_MIN, Math.min(DM_COUNT_MAX, dmCfg.count));
      dmSyncCountUI();
      clearTimeout(dmCountTimer);
      dmCountTimer = setTimeout(function () { dmSaveCfg(); dmRelayout(); }, 160);
    });
    if (dmBlur) dmBlur.addEventListener('click', function () {
      dmCfg.blur = dmCfg.blur === false;
      dmSyncBlurUI();
      dmSaveCfg();
      if (dm.canvas) dmPaint(0);
    });
    dmOpacity.addEventListener('input', function () {
      var v = parseFloat(dmOpacity.value);
      dmCfg.opacity = isFinite(v) ? Math.max(0.02, Math.min(1, v)) : 0.08;
      dmOpacity.value = String(dmCfg.opacity);
      dmOpacityVal.textContent = Math.round(dmCfg.opacity * 100) + '%';
      dmSaveCfg();
      if (dm.canvas) dmPaint(0);     /* 不透明度在绘制时应用，立刻重画一帧即可 */
    });
    dmColor.addEventListener('input', function () {
      dmCfg.color = /^#[0-9a-fA-F]{6}$/.test(dmColor.value) ? dmColor.value.toLowerCase() : '';
      dmSaveCfg();
      dmSyncSetUI(false);
      dmRepaintSprites();
    });
    dmColorAuto.addEventListener('click', function () {
      dmCfg.color = '';
      dmSaveCfg();
      dmSyncSetUI(false);
      dmRepaintSprites();
    });
    $('#dmReset').addEventListener('click', dmResetCfg);
    /* Tab 焦点锁在设置面板内 */
    dmSet.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var items = dmSet.querySelectorAll('.dm-set__panel button, .dm-set__panel textarea, .dm-set__panel input');
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dmSet.querySelector('.dm-set__panel'))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    });
  }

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

  /* 该篇的全文脚本列表：普通文章只有一个文件；大文章按 ~72KB 分片，首片就能先读，其余顺序续载 */
  function fullSrcs(fig, title) {
    var p = window.FULL_PARTS && window.FULL_PARTS[fig] && window.FULL_PARTS[fig][title];
    if (p && p.length) return p;
    var one = FULL_INDEX[fig] && FULL_INDEX[fig][title];
    return one ? [one] : null;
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

  /* 把 paras[from…] 追加成 <p>，返回新的已渲染段数 */
  function appendParas(list, from) {
    var frag = document.createDocumentFragment();
    for (var i = from; i < list.length; i++) {
      var p = document.createElement('p');
      p.textContent = list[i];
      frag.appendChild(p);
    }
    readerBody.appendChild(frag);
    return list.length;
  }

  function renderArticleBody(paras) {
    clearBody();
    shownParas = appendParas(paras, 0);
  }

  var shownParas = 0;        /* 当前窗口已渲染到第几段 */
  var streamSeq = 0;         /* 分段续载代号：换了文章 / 关了窗旧队列自动作废 */

  function footDone(rec) {
    if (readerOpen && readerBook === rec) {
      readerFoot.hidden = false;
      readerFoot.textContent = FULL_FOOT[rec.f.key] || '全文';
    }
  }

  /* 大文章：第一片到就先显示，其余分片按顺序下载，边到边接在正文后面（只加载正在读的这篇） */
  function streamParts(rec) {
    var parts = fullSrcs(rec.f.key, rec.b.t) || [];
    var token = ++streamSeq;
    if (parts.length <= 1) return;
    var k = 1;
    (function next() {
      if (token !== streamSeq) return;
      if (k >= parts.length) { footDone(rec); return; }
      var no = k;
      if (readerOpen && readerBook === rec) {
        readerFoot.hidden = false;
        readerFoot.textContent = '正在载入全文 ' + no + ' / ' + (parts.length - 1) + ' …';
      }
      loadFullSrc(parts[k], function (ok) {
        if (token !== streamSeq) return;
        if (!ok) {
          if (readerOpen && readerBook === rec) {
            readerFoot.hidden = false;
            readerFoot.textContent = '后续分段加载失败，重新打开本文可继续加载';
          }
          return;
        }
        if (readerOpen && readerBook === rec) {
          var list = fullBody(rec.b) || [];
          if (list.length > shownParas) shownParas = appendParas(list, shownParas);
        }
        k++;
        next();
      });
    })();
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
      streamParts(rec);                       /* 有大文章分片的话继续顺序加载 */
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
    var parts = fullSrcs(f.key, b.t);
    streamSeq++;
    if (!parts || !parts.length) { if (readerOpen) showLoadError(rec); return; }
    loadFullSrc(parts[0], function (ok) {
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

    streamSeq++;
    if (body && body.length) scheduleFill(rec);
    else startLoad(rec);
    armSettle();
  }

  function closeReader(instant) {
    if (!readerOpen) return;
    readerOpen = false;
    readerBook = null;
    readerRenderToken++;
    streamSeq++;                 /* 关窗即停：不再为一个没在看的文章继续下载分段 */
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
    streamSeq++;                 /* 最小化时暂停续载，还原后再接着加载 */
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
    streamSeq++;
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
    var srcs = fullSrcs(current.key, b.t);
    if (srcs && srcs.length) loadFullSrc(srcs[0], function () {});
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
    document.title = 'Internationale';
    enterView(viewHome);
    window.scrollTo(0, 0);
    dm.inView = true;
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
    document.title = 'Internationale';
    enterView(viewFig);
    window.scrollTo(0, 0);
    dm.home = false;
    dmSync();
  }

  /* ---------------- 隐藏彩蛋：点击版画 10 次弹出下载 ---------------- */
  var egg = $('#egg');
  var eggArt = document.querySelector('.hero__art');
  var eggCount = 0;
  var eggTimer = null;
  function openEgg(x, y) {
    if (!egg) return;
    if (eggTimer) { clearTimeout(eggTimer); eggTimer = null; }
    egg.classList.remove('is-closing');
    if (typeof x === 'number' && typeof y === 'number') {   /* .egg 铺满视口，点击点即弹出原点 */
      egg.style.setProperty('--egg-x', Math.round(x) + 'px');
      egg.style.setProperty('--egg-y', Math.round(y) + 'px');
    }
    egg.hidden = false;
    var btn = egg.querySelector('.egg__close');
    if (btn) btn.focus();
  }
  function closeEgg() {
    if (!egg || egg.hidden || egg.classList.contains('is-closing')) return;
    egg.classList.add('is-closing');
    eggTimer = setTimeout(function () {
      egg.hidden = true;
      egg.classList.remove('is-closing');
      eggTimer = null;
    }, 180);
  }
  if (eggArt && egg) {
    eggArt.addEventListener('click', function (e) {
      if (!egg.hidden) return;
      eggCount++;
      if (eggCount >= 10) {   /* 全程无任何视觉反馈 */
        eggCount = 0;
        openEgg(e.clientX, e.clientY);
      }
    });
    egg.addEventListener('click', function (e) {
      if (e.target.closest('[data-egg-close]')) closeEgg();
    });
  }

  /* ---------------- 《国际歌》播放器 + 版本选择 + 预加载/缓冲 ----------------
     · 页面加载完成后自动用 fetch 把当前（默认第一首）曲目整首预取成 Blob 并写入
       Cache Storage：还没点播放就已在后台下完，再次访问直接从缓存秒开；
     · 点播放时 Blob 已就绪 → 直接播本地 Blob，零缓冲零卡顿；
       还没下完 → 先用流式 <audio> 借网络边下边播（不耽搁开声），后台预取继续，
       下完后从当前位置无缝切到本地 Blob，之后不再卡；
     · 切换第 2/3 首时版本面板保持打开，该行序号变成进度圆环并显示「加载中 xx%」，
       开播瞬间自动收起。 */
  var audio = $('#anthemAudio');
  var anthemPlay = $('#anthemPlay');
  var anthemVerBtn = $('#anthemVerBtn');
  var anthemLoad = $('#anthemLoad');
  var anthemLoadBar = $('#anthemLoadBar');
  var tracksBox = $('#tracks');
  var tracksList = $('#tracksList');
  var tracksDone = $('#tracksDone');
  var tracksTimer = null;
  var trackList = (window.TRACKS && window.TRACKS.length) ? window.TRACKS : [
    { id: 'default', title: '国际歌', note: '1871 年的今天，巴黎公社 · Hi-Res', src: 'assets/audio/guojige.m4a' }
  ];
  var TRACK_KEY = 'lib-anthem-track';
  var trackIdx = 0;
  try {
    var savedTrack = localStorage.getItem(TRACK_KEY);
    for (var ti = 0; ti < trackList.length; ti++) {
      if (trackList[ti].id === savedTrack) { trackIdx = ti; break; }
    }
  } catch (e) {}
  var autoShrunk = false;
  var closeTracksOnPlay = false;
  var swapping = false, swapResume = null;
  var CACHE_NAME = 'anthem-audio-v1';
  var media = {};        /* 曲目 id -> { state: 'idle'|'loading'|'ready'|'error', blobUrl, loaded, total } */

  function trackSrc(i) {
    var src = trackList[i] && trackList[i].src;
    return src ? encodeURI(src) : '';
  }
  function trackUrl(i) {
    var src = trackList[i] && trackList[i].src;
    if (!src) return '';
    try { return new URL(src, location.href).href; } catch (e) { return src; }
  }
  function med(i) {
    var id = (trackList[i] && trackList[i].id) || String(i);
    if (!media[id]) media[id] = { state: 'idle', blobUrl: '', loaded: 0, total: 0 };
    return media[id];
  }
  function medFrac(i) {
    var m = med(i);
    return m.total > 0 ? Math.max(0, Math.min(1, m.loaded / m.total)) : 0;
  }
  function localReady(i) {
    var m = med(i);
    return m.state === 'ready' && !!m.blobUrl;
  }
  function openCache() {
    try { if ('caches' in window) return caches.open(CACHE_NAME); } catch (e) {}
    return null;
  }

  /* 带宽让位闸门：同一曲目正在流式播放时，只有前方已缓存 ≥ 12 秒才允许后台预取继续吃带宽；
     刚开始/正在等缓冲（duration 未知）或缓冲不足时先停读，把带宽全留给正在听的流，避免两边抢带宽变卡 */
  function gateOpen(i) {
    if (!audio || i !== trackIdx) return true;
    if (audio.paused || audio.ended) return true;
    var d = audio.duration;
    if (!isFinite(d) || d <= 0) return false;
    var ahead = 0;
    try { if (audio.buffered && audio.buffered.length) ahead = audio.buffered.end(audio.buffered.length - 1) - audio.currentTime; } catch (e) {}
    return ahead >= 12;
  }
  function abortPrefetch(i) {
    var m = med(i);
    if (m.state !== 'loading') return;
    m.state = 'idle'; m.loaded = 0; m.total = 0;
    var ac = m.abort;
    m.abort = null;
    if (ac) { try { ac.abort(); } catch (e) {} }
  }

  /* 整首预取：先查 Cache Storage，再 fetch + 逐块进度；完成后生成 Blob URL。
     边播边下：播放/缓冲期间会被 gateOpen 停读让路，缓冲充裕或暂停/播完后自动续传 */
  function prefetch(i) {
    var m = med(i);
    if (m.state === 'loading' || m.state === 'ready') return;
    var url = trackUrl(i);
    if (!url) return;
    m.state = 'loading'; m.loaded = 0; m.total = 0;
    var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    m.abort = ac;
    refreshUI();
    var cp = openCache();
    var first = cp ? cp.then(function (c) { return c.match(url); }).catch(function () { return null; }) : Promise.resolve(null);
    first.then(function (hit) {
      if (hit) return hit.blob();
      return fetch(url, ac ? { signal: ac.signal } : undefined).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var total = parseInt(r.headers.get('Content-Length') || '0', 10);
        if (total > 0 && m.total !== total) { m.total = total; refreshUI(); }
        if (!r.body || typeof r.body.getReader !== 'function') return r.blob();
        var reader = r.body.getReader(), chunks = [], loaded = 0;
        function pump() {
          if (m.state !== 'loading') return Promise.resolve(null);       /* 已被 abortPrefetch 取消 */
          if (!gateOpen(i)) {
            return new Promise(function (res) { setTimeout(function () { res(pump()); }, 450); });
          }
          return reader.read().then(function (step) {
            if (m.state !== 'loading') return null;
            if (step.done) return new Blob(chunks, { type: 'audio/mp4' });
            if (step.value) { chunks.push(step.value); loaded += step.value.length; }
            m.loaded = loaded;
            refreshLoadUI();
            return pump();
          });
        }
        return pump();
      });
    }).then(function (blob) {
      if (m.state !== 'loading') return;                                /* 中途被取消：丢弃 */
      m.abort = null;
      if (!blob || !blob.size) throw new Error('empty blob');
      if (m.blobUrl) { try { URL.revokeObjectURL(m.blobUrl); } catch (e) {} }
      m.blobUrl = URL.createObjectURL(blob);
      m.loaded = m.total = blob.size;
      m.state = 'ready';
      var c2 = openCache();
      if (c2) {
        c2.then(function (c) {
          return c.put(url, new Response(blob, { headers: { 'Content-Type': 'audio/mp4' } }));
        }).catch(function () {});
      }
      onMediaReady(i);
    }).catch(function () {
      if (m.state === 'loading') { m.state = 'error'; m.abort = null; refreshUI(); }
    });
  }

  function onMediaReady(i) {
    var m = med(i);
    if (!m.blobUrl || !audio) { refreshUI(); return; }
    if (i !== trackIdx) { refreshUI(); return; }
    var cur = audio.getAttribute('src') || '';
    if (cur === m.blobUrl) { refreshUI(); return; }
    if (!cur) {
      /* 还没挂过源：直接换成下好的本地 Blob，等用户点播放时秒开 */
      audio.src = m.blobUrl;
      audio.setAttribute('data-tid', trackList[i].id || String(i));
      try { audio.preload = 'auto'; audio.load(); } catch (e) {}
      refreshUI();
      return;
    }
    /* 正在听流式源（或停在流式源中途）：记下进度，切到本地 Blob 后回到原位置继续 */
    var endedNow = audio.ended;
    swapResume = { pos: endedNow ? 0 : (audio.currentTime || 0), play: !audio.paused && !endedNow };
    swapping = true;
    audio.src = m.blobUrl;
    audio.setAttribute('data-tid', trackList[i].id || String(i));
    try { audio.load(); } catch (e) {}
    refreshUI();
  }

  function attachTrack(i) {
    if (!audio || !trackList[i]) return;
    var src = localReady(i) ? med(i).blobUrl : trackSrc(i);
    if (!src || audio.getAttribute('src') === src) return;
    var tid = trackList[i].id || String(i);
    var same = audio.getAttribute('data-tid') === tid;
    var pos = same ? (audio.currentTime || 0) : 0;     /* 同一首暂停中途换源：保留播放位置 */
    swapResume = null; swapping = false;
    audio.src = src;
    audio.setAttribute('data-tid', tid);
    if (pos > 0.05 && !audio.ended) swapResume = { pos: pos, play: false };
    try { audio.load(); } catch (e) {}
  }

  function setBig(on) {
    if (!anthemPlay) return;
    anthemPlay.classList.toggle('is-playing', !!on);
  }
  function syncPlayAria() {
    if (!anthemPlay || !audio) return;
    var playing = !audio.paused && !audio.ended;
    anthemPlay.setAttribute('aria-pressed', playing ? 'true' : 'false');
    anthemPlay.setAttribute('aria-label', playing ? '暂停《国际歌》' : '播放《国际歌》');
  }
  /* 已点播放但数据还不够：缓冲中 */
  function isWaiting() {
    return !!audio && !audio.paused && !audio.ended && audio.readyState < 3;
  }
  function playAnthem() {
    if (!audio) return;
    var want = localReady(trackIdx) ? med(trackIdx).blobUrl : trackSrc(trackIdx);
    if (want && audio.getAttribute('src') !== want) attachTrack(trackIdx);
    autoShrunk = false;
    var p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(function () { setBig(false); syncPlayAria(); refreshLoadUI(); });
    refreshLoadUI();
  }
  function pauseAnthem() {
    if (!audio) return;
    audio.pause();
    setBig(false);
  }
  function pickTrack(idx) {
    if (!audio || !trackList[idx]) return;
    trackIdx = idx;
    try { localStorage.setItem(TRACK_KEY, trackList[idx].id); } catch (e) {}
    autoShrunk = false;
    audio.pause();
    for (var pk = 0; pk < trackList.length; pk++) if (pk !== idx) abortPrefetch(pk);
    if (med(idx).state === 'idle' || med(idx).state === 'error') prefetch(idx);
    playAnthem();
  }

  /* ---- 加载态 UI ---- */
  function refreshLoadUI() {
    var wait = isWaiting();
    if (anthemLoad) {
      anthemLoad.hidden = !wait;
      anthemLoad.classList.toggle('is-indet', wait);
      if (wait && anthemLoadBar) {
        var frac = 0;
        try {
          var d = audio.duration;
          if (isFinite(d) && d > 0 && audio.buffered && audio.buffered.length) {
            frac = audio.buffered.end(audio.buffered.length - 1) / d;
          }
        } catch (e) {}
        if (frac > 0.03) {
          anthemLoad.classList.remove('is-indet');
          anthemLoadBar.style.width = Math.min(100, frac * 100).toFixed(1) + '%';
        } else {
          anthemLoadBar.style.width = '';      /* 进度未知：交给流光动画，避免残留旧的确定进度 */
        }
      } else if (anthemLoadBar) {
        anthemLoadBar.style.width = '';
      }
    }
    if (anthemPlay) anthemPlay.classList.toggle('is-loading', wait);
    syncTrackLoading();
  }
  function syncTrackLoading() {
    if (!tracksList) return;
    var btn = tracksList.querySelector('.track.is-current');
    if (!btn) return;
    var m = med(trackIdx);
    var loading = m.state === 'loading';
    var wait = isWaiting();
    var playing = !!(audio && !audio.paused && !audio.ended);
    var busy = loading || wait;
    btn.classList.toggle('is-loading', busy);
    btn.classList.toggle('is-indet', busy && !(m.total > 0));
    btn.style.setProperty('--p', (medFrac(trackIdx) * 100).toFixed(1));
    var txt = btn.querySelector('.track__txt');
    if (!txt) return;
    var pct = Math.round(medFrac(trackIdx) * 100);
    var label;
    if (wait) label = (loading && pct > 0) ? '缓冲中 ' + pct + '%' : '缓冲中…';
    else if (playing) label = '播放中';
    else if (loading) label = pct > 0 ? '加载中 ' + pct + '%' : '加载中…';
    else label = '当前';
    if (txt.textContent !== label) txt.textContent = label;
  }
  function escHtml(v) {
    return String(v == null ? '' : v).replace(/[<>&]/g, function (c) { return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;'; });
  }
  function refreshUI() {
    renderTracks();
    refreshLoadUI();
  }
  function renderTracks() {
    if (!tracksList) return;
    var playing = !!(audio && !audio.paused && !audio.ended);
    var html = '';
    for (var j = 0; j < trackList.length; j++) {
      var t = trackList[j];
      var cur = j === trackIdx;
      var title = escHtml(t.title || '国际歌');
      var note = escHtml(t.note || '');
      html += '<li><button class="track' + (cur ? ' is-current' : '') + (cur && playing ? ' is-playing' : '') + '" type="button" data-track="' + j + '"' + (cur ? ' aria-current="true"' : '') + ' style="--p:' + (medFrac(j) * 100).toFixed(1) + '">' +
        '<span class="track__idx">' + (j + 1) + '</span>' +
        '<span class="track__body"><span class="track__title">' + title + '</span>' + (note ? '<span class="track__note">' + note + '</span>' : '') + '</span>' +
        '<span class="track__tag"><i></i><span class="track__txt"></span></span>' +
        '</button></li>';
    }
    tracksList.innerHTML = html;
    syncTrackLoading();
  }
  function openTracks() {
    if (!tracksBox) return;
    if (tracksTimer) { clearTimeout(tracksTimer); tracksTimer = null; }
    tracksBox.classList.remove('is-closing');
    renderTracks();
    tracksBox.hidden = false;
    var card = tracksBox.querySelector('.tracks__card');
    if (card) { try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); } }
  }
  function closeTracks() {
    if (!tracksBox || tracksBox.hidden || tracksBox.classList.contains('is-closing')) return;
    closeTracksOnPlay = false;
    tracksBox.classList.add('is-closing');
    tracksTimer = setTimeout(function () {
      tracksBox.hidden = true;
      tracksBox.classList.remove('is-closing');
      tracksTimer = null;
    }, 180);
    if (anthemVerBtn) { try { anthemVerBtn.focus({ preventScroll: true }); } catch (e) {} }
  }

  if (audio && anthemPlay) {
    anthemPlay.addEventListener('click', function () {
      if (audio.paused || audio.ended) playAnthem(); else pauseAnthem();
    });
    audio.addEventListener('play', function () {
      syncPlayAria();
      refreshLoadUI();
    });
    audio.addEventListener('playing', function () {
      if (!swapping) autoShrunk = false;
      setBig(!autoShrunk);
      syncPlayAria();
      refreshUI();
      if (closeTracksOnPlay) { closeTracksOnPlay = false; closeTracks(); }
    });
    audio.addEventListener('waiting', function () { refreshLoadUI(); });
    audio.addEventListener('stalled', function () { refreshLoadUI(); });
    audio.addEventListener('canplay', function () { refreshLoadUI(); });
    audio.addEventListener('canplaythrough', function () { refreshLoadUI(); });
    audio.addEventListener('loadedmetadata', function () {
      if (swapResume) {
        var sr = swapResume; swapResume = null; swapping = false;
        var dur = isFinite(audio.duration) ? audio.duration : 0;
        if (sr.pos > 0) {
          try { audio.currentTime = dur > 0 ? Math.min(sr.pos, Math.max(0, dur - 0.15)) : sr.pos; } catch (e) {}
        }
        if (sr.play) {
          var pr = audio.play();
          if (pr && typeof pr.catch === 'function') pr.catch(function () { setBig(false); syncPlayAria(); refreshLoadUI(); });
        }
      }
      refreshUI();
    });
    audio.addEventListener('pause', function () {
      if (swapping) return;
      if (!audio.paused) return;     /* pause 事件延迟到达时可能已重新 play */
      setBig(false);
      syncPlayAria();
      refreshUI();
    });
    audio.addEventListener('ended', function () {
      autoShrunk = false;
      closeTracksOnPlay = false;
      setBig(false);
      syncPlayAria();
      refreshUI();
    });
    audio.addEventListener('timeupdate', function () {
      if (audio.paused || autoShrunk) return;
      var d = audio.duration;
      if (!isFinite(d) || d <= 0) return;
      var remain = d - audio.currentTime;
      var lead = Math.max(8, Math.min(15, d * 0.1));   /* 临近尾声（约最后 10%，8~15 秒）自动缩回 */
      if (remain <= lead) {
        autoShrunk = true;
        setBig(false);
      }
    });
    audio.addEventListener('error', function () {
      swapping = false; swapResume = null;
      var mm = med(trackIdx);
      if (mm.state === 'loading') mm.state = 'error';
      setBig(false); syncPlayAria();
      refreshUI();
    });
    /* 首屏渲染完再开始整首预取，不抢首屏带宽 */
    var startAnthemPrefetch = function () { prefetch(trackIdx); };
    if (document.readyState === 'complete') setTimeout(startAnthemPrefetch, 350);
    else window.addEventListener('load', function () { setTimeout(startAnthemPrefetch, 350); });
  }

  if (tracksBox) {
    renderTracks();
    if (anthemVerBtn) anthemVerBtn.addEventListener('click', openTracks);
    if (tracksDone) tracksDone.addEventListener('click', closeTracks);
    tracksBox.addEventListener('click', function (e) {
      if (e.target.closest('[data-tracks-close]')) { closeTracks(); return; }
      var btn = e.target.closest('.track');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-track'), 10);
      if (idx === trackIdx) {
        if (audio && audio.paused) playAnthem();
        closeTracks();
        return;
      }
      var already = localReady(idx);
      pickTrack(idx);
      if (already) closeTracks();
      else closeTracksOnPlay = true;   /* 等待开播后自动收起面板，期间在行内看加载进度 */
    });
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    if (dmSet && !dmSet.hidden) closeDmSet();
    closeEgg();
    closeTracks();
    if (readerOpen) closeReader(true);
    var key = (location.hash || '').replace(/^#\/?/, '').trim();
    if (key) showFigure(key); else showHome();
  }
  window.addEventListener('hashchange', route);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (egg && !egg.hidden) { closeEgg(); return; }
    if (tracksBox && !tracksBox.hidden) { closeTracks(); return; }
    if (dmSet && !dmSet.hidden) { closeDmSet(); return; }
    if (readerOpen) {
      if (readerMode === 'full') { setFullscreen(false); return; }
      closeReader();
      return;
    }
    if (current) location.hash = '#/';
  });

  route();
})();

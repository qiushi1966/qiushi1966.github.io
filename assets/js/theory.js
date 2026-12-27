/* =========================================================
   《国际歌》前「理论脑图」：纯点线的 Canvas 3D 关系网络
   ---------------------------------------------------------
   · 词条（马克思主义 / 列宁主义 / 毛泽东主义）在 3D 空间里织成一团悬浮的「记忆星云」：
     马克思主义核心居中，其余马克思主义词条聚成核球，列宁主义是一团偏左上的星团，
     毛泽东主义铺满外层球壳；节点在球体空间内随机分布，配合强透视（近大远小）、
     景深雾化、直线与曲线混搭的连线、节点柔光与漂浮微尘，旋转时有真实的立体纵深；
     自动缓慢旋转（可拖动带惯性、滚轮 / 双指捏合 / 按钮缩放）；选中某个词条或
     聚焦流派后星云停下方便查看，取消后恢复自转；默认放大铺满屏幕；
     到这一屏时顶栏弹幕按钮会变成「星云转速」按钮（点击弹出 0×–8× 转速滑杆）；
   · 默认黑白灰；悬停 / 长按（或轻点）选中后对应流派点亮颜色，左下角玻璃卡片显示释义；
   · 流派图例可聚焦某一流派；滚出视野自动暂停 rAF，省电省内存；
   · 纯 2D Canvas 自写 3D 投影，无任何第三方库。
   ========================================================= */
(function () {
  'use strict';
  var DATA = window.THEORY_DATA;
  var stage = document.getElementById('theoryStage');
  var canvas = document.getElementById('theoryCanvas');
  if (!DATA || !stage || !canvas) return;
  var ctx = canvas.getContext('2d');
  var legendEl = document.getElementById('theoryLegend');
  var cardEl = document.getElementById('theoryCard');
  var tagEl = document.getElementById('theoryTag');
  var nameEl = document.getElementById('theoryName');
  var descEl = document.getElementById('theoryDesc');

  /* ---------------- 构建节点 / 连线 ---------------- */
  var groups = DATA.groups || [];
  var groupName = {};
  var groupIdx = {};
  for (var gi = 0; gi < groups.length; gi++) { groupName[groups[gi].id] = groups[gi].name; groupIdx[groups[gi].id] = gi; }

  /* 常驻显示标签的重点词条（其余节点悬停/点击时才显示名称） */
  var MAJOR_IDS = {
    surplus: 1, manifesto: 1, imperialism: 1,
    'new-democratic': 1, 'mass-line': 1, 'cultural-rev': 1
  };
  var nodes = [], byId = {};
  for (var ni = 0; ni < DATA.nodes.length; ni++) {
    var raw = DATA.nodes[ni];
    var node = {
      id: raw[0], label: raw[1], g: raw[2], desc: raw[3],
      hub: raw[4] === 1, major: raw[4] === 1 || raw[4] === 0 || !!MAJOR_IDS[raw[0]]
    };
    node.i = ni;
    nodes.push(node);
    byId[node.id] = ni;
  }
  var N = nodes.length;
  var i;

  /* 流派配色：马克思主义 亮黄 / 列宁主义 暗红 / 毛泽东主义 亮红（浅色、深色各一档） */
  var GROUP_RGB = {
    marx:   { light: [232, 166, 0],  dark: [255, 214, 10] },   /* 亮黄 */
    lenin:  { light: [176, 42, 42],  dark: [198, 60, 60] },    /* 暗红（不过暗，与亮红拉开层次） */
    maoism: { light: [238, 44, 44],  dark: [255, 66, 66] }     /* 亮红 */
  };

  /* ---------------- 3D 记忆星云布局 ----------------
     不是一张摊平的网，而是一团悬浮在 3D 空间里的记忆星云：
     · 中心是「马克思主义」核心；其余马克思主义词条聚在核球的内部球层；
     · 列宁主义聚成偏左上的一团星团；毛泽东主义铺满外层球壳；
     · 每个节点的方向与半径都由确定性伪随机生成（每次打开长得一样），
       配合强透视、景深雾化和丝状曲线连线，旋转时有真实的立体纵深。 */
  var byGroup = { marx: [], lenin: [], maoism: [] };
  for (i = 0; i < N; i++) if (byGroup[nodes[i].g]) byGroup[nodes[i].g].push(i);

  var CENTER_ID = byId['marxism'];
  if (CENTER_ID === undefined) CENTER_ID = byGroup.marx[0];
  var centerIdx = CENTER_ID;

  /* 确定性伪随机（Mulberry32）：每次打开形状一致 */
  function seededRand(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var pos = new Float64Array(N * 3);
  /* 列宁主义星团的方向轴（初始视角下偏左上） */
  var AX = -0.52, AY = 0.62, AZ = -0.59;
  (function placeCloud() {
    var al = Math.sqrt(AX * AX + AY * AY + AZ * AZ);
    AX /= al; AY /= al; AZ /= al;
    var rand = seededRand(0x19660712);
    function randDir() {              /* 球面上均匀随机的方向 */
      var z = rand() * 2 - 1;
      var a = rand() * Math.PI * 2;
      var rr = Math.sqrt(Math.max(0, 1 - z * z));
      return [Math.cos(a) * rr, z, Math.sin(a) * rr];
    }
    function put(id, d, r) {
      pos[id * 3] = d[0] * r; pos[id * 3 + 1] = d[1] * r; pos[id * 3 + 2] = d[2] * r;
    }
    function dotA(d) { return d[0] * AX + d[1] * AY + d[2] * AZ; }
    var k, d, r;
    pos[CENTER_ID * 3] = 0; pos[CENTER_ID * 3 + 1] = 0; pos[CENTER_ID * 3 + 2] = 0;

    /* 1) 核内：其余马克思主义词条，半径 0.24 ~ 0.52 的核球 */
    var marxInner = byGroup.marx.filter(function (id0) { return id0 !== CENTER_ID; });
    for (k = 0; k < marxInner.length; k++) {
      d = randDir();
      r = 0.24 + 0.28 * Math.pow(rand(), 0.85);
      put(marxInner[k], d, r);
    }
    /* 2) 列宁主义：围绕方向轴 A 的一团星团，半径 0.46 ~ 0.88 */
    for (k = 0; k < byGroup.lenin.length; k++) {
      do { d = randDir(); } while (dotA(d) < 0.16);
      r = 0.46 + 0.42 * Math.pow(rand(), 0.8);
      put(byGroup.lenin[k], d, r);
    }
    /* 3) 毛泽东主义：铺满外层球壳（避开列宁主义那一团），半径 0.58 ~ 1.10 */
    for (k = 0; k < byGroup.maoism.length; k++) {
      do { d = randDir(); } while (dotA(d) > 0.20);
      r = 0.58 + 0.52 * Math.pow(rand(), 0.9);
      put(byGroup.maoism[k], d, r);
    }
    /* 兜底：未放置的节点放到外层球壳 */
    for (k = 0; k < N; k++) {
      if (k === CENTER_ID) continue;
      if (pos[k * 3] === 0 && pos[k * 3 + 1] === 0 && pos[k * 3 + 2] === 0) {
        d = randDir(); put(k, d, 0.55 + 0.5 * rand());
      }
    }
  })();

  /* 归一化：把包围盒中心移到原点（构图居中），再把最大半轴拉到 1 */
  (function normalize() {
    var j, ax, mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
    for (j = 0; j < N; j++) {
      ax = pos[j * 3]; if (ax < mnx) mnx = ax; if (ax > mxx) mxx = ax;
      ax = pos[j * 3 + 1]; if (ax < mny) mny = ax; if (ax > mxy) mxy = ax;
      ax = pos[j * 3 + 2]; if (ax < mnz) mnz = ax; if (ax > mxz) mxz = ax;
    }
    var ox = (mnx + mxx) / 2, oy = (mny + mxy) / 2, oz = (mnz + mxz) / 2;
    var half = Math.max((mxx - mnx) / 2, (mxy - mny) / 2, (mxz - mnz) / 2) || 1;
    var sc = 1 / half;
    for (j = 0; j < N; j++) {
      pos[j * 3] = (pos[j * 3] - ox) * sc;
      pos[j * 3 + 1] = (pos[j * 3 + 1] - oy) * sc;
      pos[j * 3 + 2] = (pos[j * 3 + 2] - oz) * sc;
    }
  })();

  /* ---------------- 连线：核内辐射 + 同组语义 + 近邻丝线 + 跨组链接 ----------------
     直线与曲线混搭：核内辐射是笔直的射线，语义与近邻连线部分是直线、部分带弧度
     （linkBend，非 0 时画成有机的丝线）。 */
  var links = [], linkSeen = {}, linkSame = [], linkBridge = [], linkBend = [];
  var bendRand = seededRand(0x5eed7777);
  function addLink(a, b, isBridge, bend) {
    if (a === b || a < 0 || b < 0 || a >= N || b >= N) return;
    var key = a < b ? a + '-' + b : b + '-' + a;
    if (linkSeen[key]) {
      if (!isBridge) linkBridge[linkSeen[key] - 1] = false;   /* 同一条线既是丝线又有语义关联 → 按丝线画 */
      return;
    }
    linkSeen[key] = links.length + 1;
    links.push([a, b]);
    linkSame.push(nodes[a].g === nodes[b].g);
    linkBridge.push(!!isBridge);
    if (bend === undefined) {
      /* 直线与曲线混搭：约四成是完全笔直的直线，其余带不同弧度的曲线 */
      bend = bendRand() < 0.42 ? 0 : (bendRand() < 0.5 ? -1 : 1) * (0.08 + bendRand() * 0.22);
    }
    linkBend.push(bend);
  }
  var hubs = {}, members = {};
  for (i = 0; i < N; i++) {
    if (nodes[i].hub) hubs[nodes[i].g] = i;
    if (!members[nodes[i].g]) members[nodes[i].g] = [];
    members[nodes[i].g].push(i);
  }
  function dist2(a, b) {
    var dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2];
    return dx * dx + dy * dy + dz * dz;
  }

  /* 1) 中心核心 → 其余马克思主义词条（核内辐射：笔直的射线） */
  for (i = 0; i < N; i++) {
    if (i !== CENTER_ID && nodes[i].g === 'marx') addLink(CENTER_ID, i, false, 0);
  }
  /* 2) 语义关联（bridges）：同组的画成普通丝线，跨组的画得极淡 */
  (DATA.bridges || []).forEach(function (pair) {
    if (!pair || pair.length < 2) return;
    var a = byId[pair[0]], b = byId[pair[1]];
    if (a === undefined || b === undefined) return;
    addLink(a, b, nodes[a].g !== nodes[b].g);
  });
  /* 3) 近邻丝线：每个节点连向同组里最近的 1 ~ 2 个邻居（长线不连，避免糊成一团） */
  var NEAR_D2 = 0.66 * 0.66;
  for (i = 0; i < N; i++) {
    if (i === CENTER_ID) continue;
    var sameG = byGroup[nodes[i].g], best1 = -1, best2 = -1, d1 = 1e9, d2 = 1e9, j, dd;
    for (j = 0; j < sameG.length; j++) {
      var q = sameG[j];
      if (q === i) continue;
      dd = dist2(i, q);
      if (dd < d1) { d2 = d1; best2 = best1; d1 = dd; best1 = q; }
      else if (dd < d2) { d2 = dd; best2 = q; }
    }
    if (best1 >= 0 && d1 < NEAR_D2) addLink(i, best1, false);
    if (best2 >= 0 && d2 < NEAR_D2) addLink(i, best2, false);
  }
  var adj = [];
  for (i = 0; i < N; i++) adj.push([]);
  links.forEach(function (l, li) {
    adj[l[0]].push([l[1], li]);
    adj[l[1]].push([l[0], li]);
  });

  /* ---------------- 状态 ---------------- */
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var w = 0, h = 0, dpr = 1;
  var narrow = window.innerWidth < 560;
  var ROT_X0 = narrow ? -0.34 : -0.28, ROT_Y0 = 0.0;
  var rotX = ROT_X0, rotY = ROT_Y0;
  var ZOOM0 = 1.14;
  var zoom = ZOOM0, ZOOM_MIN = 0.55, ZOOM_MAX = 3.2;
  var velX = 0, velY = 0;
  var autoW = 1, idleAt = 0;
  /* 星云自转速度倍率（0 = 暂停；顶栏转速按钮可调，存 localStorage） */
  var SPIN_KEY = 'lib-spin-mul';
  var spinMul = 1;
  try {
    var sm0 = parseFloat(localStorage.getItem(SPIN_KEY));
    if (isFinite(sm0) && sm0 >= 0 && sm0 <= 8) spinMul = sm0;
  } catch (e) {}
  var dragging = false, moved = false, lastX = 0, lastY = 0, startX = 0, startY = 0;
  var LONG_PRESS_MS = 460;
  var pressTimer = 0, pressNode = -1, pressAt = 0, longPressFired = false;
  function cancelPress() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
    pressNode = -1;
  }
  var pointer = { x: -1, y: -1, inside: false };
  var hover = -1;
  var selected = 0, hasSelected = false, focusGroup = null;
  var proj = [];
  for (i = 0; i < N; i++) proj.push({ x: 0, y: 0, z: 0, k: 1, r: 2 });
  var inView = false, running = false, raf = 0, lastT = 0, lastDraw = 0, dirty = true;
  function poke() { dirty = true; if (!running) draw(performance.now()); }
  var CAM = 3.2;   /* 焦距：越小透视越强，近大远小越明显 */
  /* 自动适配屏幕：在若干旋转角度下采样投影后的最大半径（单位 R），保证整团星云怎么转都在画面内 */
  var KMAX = 1;
  (function measureExtent() {
    var si, ri, j, ry, rx, cyv, syv, cxv, sxv, x, y, z, x1, z1, y2, z2, kk, d, best = 0;
    for (si = 0; si < 24; si++) {
      ry = Math.PI * 2 * si / 24;
      cyv = Math.cos(ry); syv = Math.sin(ry);
      for (ri = 0; ri < 6; ri++) {
        rx = -0.34 + 0.52 * ri / 5;
        cxv = Math.cos(rx); sxv = Math.sin(rx);
        for (j = 0; j < N; j++) {
          x = pos[j * 3]; y = pos[j * 3 + 1]; z = pos[j * 3 + 2];
          x1 = x * cyv + z * syv; z1 = -x * syv + z * cyv;
          y2 = y * cxv - z1 * sxv; z2 = y * sxv + z1 * cxv;
          kk = CAM / (CAM - z2);
          d = x1 * x1 * kk * kk + y2 * y2 * kk * kk;
          if (d > best) best = d;
        }
      }
    }
    KMAX = Math.sqrt(best) || 1;
  })();
  var hlKey = '', hlOn = null, hlEdge = null, hlGroup = null;

  /* 星尘：极淡的漂浮微尘，给 3D 空间一点纵深与空气感 */
  var DUST = [];
  (function () {
    var dr = seededRand(0x9e3779b9);
    for (var d = 0; d < 44; d++) {
      var dz = dr() * 2 - 1, da = dr() * Math.PI * 2, dh = Math.sqrt(Math.max(0, 1 - dz * dz));
      var rad = 0.62 + dr() * 0.72;
      DUST.push([Math.cos(da) * dh * rad, dz * rad, Math.sin(da) * dh * rad, 0.5 + dr() * 1.1]);
    }
  })();

  /* ---------------- 高亮表 ---------------- */
  function computeHighlight(active, groupFocus) {
    var key = active + '|' + (groupFocus || '');
    if (key === hlKey && hlOn) return;
    hlKey = key;
    hlOn = new Float32Array(N);
    hlEdge = new Float32Array(links.length);
    hlGroup = groupFocus;
    var i, k;
    if (groupFocus) {
      for (i = 0; i < N; i++) hlOn[i] = nodes[i].g === groupFocus ? 1 : 0.14;
      for (k = 0; k < links.length; k++) {
        hlEdge[k] = (nodes[links[k][0]].g === groupFocus && nodes[links[k][1]].g === groupFocus) ? 1 : 0;
      }
      return;
    }
    if (active < 0) {
      for (i = 0; i < N; i++) hlOn[i] = 1;
      for (k = 0; k < links.length; k++) hlEdge[k] = 1;
      return;
    }
    for (i = 0; i < N; i++) hlOn[i] = 0.15;
    hlOn[active] = 1;
    for (i = 0; i < adj[active].length; i++) {
      hlOn[adj[active][i][0]] = 0.9;
      hlEdge[adj[active][i][1]] = 2;
    }
  }

  /* ---------------- 绘制 ---------------- */
  function roundRect(c, x, y, ww, hh, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + ww - r, y);
    c.quadraticCurveTo(x + ww, y, x + ww, y + r);
    c.lineTo(x + ww, y + hh - r);
    c.quadraticCurveTo(x + ww, y + hh, x + ww - r, y + hh);
    c.lineTo(x + r, y + hh);
    c.quadraticCurveTo(x, y + hh, x, y + hh - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function draw(now) {
    if (!w || !h) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    var ink = dark ? [245, 245, 247] : [29, 29, 31];
    var bgRGBA = dark ? 'rgba(0,0,0,.72)' : 'rgba(251,251,253,.86)';
    var inkA = function (a) { return 'rgba(' + ink[0] + ',' + ink[1] + ',' + ink[2] + ',' + a.toFixed(3) + ')'; };
    var gCol = function (g) { var c = GROUP_RGB[g] || GROUP_RGB.marx; return dark ? c.dark : c.light; };
    var rgba = function (c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; };

    var narrowNow = w < 560;
    var padT = narrowNow ? 98 : 78, padB = narrowNow ? 164 : 2;
    var avH = Math.max(120, h - padT - padB);
    var cx = w * 0.5, cy = padT + avH * 0.5;
    var R = Math.min(w * 0.46, avH * 0.5) / KMAX * zoom;

    if (pointer.inside && !dragging) hover = pick(pointer.x, pointer.y);
    else if (dragging) hover = -1;
    else if (!pointer.inside) hover = -1;

    /* 悬停时按节点高亮；未悬停但点了节点也高亮；图例聚焦按流派 */
    var activeNode = -1;
    if (hover >= 0) {
      computeHighlight(hover, null);
      activeNode = hover;
    } else if (focusGroup) {
      computeHighlight(-1, focusGroup);
      activeNode = hubs[focusGroup];
    } else if (hasSelected) {
      computeHighlight(selected, null);
      activeNode = selected;
    } else {
      computeHighlight(-1, null);
    }
    if (!dragging) canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab';

    /* 默认整张网黑白灰；只有选中 / 悬停 / 聚焦流派时，对应流派才点亮颜色 */
    var colorMode = hover >= 0 || hasSelected || !!focusGroup;
    var activeG = hover >= 0 ? nodes[hover].g : (hasSelected ? nodes[selected].g : (focusGroup || ''));
    var activeCol = colorMode ? gCol(activeG) : ink;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    /* 极淡的中心氛围光，给 3D 一点空气感 */
    var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.58);
    grad.addColorStop(0, dark ? 'rgba(255,255,255,.055)' : 'rgba(148,22,22,.05)');
    grad.addColorStop(0.55, dark ? 'rgba(255,255,255,.012)' : 'rgba(29,29,31,.018)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    /* 3D 旋转 + 透视投影 */
    var tilt = reduced ? 0 : Math.sin(now * 0.00035) * 0.075;
    var rx = rotX + tilt, ry = rotY;
    var cyv = Math.cos(ry), syv = Math.sin(ry);
    var cxv = Math.cos(rx), sxv = Math.sin(rx);
    var i, x0, y0, z0, x1, z1, y2, z2, k;

    for (i = 0; i < N; i++) {
      x0 = pos[i * 3]; y0 = pos[i * 3 + 1]; z0 = pos[i * 3 + 2];
      x1 = x0 * cyv + z0 * syv;
      z1 = -x0 * syv + z0 * cyv;
      y2 = y0 * cxv - z1 * sxv;
      z2 = y0 * sxv + z1 * cxv;
      k = R * CAM / (CAM - z2);
      var p = proj[i];
      p.x = cx + x1 * k;
      p.y = cy - y2 * k;
      p.z = z2;
      p.k = k / R;
      p.r = (i === centerIdx ? 7.6 : (nodes[i].hub ? 5.0 : (nodes[i].major ? 3.6 : 2.7))) * p.k;
    }

    /* 星尘：画在丝线与节点之前，像悬浮在星云里的小光点 */
    for (var di = 0; di < DUST.length; di++) {
      var du = DUST[di];
      var dx1 = du[0] * cyv + du[2] * syv;
      var dz1 = -du[0] * syv + du[2] * cyv;
      var dy2 = du[1] * cxv - dz1 * sxv;
      var dz2 = du[1] * sxv + dz1 * cxv;
      var dk = R * CAM / (CAM - dz2);
      var ddp = Math.max(0, Math.min(1, (dz2 + 1) * 0.5));
      ctx.fillStyle = inkA((dark ? 0.03 : 0.025) + 0.16 * Math.pow(ddp, 1.4));
      ctx.beginPath();
      ctx.arc(cx + dx1 * dk, cy - dy2 * dk, du[3] * (0.45 + 0.75 * ddp), 0, Math.PI * 2);
      ctx.fill();
    }

    /* 连线：先画跨组关联（极淡），再画同组丝线（用所属流派颜色），
       每条线带一点弧度，像神经纤维；近处粗而亮、远处细而淡（景深雾化） */
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < links.length; i++) {
        var isBridge = linkBridge[i];
        if ((pass === 0) !== isBridge) continue;
        var a = links[i][0], b = links[i][1];
        var pa = proj[a], pb = proj[b];
        var lv = hlEdge[i];
        var depthMid = Math.max(0, Math.min(1, ((pa.z + pb.z) * 0.5 + 1) * 0.5));
        var tf = 0.18 + 0.82 * Math.pow(depthMid, 1.5);
        if (lv === 2) {
          /* 与悬停 / 选中点直接相连的线：点亮所属流派颜色 */
          ctx.strokeStyle = colorMode ? rgba(activeCol, 0.72 * Math.max(0.6, tf)) : inkA(0.5 * Math.max(0.6, tf));
          ctx.lineWidth = 1.45;
        } else if (lv === 0) {
          ctx.strokeStyle = inkA((dark ? 0.03 : 0.022) * tf);
          ctx.lineWidth = 1;
        } else if (isBridge) {
          ctx.strokeStyle = inkA((dark ? 0.07 : 0.055) * tf);
          ctx.lineWidth = 0.9;
        } else if (colorMode && linkSame[i] && nodes[a].g === activeG) {
          ctx.strokeStyle = rgba(activeCol, (dark ? 0.6 : 0.52) * tf);
          ctx.lineWidth = 0.8 + 0.6 * depthMid;
        } else {
          ctx.strokeStyle = inkA((dark ? 0.3 : 0.22) * tf);
          ctx.lineWidth = 0.65 + 0.55 * depthMid;
        }
        var ldx = pb.x - pa.x, ldy = pb.y - pa.y;
        var llen = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
        var loff = linkBend[i] * llen;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo((pa.x + pb.x) * 0.5 - ldy / llen * loff,
                             (pa.y + pb.y) * 0.5 + ldx / llen * loff, pb.x, pb.y);
        ctx.stroke();
      }
    }

    /* 当前节点（悬停 / 选中 / 聚焦流派）的大标签先占位，避免小标签撞上 */
    var cur = hover >= 0 ? hover : (hasSelected ? selected : (focusGroup ? hubs[focusGroup] : -1));
    var curLabel = null, labelRects = [];
    if (cur >= 0 && cur < N && proj[cur]) {
      var pcl = proj[cur];
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      var clw = ctx.measureText(nodes[cur].label).width;
      var clx = pcl.x + pcl.r + 10, cly = pcl.y - 20;
      if (clx + clw + 18 > w) clx = pcl.x - pcl.r - 10 - clw - 18;
      if (clx < 4) clx = 4;
      if (cly < 34) cly = 34;
      curLabel = { idx: cur, x: clx, y: cly, w: clw };
      labelRects.push({ x: clx - 10, y: cly - 14, w: clw + 20, h: 28 });
    }
    function hitsLabel(x, y, ww, hh) {
      for (var q = 0; q < labelRects.length; q++) {
        var rc = labelRects[q];
        if (x < rc.x + rc.w && x + ww > rc.x && y < rc.y + rc.h && y + hh > rc.y) return true;
      }
      return false;
    }

    /* 节点按深度由远到近 */
    var order = [];
    for (i = 0; i < N; i++) order.push(i);
    order.sort(function (p, q) { return proj[p].z - proj[q].z; });

    for (var oi = 0; oi < order.length; oi++) {
      i = order[oi];
      var nd = nodes[i], pp = proj[i];
      var lvl = hlOn[i];
      var isHot = i === hover || (hover < 0 && hasSelected && i === selected);
      var tinted = colorMode && nd.g === activeG;
      var col = tinted ? gCol(nd.g) : ink;
      var depthN = Math.max(0, Math.min(1, (pp.z + 1) * 0.5));
      var alpha = (0.28 + 0.72 * depthN) * (lvl >= 0.9 ? 1 : (lvl >= 0.5 ? 0.85 : 0.9));
      if (lvl < 0.5) alpha *= lvl < 0.3 ? (dark ? 0.55 : 0.42) : 0.78;

      /* 柔光晕（廉价两层）：给每个点一层淡淡的辉光，像悬浮着发光的记忆粒子 */
      if (!isHot && i !== centerIdx) {
        ctx.fillStyle = rgba(col, alpha * (0.045 + 0.075 * depthN));
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r * 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r * 1.75, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isHot) {
        var halo = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, pp.r * 4.8);
        halo.addColorStop(0, rgba(col, 0.42));
        halo.addColorStop(0.45, rgba(col, 0.16));
        halo.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r * 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(col, Math.min(1, alpha));
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, isHot ? pp.r + 1.6 : pp.r, 0, Math.PI * 2);
      ctx.fill();
      /* 浅色模式下给近处的大节点一点高光，像悬浮着的小球，增强体积感 */
      if (!dark && pp.r > 3.4 && lvl > 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,.42)';
        ctx.beginPath();
        ctx.arc(pp.x - pp.r * 0.32, pp.y - pp.r * 0.32, pp.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      /* 点亮的亮黄色节点在浅色背景上加一圈极细的深色描边，保证可辨 */
      if (!dark && tinted && nd.g === 'marx') {
        ctx.strokeStyle = 'rgba(120,80,0,.32)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      /* 中心的马克思主义节点：外圈细环，像网的圆心 */
      if (i === centerIdx) {
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r + 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = tinted ? rgba(col, 0.55) : inkA(0.3);
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      if ((nd.hub || nd.major) && lvl > 0.3 && (!curLabel || curLabel.idx !== i)) {
        /* 主节点小标签：按近到远绘制，撞上已有标签就暂不显示，旋转后再现身 */
        var la = (0.62 * (0.55 + 0.45 * pp.k)) * (isHot ? 1 : 0.9);
        if (hover >= 0 && hover !== i && lvl < 0.9) la *= 0.35;
        if (focusGroup && nd.g !== focusGroup) la *= 0.3;
        ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        var tw2 = ctx.measureText(nd.label).width;
        var tx2 = pp.x + pp.r + 6, ty2 = pp.y;
        if (tx2 + tw2 > w - 6) tx2 = Math.max(4, pp.x - pp.r - 6 - tw2);   /* 贴右缘时改放左侧，避免被裁 */
        if (!hitsLabel(tx2 - 2, ty2 - 8, tw2 + 4, 16)) {
          labelRects.push({ x: tx2 - 2, y: ty2 - 8, w: tw2 + 4, h: 16 });
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillStyle = inkA(la);
          ctx.fillText(nd.label, tx2, ty2 + 0.5);
        }
      }
    }

    /* 长按进度环：按住节点时绕节点转一圈，走满即选中 */
    if (pressNode >= 0 && !moved && proj[pressNode]) {
      var ppr = proj[pressNode];
      var frac = Math.max(0, Math.min(1, (now - pressAt) / LONG_PRESS_MS));
      ctx.beginPath();
      ctx.arc(ppr.x, ppr.y, ppr.r + 10, 0, Math.PI * 2);
      ctx.strokeStyle = inkA(0.2);
      ctx.lineWidth = 2;
      ctx.stroke();
      if (frac > 0) {
        ctx.beginPath();
        ctx.arc(ppr.x, ppr.y, ppr.r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.strokeStyle = inkA(0.9);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    /* 当前节点的大标签（胶囊底） */
    if (curLabel) {
      var txt = nodes[curLabel.idx].label;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = bgRGBA;
      roundRect(ctx, curLabel.x - 9, curLabel.y - 13, curLabel.w + 18, 26, 13);
      ctx.fill();
      ctx.fillStyle = colorMode ? rgba(gCol(nodes[curLabel.idx].g), 1) : inkA(1);
      ctx.fillText(txt, curLabel.x, curLabel.y + 0.5);
    }
    dirty = false;
  }

  /* ---------------- 命中检测 ---------------- */
  function pick(x, y) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < N; i++) {
      var p = proj[i];
      if (!p) continue;
      var dx = x - p.x, dy = y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var hit = Math.max(13 * zoom, p.r + 9);
      if (d < hit && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* ---------------- 卡片 / 图例 ---------------- */
  var cardSwapTimer = null;
  function showCard(idx) {
    var nd = nodes[idx] || nodes[0];
    if (!nd) return;
    if (cardEl) cardEl.setAttribute('data-g', (hasSelected || focusGroup) ? nd.g : '');
    if (tagEl) tagEl.textContent = groupName[nd.g] || '';
    if (nameEl) nameEl.textContent = nd.label;
    if (descEl) descEl.textContent = nd.desc || '';
    if (cardEl && !reduced) {
      cardEl.classList.remove('is-in');
      void cardEl.offsetWidth;
      cardEl.classList.add('is-in');
      clearTimeout(cardSwapTimer);
      cardSwapTimer = setTimeout(function () { cardEl.classList.remove('is-in'); }, 420);
    }
  }
  function syncLegend() {
    if (!legendEl) return;
    var btns = legendEl.querySelectorAll('.theory__lg');
    for (var b = 0; b < btns.length; b++) {
      var on = btns[b].getAttribute('data-g') === focusGroup;
      btns[b].classList.toggle('is-on', on);
      btns[b].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  if (legendEl) {
    var lhtml = '';
    for (var lg = 0; lg < groups.length; lg++) {
      lhtml += '<button class="theory__lg" type="button" data-g="' + groups[lg].id + '" aria-pressed="false"><i></i>' + groups[lg].name + '</button>';
    }
    legendEl.innerHTML = lhtml;
    legendEl.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.theory__lg') : null;
      if (!btn) return;
      var g = btn.getAttribute('data-g');
      if (focusGroup === g) {
        focusGroup = null; hasSelected = false; selected = hubs[g] || 0;
        idleAt = performance.now();          /* 取消聚焦 → 稍后恢复自转 */
        showCard(selected);
      } else {
        focusGroup = g; hasSelected = false;
        autoW = 0; velX = velY = 0;          /* 聚焦某流派 → 星云停下，方便查看 */
        selected = hubs[g] !== undefined ? hubs[g] : 0;
        showCard(selected);
      }
      syncLegend();
      poke();
    });
  }
  function setZoom(v, noDraw) {
    v = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v));
    if (Math.abs(v - zoom) < 0.0005) return;
    zoom = v;
    updateZoomButtons();
    if (!noDraw) poke();
  }
  var zoomInBtn = document.getElementById('theoryZoomIn');
  var zoomOutBtn = document.getElementById('theoryZoomOut');
  function updateZoomButtons() {
    if (zoomInBtn) zoomInBtn.disabled = zoom >= ZOOM_MAX - 0.001;
    if (zoomOutBtn) zoomOutBtn.disabled = zoom <= ZOOM_MIN + 0.001;
  }
  if (zoomInBtn) zoomInBtn.addEventListener('click', function () { setZoom(zoom * 1.28); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { setZoom(zoom / 1.28); });
  function resetView() {
    focusGroup = null; hasSelected = false; selected = 0;
    rotX = ROT_X0; rotY = ROT_Y0; velX = velY = 0; autoW = 0; idleAt = performance.now();
    zoom = ZOOM0; updateZoomButtons();
    showCard(0); syncLegend(); poke();
  }
  var resetBtn = document.getElementById('theoryReset');
  if (resetBtn) resetBtn.addEventListener('click', resetView);
  updateZoomButtons();
  showCard(0);

  /* ---------------- 尺寸 ---------------- */
  function resize() {
    var r = stage.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    dirty = true;
    draw(performance.now());
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);

  /* ---------------- 交互 ---------------- */
  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (ptrCount() === 2) {
      pinchStart = pinchDist(); pinchZoom = zoom;
      dragging = false; moved = true; velX = velY = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    dragging = true; moved = false; longPressFired = false;
    startX = lastX = e.clientX; startY = lastY = e.clientY;
    velX = velY = 0; autoW = 0;
    pointer.x = e.clientX - canvas.getBoundingClientRect().left;
    pointer.y = e.clientY - canvas.getBoundingClientRect().top;
    pointer.inside = true;
    canvas.style.cursor = 'grabbing';
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.pointerType === 'mouse') e.preventDefault();

    /* 长按节点 460ms 选中（转圈进度环），期间不动才生效 */
    cancelPress();
    var hit0 = pick(pointer.x, pointer.y);
    if (hit0 >= 0) {
      pressNode = hit0; pressAt = performance.now();
      var pid = e.pointerId;
      pressTimer = setTimeout(function () {
        pressTimer = 0;
        if (!dragging || moved || longPressFired) { pressNode = -1; return; }
        var hit = pressNode;
        pressNode = -1;
        longPressFired = true;
        dragging = false;
        velX = velY = 0;
        try { if (canvas.hasPointerCapture && canvas.hasPointerCapture(pid)) canvas.releasePointerCapture(pid); } catch (err) {}
        if (hit >= 0) {
          selected = hit; hasSelected = true; focusGroup = null;
          autoW = 0;                           /* 固定选中一个点后停止自转 */
          showCard(hit); syncLegend();
        }
        poke();
      }, LONG_PRESS_MS);
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (activePointers[e.pointerId]) { activePointers[e.pointerId].x = e.clientX; activePointers[e.pointerId].y = e.clientY; }
    if (ptrCount() >= 2 && pinchStart > 0) {
      cancelPress();
      var pd = pinchDist();
      if (pd > 0) setZoom(pinchZoom * pd / pinchStart);
      return;
    }
    if (longPressFired) return;
    var rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.inside = true;
    if (dragging) {
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 8) { moved = true; cancelPress(); }
      var s = 0.0056;
      rotY += dx * s;
      rotX = Math.max(-1.05, Math.min(1.05, rotX + dy * s));
      velY = Math.max(-6, Math.min(6, dx * s * 26));
      velX = Math.max(-5, Math.min(5, dy * s * 22));
      poke();
    } else {
      poke();
    }
  });
  function endDrag(e) {
    if (e) delete activePointers[e.pointerId];
    if (ptrCount() < 2) pinchStart = 0;
    cancelPress();
    if (longPressFired) {
      longPressFired = false;
      dragging = false;
      try { if (e && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      poke();
      return;
    }
    if (!dragging) return;
    dragging = false;
    try { if (e && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    idleAt = performance.now();
    canvas.style.cursor = 'grab';
    if (!moved && e && e.type === 'pointerup') {
      var hit = pick(pointer.x, pointer.y);
      velX = velY = 0;
      if (hit >= 0) {
        selected = hit; hasSelected = true; focusGroup = null;
        autoW = 0;                             /* 固定选中一个点后停止自转 */
        showCard(hit);
      } else {
        hasSelected = false; focusGroup = null;
        idleAt = performance.now();            /* 取消选中 → 稍后恢复自转 */
        if (cardEl) cardEl.removeAttribute('data-g');
      }
      syncLegend();
    }
    poke();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function (e) {
    if (e) delete activePointers[e.pointerId];
    pinchStart = 0; dragging = false; longPressFired = false; cancelPress(); idleAt = performance.now(); poke();
  });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });   /* 触屏长按节点不弹系统菜单 */

  /* 缩放：Ctrl/⌘ + 滚轮（触控板双指捏合会自带 ctrlKey）、双指触屏捏合、右上角 +/− 按钮 */
  canvas.addEventListener('wheel', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;   /* 普通滚轮留给页面滚动 */
    e.preventDefault();
    var f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0026));
    setZoom(zoom * f);
  }, { passive: false });
  var activePointers = {}, pinchStart = 0, pinchZoom = 1;
  function ptrCount() { var c = 0, kk; for (kk in activePointers) if (activePointers.hasOwnProperty(kk)) c++; return c; }
  function pinchDist() {
    var ids = [], kk;
    for (kk in activePointers) if (activePointers.hasOwnProperty(kk)) ids.push(activePointers[kk]);
    if (ids.length < 2) return 0;
    var dx = ids[0].x - ids[1].x, dy = ids[0].y - ids[1].y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  canvas.addEventListener('pointerleave', function () {
    pointer.inside = false;
    if (!dragging) { hover = -1; canvas.style.cursor = 'grab'; }
    if (!dragging) cancelPress();
    poke();
  });
  canvas.addEventListener('keydown', function (e) {
    var step = 0.12;
    if (e.key === 'ArrowLeft') rotY -= step;
    else if (e.key === 'ArrowRight') rotY += step;
    else if (e.key === 'ArrowUp') rotX = Math.max(-1.05, rotX - step);
    else if (e.key === 'ArrowDown') rotX = Math.min(1.05, rotX + step);
    else if (e.key === '+' || e.key === '=') { setZoom(zoom * 1.2); return; }
    else if (e.key === '-' || e.key === '_') { setZoom(zoom / 1.2); return; }
    else return;
    e.preventDefault(); poke();
  });
  canvas.style.cursor = 'grab';

  /* ---------------- 动画循环（仅可见时运行，30fps 上限） ---------------- */
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0;
    lastT = now;
    if (!dragging) {
      if (Math.abs(velX) > 0.002 || Math.abs(velY) > 0.002) {
        rotY += velY * dt;
        rotX = Math.max(-1.05, Math.min(1.05, rotX + velX * dt));
        velX *= Math.pow(0.02, dt);
        velY *= Math.pow(0.02, dt);
        dirty = true;
      }
      /* 自转：选中某个词条或聚焦流派时停下（固定住方便查看）；转速由 spinMul 调节，0 = 暂停 */
      if (!reduced && spinMul > 0 && !hasSelected && !focusGroup && now - idleAt > 1400) {
        autoW += (1 - autoW) * Math.min(1, dt * 1.8);
        rotY += 0.115 * spinMul * autoW * dt;
        dirty = true;
      }
    }
    if (dirty && (now - lastDraw >= 33 || reduced)) {
      lastDraw = now;
      draw(now);
    }
  }
  function start() {
    if (running || !inView || document.hidden) return;
    running = true; lastT = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0] && entries[0].isIntersecting;
      if (inView) { dirty = true; start(); } else stop();
    }, { threshold: 0.04 }).observe(stage);
  } else {
    inView = true; start();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else start();
  });
  window.addEventListener('resize', function () { poke(); }, { passive: true });
  resize();

  /* ================= 顶栏转速按钮 + 星云转速面板 =================
     滚到理论页时，顶栏的弹幕按钮换成「转速」按钮（body.on-theory，由 CSS 切换显隐），
     点击弹出转速面板（复用弹幕设置面板的样式）；离开理论页自动还原弹幕按钮。
     转速会话存 localStorage（lib-spin-mul）：0 = 暂停，0.2× ~ 8×。 */
  var SPIN_MIN = 0.2, SPIN_MAX = 8;
  var spinBtn = document.getElementById('spinBtn');
  var spinSet = document.getElementById('spinSet');
  var spinRange = document.getElementById('spinSpeed');
  var spinVal = document.getElementById('spinSpeedVal');
  function spinFmt(v) {
    if (v <= 0.001) return '暂停';
    return (v < 10 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v))) + '×';
  }
  function spinToSlider(v) {
    if (v <= 0.001) return 0;
    var tt = Math.log(Math.max(SPIN_MIN, Math.min(SPIN_MAX, v)) / SPIN_MIN) / Math.log(SPIN_MAX / SPIN_MIN);
    return Math.max(1, Math.min(100, Math.round(1 + 99 * tt)));
  }
  function sliderToSpin(t) {
    if (t <= 0) return 0;
    return SPIN_MIN * Math.pow(SPIN_MAX / SPIN_MIN, (Math.max(0, Math.min(100, t)) - 1) / 99);
  }
  function syncSpinUI() {
    if (spinRange) spinRange.value = String(spinToSlider(spinMul));
    if (spinVal) spinVal.textContent = spinFmt(spinMul);
  }
  function applySpin(v, persist) {
    spinMul = Math.max(0, Math.min(SPIN_MAX, v));
    if (spinMul > 0 && spinMul < SPIN_MIN) spinMul = SPIN_MIN;
    syncSpinUI();
    if (persist) { try { localStorage.setItem(SPIN_KEY, String(spinMul)); } catch (e) {} }
    if (running) { dirty = true; if (spinMul > 0) idleAt = Math.min(idleAt, performance.now()); }
    else poke();
  }
  if (spinRange) {
    spinRange.addEventListener('input', function () {
      applySpin(sliderToSpin(parseFloat(spinRange.value)), true);
    });
  }
  syncSpinUI();

  var spinTimer = null;
  function openSpinSet() {
    if (!spinSet) return;
    clearTimeout(spinTimer);
    spinSet.hidden = false;
    void spinSet.offsetWidth;
    spinSet.classList.add('is-open');
  }
  function closeSpinSet() {
    if (!spinSet || spinSet.hidden) return;
    clearTimeout(spinTimer);
    spinSet.classList.remove('is-open');
    spinTimer = setTimeout(function () { spinSet.hidden = true; }, 230);
    if (spinBtn) { try { spinBtn.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (spinBtn) spinBtn.addEventListener('click', openSpinSet);
  if (spinSet) {
    var spinDone = document.getElementById('spinSetDone');
    if (spinDone) spinDone.addEventListener('click', closeSpinSet);
    spinSet.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-spinset-close]')) closeSpinSet();
    });
  }
  /* Esc 关转速面板（theory.js 比 app.js 先注册，stopImmediatePropagation 避免触发路由） */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && spinSet && !spinSet.hidden) {
      e.stopImmediatePropagation();
      closeSpinSet();
    }
  });

  /* 当前是否停在理论页：舞台覆盖视口中央一半高度即算「到这个页面」 */
  var theoryOn = false;
  function syncTheoryView() {
    var r = stage.getBoundingClientRect();
    var mid = (window.innerHeight || document.documentElement.clientHeight || 0) * 0.5;
    var on = r.width > 0 && r.height > 0 && r.top <= mid && r.bottom >= mid;
    if (on === theoryOn) return;
    theoryOn = on;
    document.body.classList.toggle('on-theory', on);
    if (!on && spinSet && !spinSet.hidden) closeSpinSet();
  }
  window.addEventListener('scroll', syncTheoryView, { passive: true });
  window.addEventListener('resize', syncTheoryView);
  window.addEventListener('hashchange', syncTheoryView);
  window.addEventListener('load', syncTheoryView);
  syncTheoryView();
})();

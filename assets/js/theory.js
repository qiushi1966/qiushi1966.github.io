/* =========================================================
   《国际歌》前「理论脑图」：纯点线的 Canvas 3D 关系网络
   ---------------------------------------------------------
   · 词条（马克思主义 / 列宁主义 / 毛泽东主义）在 3D 空间里织成一张同心圆大网：
     马克思主义在圆心向外辐射，四个同心圈层层展开；自动缓慢旋转，可拖动旋转（带惯性）、
     滚轮 / 双指捏合 / 按钮缩放；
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

  /* ---------------- 3D 网形布局：马克思主义居中，向四周辐射成一张巨大的网 ----------------
     中心是「马克思主义」主节点；其余马克思主义词条铺在内圈球壳，列宁主义与毛泽东主义词条
     铺在外圈球壳并分居两片，全部用斐波那契球面分布 + 半径起伏形成立体网状；连线取
     中心辐射线 + 全网 3D 最近邻 + 跨组 bridges。 */
  var byGroup = { marx: [], lenin: [], maoism: [] };
  for (i = 0; i < N; i++) if (byGroup[nodes[i].g]) byGroup[nodes[i].g].push(i);

  var CENTER_ID = byId['marxism'];
  if (CENTER_ID === undefined) CENTER_ID = byGroup.marx[0];
  var centerIdx = CENTER_ID;

  var pos = new Float64Array(N * 3);
  /* 同心圆网：中心 → 第 1 ~ 4 圈（10 / 21 / 30 / 45 个点）。
     第 1、2 圈是其余马克思主义词条；第 3、4 圈是列宁主义（左上扇区）与毛泽东主义。
     但每一圈都不是标准圆：角度、半径、圆心、高度都带有机抖动，像自然生长的网。 */
  var RING_COUNTS = [10, 21, 30, 45];
  var RING_RADII = [0.245, 0.485, 0.74, 1.02];
  var ringNodes = [];   /* 每圈节点按角度从 0 到 2π 排序 */

  /* 确定性伪随机（Mulberry32）：每次打开形状一致，但看起来像自然生长，而不是规整同心圆 */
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

  (function placeWeb() {
    var rand = seededRand(0x19660712);
    var ri, k, cnt, r, th, x, y, z, id, step, phase, jit, ox, oz;
    var marxInner = byGroup.marx.filter(function (id0) { return id0 !== CENTER_ID; });
    /* 第 3、4 圈里列宁主义占的扇区（偏左上） */
    var LENIN_QUOTA = [0, 0, 10, 16];
    var SECTOR_C = Math.PI * 0.98;   /* 扇区中心角（约左上） */
    var mIdx = 0, lIdx = 0, miIdx = 0;
    for (ri = 0; ri < 4; ri++) {
      cnt = RING_COUNTS[ri];
      step = Math.PI * 2 / cnt;
      phase = 0.25 + rand() * Math.PI * 2;
      /* 每圈圆心略微偏移：不再严格同心 */
      ox = ri === 0 ? 0 : (rand() - 0.5) * 0.085 * ri;
      oz = ri === 0 ? 0 : (rand() - 0.5) * 0.085 * ri;
      var arr = [];
      for (k = 0; k < cnt; k++) {
        /* 角度抖动：每个点在自己的格子里随机偏移（越外圈偏得越多），但不越过邻格 */
        jit = (rand() - 0.5) * step * (0.62 + 0.16 * ri);
        arr.push({ th: phase + step * k + jit });
      }
      /* 第 3、4 圈按离扇区中心的角距选出列宁主义名额，其余是毛泽东主义 */
      var leninSet = {};
      if (LENIN_QUOTA[ri] > 0) {
        var byNear = arr.map(function (o, idx) {
          var dth = Math.atan2(Math.sin(o.th - SECTOR_C), Math.cos(o.th - SECTOR_C));
          return { idx: idx, d: Math.abs(dth) };
        }).sort(function (p, q) { return p.d - q.d; });
        for (k = 0; k < LENIN_QUOTA[ri] && k < byNear.length; k++) leninSet[byNear[k].idx] = 1;
      }
      var ids = [];
      for (k = 0; k < cnt; k++) {
        if (ri < 2) id = marxInner[mIdx++];
        else if (leninSet[k]) id = byGroup.lenin[lIdx++];
        else id = byGroup.maoism[miIdx++];
        if (id === undefined) id = CENTER_ID;
        th = arr[k].th;
        /* 半径：低频波浪 + 个体随机，每圈是凹凸不平的有机轮廓 */
        r = RING_RADII[ri] * (1 + 0.085 * Math.sin(th * 2 + ri * 1.9) + 0.055 * Math.sin(th * 3 - ri * 1.1))
          + (rand() - 0.5) * RING_RADII[ri] * 0.17;
        x = ox + Math.cos(th) * r;
        z = oz + Math.sin(th) * r;
        /* 立体起伏：个体随机高低 + 慢波，让整张网有自然的纵深而不在一个平面上 */
        y = (rand() - 0.5) * 0.13 * r + 0.05 * Math.sin(th * 3 + ri * 0.9) + (ri % 2 ? 0.03 : -0.02);
        pos[id * 3] = x; pos[id * 3 + 1] = y; pos[id * 3 + 2] = z;
        ids.push({ id: id, th: th });
      }
      ringNodes.push(ids);
    }
    /* 兜底：若某组节点多出来没放上，围到最外圈（同样带抖动） */
    var placed = {};
    ringNodes.forEach(function (ring) { ring.forEach(function (o) { placed[o.id] = 1; }); });
    placed[CENTER_ID] = 1;
    for (k = 0; k < N; k++) {
      if (placed[k]) continue;
      th = Math.PI * 2 * k / N + (rand() - 0.5) * 0.4;
      var rr = 1.02 * (1 + (rand() - 0.5) * 0.16);
      pos[k * 3] = Math.cos(th) * rr; pos[k * 3 + 1] = (rand() - 0.5) * 0.12; pos[k * 3 + 2] = Math.sin(th) * rr;
    }
  })();

  /* 归一化：最大轴向范围拉到 1 */
  (function normalize() {
    var mx = 0.001, my = 0.001, mz = 0.001, j, ax;
    for (j = 0; j < N; j++) {
      ax = Math.abs(pos[j * 3]); if (ax > mx) mx = ax;
      ax = Math.abs(pos[j * 3 + 1]); if (ax > my) my = ax;
      ax = Math.abs(pos[j * 3 + 2]); if (ax > mz) mz = ax;
    }
    var sc = 1 / Math.max(mx, my, mz);
    for (j = 0; j < N * 3; j++) pos[j] *= sc;
  })();

  /* ---------------- 连线：同心圈网线 + 中心辐射 + 跨组语义关联 ---------------- */
  var links = [], linkSeen = {}, linkSame = [], linkBridge = [];
  function addLink(a, b, isBridge) {
    if (a === b || a < 0 || b < 0 || a >= N || b >= N) return;
    var key = a < b ? a + '-' + b : b + '-' + a;
    if (linkSeen[key]) {
      if (!isBridge) linkBridge[linkSeen[key] - 1] = false;   /* 同一条线既是网线又有语义关联 → 按网线画 */
      return;
    }
    linkSeen[key] = links.length + 1;
    links.push([a, b]);
    linkSame.push(nodes[a].g === nodes[b].g);
    linkBridge.push(!!isBridge);
  }
  var hubs = {}, members = {};
  for (i = 0; i < N; i++) {
    if (nodes[i].hub) hubs[nodes[i].g] = i;
    if (!members[nodes[i].g]) members[nodes[i].g] = [];
    members[nodes[i].g].push(i);
  }

  /* 1) 中心马克思主义 → 第 1 圈每个点（辐射线） */
  for (i = 0; i < ringNodes[0].length; i++) addLink(CENTER_ID, ringNodes[0][i].id, false);
  /* 2) 每一圈首尾相连成环 */
  for (var ri2 = 0; ri2 < ringNodes.length; ri2++) {
    var rn = ringNodes[ri2], rl = rn.length;
    for (i = 0; i < rl; i++) addLink(rn[i].id, rn[(i + 1) % rl].id, false);
  }
  /* 3) 相邻圈之间的辐射线：外圈每个点连内圈离它最近的点 */
  for (var rj = 1; rj < ringNodes.length; rj++) {
    var outerRing = ringNodes[rj], innerRing = ringNodes[rj - 1];
    for (i = 0; i < outerRing.length; i++) {
      var oNode = outerRing[i], bestJ = -1, bestD = 1e9, bj, d;
      for (bj = 0; bj < innerRing.length; bj++) {
        var iNode = innerRing[bj];
        var dx0 = pos[oNode.id * 3] - pos[iNode.id * 3];
        var dy0 = pos[oNode.id * 3 + 1] - pos[iNode.id * 3 + 1];
        var dz0 = pos[oNode.id * 3 + 2] - pos[iNode.id * 3 + 2];
        d = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;
        if (d < bestD) { bestD = d; bestJ = bj; }
      }
      if (bestJ >= 0) addLink(oNode.id, innerRing[bestJ].id, false);
    }
  }
  /* 4) 跨组语义关联（bridges）：默认画得很淡，选中 / 聚焦时才凸显 */
  (DATA.bridges || []).forEach(function (pair) {
    if (!pair || pair.length < 2) return;
    addLink(byId[pair[0]], byId[pair[1]], true);
  });
  var innerIdx = ringNodes[0].map(function (o) { return o.id; });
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
  var ROT_X0 = narrow ? -1.02 : -0.62, ROT_Y0 = 0.0;
  var rotX = ROT_X0, rotY = ROT_Y0;
  var ZOOM0 = 1.03;
  var zoom = ZOOM0, ZOOM_MIN = 0.7, ZOOM_MAX = 3.2;
  var velX = 0, velY = 0;
  var autoW = 1, idleAt = 0;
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
  var CAM = 4.0;
  var hlKey = '', hlOn = null, hlEdge = null, hlGroup = null;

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

    var cx = w * 0.5, cy = h * (w < 560 ? 0.47 : 0.59);
    var R = Math.min(w * 0.45, h * (w < 560 ? 0.46 : 0.72)) * zoom;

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

    /* 极淡的中心光晕，给 3D 一点空气感 */
    var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
    grad.addColorStop(0, dark ? 'rgba(255,255,255,.05)' : 'rgba(148,22,22,.045)');
    grad.addColorStop(0.55, dark ? 'rgba(255,255,255,.012)' : 'rgba(29,29,31,.018)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    /* 3D 旋转 + 透视投影 */
    var tilt = reduced ? 0 : Math.sin(now * 0.00035) * 0.055;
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
      p.r = (i === centerIdx ? 8.2 : (nodes[i].hub ? 5.6 : (nodes[i].major ? 4.0 : 3.0))) * p.k;
    }

    /* 连线：先画跨组关联（中性淡灰），再画同组局部线框（用所属流派颜色），近处粗、远处淡 */
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < links.length; i++) {
        var isBridge = linkBridge[i];
        if ((pass === 0) !== isBridge) continue;
        var a = links[i][0], b = links[i][1];
        var pa = proj[a], pb = proj[b];
        var lv = hlEdge[i];
        var depthMid = Math.max(0, Math.min(1, ((pa.z + pb.z) * 0.5 + 1) * 0.5));
        var tf = 0.3 + 0.7 * depthMid;
        if (lv === 2) {
          /* 与悬停 / 选中点直接相连的线：点亮所属流派颜色 */
          ctx.strokeStyle = colorMode ? rgba(activeCol, 0.7 * Math.max(0.6, tf)) : inkA(0.5 * Math.max(0.6, tf));
          ctx.lineWidth = 1.55;
        } else if (lv === 0) {
          ctx.strokeStyle = inkA((dark ? 0.035 : 0.028) * tf);
          ctx.lineWidth = 1;
        } else if (isBridge) {
          ctx.strokeStyle = inkA((dark ? 0.085 : 0.07) * tf);
          ctx.lineWidth = 1;
        } else if (colorMode && linkSame[i] && nodes[a].g === activeG) {
          ctx.strokeStyle = rgba(activeCol, (dark ? 0.58 : 0.52) * tf);
          ctx.lineWidth = 0.85 + 0.65 * depthMid;
        } else {
          ctx.strokeStyle = inkA((dark ? 0.32 : 0.27) * tf);
          ctx.lineWidth = 0.75 + 0.6 * depthMid;
        }
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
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
      var alpha = (0.4 + 0.6 * depthN) * (lvl >= 0.9 ? 1 : (lvl >= 0.5 ? 0.85 : 0.9));
      if (lvl < 0.5) alpha *= lvl < 0.3 ? (dark ? 0.55 : 0.42) : 0.78;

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
        showCard(selected);
      } else {
        focusGroup = g; hasSelected = false;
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
        showCard(hit);
      } else {
        hasSelected = false; focusGroup = null;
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
      if (!reduced && now - idleAt > 1400) {
        autoW += (1 - autoW) * Math.min(1, dt * 1.8);
        rotY += 0.115 * autoW * dt;
        dirty = true;
      }
    }
    if (now - lastDraw >= 33 || (reduced && dirty)) {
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
})();

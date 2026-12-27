/* =========================================================
   《国际歌》前「理论脑图」：纯点线的 Canvas 3D 关系网络
   ---------------------------------------------------------
   · 词条（马克思主义 / 列宁主义 / 毛泽东主义）在 3D 空间里排布成脑形两半球
     （点 + 连线构成，无填充底壳），自动缓慢旋转，可拖动旋转（带惯性）、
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

  /* ---------------- 3D 脑形布局：左右大脑半球 + 小脑 + 脑干 ----------------
     节点贴在带脑回褶皱的脑表面：左右半球沿纵裂分开，后下方是小脑，底部中线是脑干；
     分组合并落在固定脑区：左半球 = 马克思主义（额顶）+ 毛泽东主义（枕颞），
     右半球 = 列宁主义（额顶）+ 毛泽东思想（枕颞），毛泽东思想还延伸到小脑与脑干。 */
  /* 大脑半球：用一条经典侧视脑轮廓（额叶 → 顶叶 → 枕叶 → 颞叶 → 底面）做广义椭球，
     节点均匀铺在左右两半球的表面。轮廓每 20° 一个半径，余弦插值。 */
  var CONT_Y = 0.08;
  var CONT_R = [0.84, 0.816, 0.777, 0.700, 0.646, 0.633, 0.681, 0.715, 0.784,
                0.806, 0.806, 0.740, 0.605, 0.530, 0.544, 0.608, 0.680, 0.784];
  function contourR(rad) {
    var t = ((rad * 180 / Math.PI) % 360 + 360) % 360 / 20;
    var i0 = Math.floor(t) % 18, i1 = (i0 + 1) % 18, f = t - Math.floor(t);
    f = (1 - Math.cos(f * Math.PI)) / 2;
    return CONT_R[i0] * (1 - f) + CONT_R[i1] * f;
  }
  /* 半球表面一点：u 为内外侧面坐标（-1 外 ~ +1 内），phi 为绕侧面的轮廓角（0 = 前额） */
  function brainVert(sign, u, phi) {
    var ring = Math.sqrt(Math.max(0, 1 - u * u));
    var r = contourR(phi);
    /* 脑回：沿轮廓和侧面的小幅褶皱 */
    r *= 1 + 0.032 * (Math.sin(phi * 6.0 + u * 2.6 + sign) * 0.55 + Math.sin(phi * 10.0 - u * 3.4 + sign * 0.7) * 0.45);
    var x = sign * 0.44 + 0.40 * u;
    /* 纵裂两侧压平，两半球间留 0.10 的缝 */
    if (sign < 0) { if (x > -0.052) x = -0.052 - Math.abs(u) * 0.012; }
    else { if (x < 0.052) x = 0.052 + Math.abs(u) * 0.012; }
    return [x, CONT_Y + Math.sin(phi) * r * ring, Math.cos(phi) * r * ring];
  }
  /* 结构化铺点：内→外分成 nU 条带，每条带沿脑轮廓等角分布（相邻带错开半格），
     近邻连线自然形成沿脑回轮廓的线框，侧视时能清楚看出大脑形状 */
  function hemispherePoints(sign, total) {
    var pts = [], ux, phi;
    var nU = total >= 40 ? 5 : (total >= 24 ? 4 : 3);
    var base = Math.floor(total / nU), rem = total % nU;
    var offset = sign > 0 ? Math.PI * 0.5 : 0;
    for (var j = 0; j < nU; j++) {
      var cnt = base + (j < rem ? 1 : 0);
      ux = -1 + 2 * (j + 0.5) / nU;
      for (var m = 0; m < cnt; m++) {
        phi = offset + Math.PI * 2 * (m + (j % 2 ? 0.5 : 0)) / cnt;
        pts.push(brainVert(sign, ux, phi));
      }
    }
    return pts;
  }
  function cerebellumPoint(sign, k, m) {
    var uy = 1 - 2 * (k + 0.5) / m;
    var rad = Math.sqrt(Math.max(0, 1 - uy * uy));
    var th = k * 2.399963229728653 + (sign > 0 ? 0.9 : 2.1);
    var ux = Math.cos(th) * rad, uz = Math.sin(th) * rad;
    var ridge = 1 + 0.04 * Math.sin(uy * 26);   /* 小脑横纹 */
    return [
      sign * 0.26 + 0.23 * ux * ridge,
      -0.49 + 0.16 * uy * ridge,
      -0.57 + 0.29 * uz * ridge
    ];
  }

  var byGroup = { marx: [], lenin: [], maoism: [] };
  for (i = 0; i < N; i++) if (byGroup[nodes[i].g]) byGroup[nodes[i].g].push(i);

  var pos = new Float64Array(N * 3);
  (function place() {
    var k, pts, gIndices;
    /* 小脑 8 个、脑干 4 个，均从毛泽东主义组取；剩余节点左右半球各半 */
    var CEREB = 8, STEM = 4;
    var tail = CEREB + STEM;
    var bodyTotal = Math.max(0, N - tail);
    var targetLeft = Math.round(bodyTotal / 2);
    var leftTake = Math.max(0, Math.min(byGroup.maoism.length, targetLeft - byGroup.marx.length));
    var maoRest = byGroup.maoism.slice(leftTake);
    var maoBody = Math.max(0, maoRest.length - tail);

    /* 左半球：马克思主义（前上）+ 毛泽东主义一部分（后下） */
    var leftIdx = byGroup.marx.concat(byGroup.maoism.slice(0, leftTake));
    pts = hemispherePoints(-1, leftIdx.length);
    pts.sort(function (p, q) { return q[2] - p[2]; });
    for (k = 0; k < leftIdx.length; k++) {
      pos[leftIdx[k] * 3] = pts[k][0];
      pos[leftIdx[k] * 3 + 1] = pts[k][1];
      pos[leftIdx[k] * 3 + 2] = pts[k][2];
    }

    /* 右半球：列宁主义（前上）+ 毛泽东主义主体（后下） */
    var rightIdx = byGroup.lenin.concat(maoRest.slice(0, maoBody));
    pts = hemispherePoints(1, rightIdx.length);
    pts.sort(function (p, q) { return q[2] - p[2]; });
    for (k = 0; k < rightIdx.length; k++) {
      pos[rightIdx[k] * 3] = pts[k][0];
      pos[rightIdx[k] * 3 + 1] = pts[k][1];
      pos[rightIdx[k] * 3 + 2] = pts[k][2];
    }

    /* 小脑 4+4、脑干 4 */
    var rest = maoRest.slice(maoBody);
    for (k = 0; k < CEREB && k < rest.length; k++) {
      var cp = cerebellumPoint(k % 2 ? 1 : -1, Math.floor(k / 2), CEREB / 2);
      pos[rest[k] * 3] = cp[0]; pos[rest[k] * 3 + 1] = cp[1]; pos[rest[k] * 3 + 2] = cp[2];
    }
    var stems = [[0.0, -0.52, -0.26], [0.0, -0.61, -0.29], [0.0, -0.70, -0.33], [0.0, -0.78, -0.37]];
    for (k = 0; k < STEM && CEREB + k < rest.length; k++) {
      var st = stems[k];
      pos[rest[CEREB + k] * 3] = st[0]; pos[rest[CEREB + k] * 3 + 1] = st[1]; pos[rest[CEREB + k] * 3 + 2] = st[2];
    }
  })();

  /* 居中并归一化到半径约 1 */
  (function normalize() {
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9, j;
    for (j = 0; j < N; j++) {
      if (pos[j * 3] < minX) minX = pos[j * 3]; if (pos[j * 3] > maxX) maxX = pos[j * 3];
      if (pos[j * 3 + 1] < minY) minY = pos[j * 3 + 1]; if (pos[j * 3 + 1] > maxY) maxY = pos[j * 3 + 1];
      if (pos[j * 3 + 2] < minZ) minZ = pos[j * 3 + 2]; if (pos[j * 3 + 2] > maxZ) maxZ = pos[j * 3 + 2];
    }
    var ox = (minX + maxX) / 2, oy = (minY + maxY) / 2, oz = (minZ + maxZ) / 2;
    var maxR = 0.001, d;
    for (j = 0; j < N; j++) {
      pos[j * 3] -= ox; pos[j * 3 + 1] -= oy; pos[j * 3 + 2] -= oz;
      d = Math.sqrt(pos[j * 3] * pos[j * 3] + pos[j * 3 + 1] * pos[j * 3 + 1] + pos[j * 3 + 2] * pos[j * 3 + 2]);
      if (d > maxR) maxR = d;
    }
    /* 按各轴最大范围归一化（而不是最远点半径），脑形能铺满画布 */
    var mX = 0.001, mY = 0.001, mZ = 0.001, ax;
    for (j = 0; j < N; j++) {
      ax = Math.abs(pos[j * 3]); if (ax > mX) mX = ax;
      ax = Math.abs(pos[j * 3 + 1]); if (ax > mY) mY = ax;
      ax = Math.abs(pos[j * 3 + 2]); if (ax > mZ) mZ = ax;
    }
    var sc = 1 / Math.max(mX, mZ, mY * 1.06);
    for (j = 0; j < N * 3; j++) pos[j] *= sc;
  })();

  /* ---------------- 连线：按 3D 距离连最近的同组邻居，沿脑表面织成线网 ---------------- */
  var links = [], linkSeen = {};
  function addLink(a, b) {
    if (a === b || a < 0 || b < 0 || a >= N || b >= N) return;
    var key = a < b ? a + '-' + b : b + '-' + a;
    if (linkSeen[key]) return;
    linkSeen[key] = 1;
    links.push([a, b]);
  }
  var hubs = {}, members = {};
  for (i = 0; i < N; i++) {
    if (nodes[i].hub) hubs[nodes[i].g] = i;
    if (!members[nodes[i].g]) members[nodes[i].g] = [];
    members[nodes[i].g].push(i);
  }
  var bridgeCount = 0;
  (function buildLocalLinks() {
    var K = 3;   /* 每个点连最近的 3 个同组邻居 → 沿脑表面织成线框，轮廓更清楚 */
    var gid, arr, ii, jj, a, b, dx, dy, dz, d, t;
    for (gid in members) {
      if (!members.hasOwnProperty(gid)) continue;
      arr = members[gid];
      for (ii = 0; ii < arr.length; ii++) {
        a = arr[ii];
        var best = [], bestD = [];
        for (t = 0; t < K; t++) { best.push(-1); bestD.push(1e9); }
        for (jj = 0; jj < arr.length; jj++) {
          if (jj === ii) continue;
          b = arr[jj];
          /* 左右半球各自连线，不横跨纵裂（跨半球关系由 bridges 负责） */
          if (Math.abs(pos[a * 3]) > 0.04 && Math.abs(pos[b * 3]) > 0.04 && pos[a * 3] * pos[b * 3] < 0) continue;
          dx = pos[a * 3] - pos[b * 3]; dy = pos[a * 3 + 1] - pos[b * 3 + 1]; dz = pos[a * 3 + 2] - pos[b * 3 + 2];
          d = dx * dx + dy * dy + dz * dz;
          for (t = 0; t < K; t++) {
            if (d < bestD[t]) {
              for (var u = K - 1; u > t; u--) { bestD[u] = bestD[u - 1]; best[u] = best[u - 1]; }
              bestD[t] = d; best[t] = b;
              break;
            }
          }
        }
        for (t = 0; t < K; t++) if (best[t] >= 0) addLink(a, best[t]);
      }
    }
  })();
  bridgeCount = links.length;   /* 前 bridgeCount 条为同组局部连线，之后为跨组 bridges */
  (DATA.bridges || []).forEach(function (pair) {
    if (!pair || pair.length < 2) return;
    addLink(byId[pair[0]], byId[pair[1]]);
  });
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
  var ROT_X0 = -0.15, ROT_Y0 = -1.02;
  var rotX = ROT_X0, rotY = ROT_Y0;
  var ZOOM0 = 1.25;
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

    var cx = w * (w < 560 ? 0.5 : 0.575), cy = h * (w < 560 ? 0.48 : 0.64);
    var R = Math.min(w * (w < 560 ? 0.34 : 0.36), h * (w < 560 ? 0.34 : 0.365)) * zoom;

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
      p.r = (nodes[i].hub ? 5.8 : (nodes[i].major ? 4.2 : 3.2)) * p.k;
    }

    /* 连线：先画跨组关联（中性淡灰），再画同组局部线框（用所属流派颜色），近处粗、远处淡 */
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < links.length; i++) {
        var isBridge = i >= bridgeCount;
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
          ctx.strokeStyle = inkA((dark ? 0.15 : 0.13) * tf);
          ctx.lineWidth = 1;
        } else if (colorMode && nodes[a].g === activeG) {
          ctx.strokeStyle = rgba(activeCol, (dark ? 0.55 : 0.5) * tf);
          ctx.lineWidth = 0.8 + 0.6 * depthMid;
        } else {
          ctx.strokeStyle = inkA((dark ? 0.34 : 0.3) * tf);
          ctx.lineWidth = 0.7 + 0.55 * depthMid;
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

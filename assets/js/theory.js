/* =========================================================
   《国际歌》前「理论脑图」：Canvas 3D 关系网络
   ---------------------------------------------------------
   · 90 个词条（马克思主义 / 列宁主义 / 毛泽东思想 / 毛泽东主义）在 3D 空间里
     排布成脑形两半球，自动缓慢旋转，可拖动旋转（带惯性）；
   · 悬停高亮该节点及其关联连线；点击选中并在左下角玻璃卡片显示释义；
   · 左侧流派图例可聚焦某一流派；滚出视野自动暂停 rAF，省电省内存；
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
    r *= 1 + 0.045 * (Math.sin(phi * 7.0 + u * 3.4 + sign) * 0.55 + Math.sin(phi * 12.0 - u * 4.6 + sign * 0.7) * 0.45);
    var x = sign * 0.44 + 0.40 * u;
    /* 纵裂两侧压平，两半球间留 0.10 的缝 */
    if (sign < 0) { if (x > -0.052) x = -0.052 - Math.abs(u) * 0.012; }
    else { if (x < 0.052) x = 0.052 + Math.abs(u) * 0.012; }
    return [x, CONT_Y + Math.sin(phi) * r * ring, Math.cos(phi) * r * ring];
  }
  function hemispherePoints(sign, total) {
    var pts = [], k, ux, phi;
    for (k = 0; k < total; k++) {
      ux = 1 - 2 * (k + 0.5) / total;
      phi = k * 2.399963229728653 + (sign > 0 ? 1.1 : 0.25);
      pts.push(brainVert(sign, ux, phi));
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

  var byGroup = { marx: [], lenin: [], mao: [], maoism: [] };
  for (i = 0; i < N; i++) if (byGroup[nodes[i].g]) byGroup[nodes[i].g].push(i);

  var pos = new Float64Array(N * 3);
  (function place() {
    var k, pts, gIndices;
    /* 左半球：马克思主义（前上）+ 毛泽东主义（后下） */
    var leftCount = byGroup.marx.length + byGroup.maoism.length;
    pts = hemispherePoints(-1, leftCount);
    pts.sort(function (p, q) { return q[2] - p[2]; });
    gIndices = byGroup.marx.concat(byGroup.maoism);
    for (k = 0; k < gIndices.length; k++) {
      pos[gIndices[k] * 3] = pts[k][0];
      pos[gIndices[k] * 3 + 1] = pts[k][1];
      pos[gIndices[k] * 3 + 2] = pts[k][2];
    }
    /* 右半球：列宁主义（前上）+ 毛泽东思想主体（后下），另留 8 个小脑、2 个脑干给毛泽东思想 */
    var CEREB = 8, STEM = 4;
    var maoBody = Math.max(0, byGroup.mao.length - CEREB - STEM);
    var rightCount = byGroup.lenin.length + maoBody;
    pts = hemispherePoints(1, rightCount);
    pts.sort(function (p, q) { return q[2] - p[2]; });
    gIndices = byGroup.lenin.concat(byGroup.mao.slice(0, maoBody));
    for (k = 0; k < gIndices.length; k++) {
      pos[gIndices[k] * 3] = pts[k][0];
      pos[gIndices[k] * 3 + 1] = pts[k][1];
      pos[gIndices[k] * 3 + 2] = pts[k][2];
    }
    /* 小脑 4+4、脑干 2 */
    var rest = byGroup.mao.slice(maoBody);
    for (k = 0; k < CEREB && k < rest.length; k++) {
      var cp = cerebellumPoint(k % 2 ? 1 : -1, Math.floor(k / 2), CEREB / 2);
      pos[rest[k] * 3] = cp[0]; pos[rest[k] * 3 + 1] = cp[1]; pos[rest[k] * 3 + 2] = cp[2];
    }
    var stems = [[0.0, -0.56, -0.27], [0.0, -0.66, -0.31], [0.0, -0.76, -0.36], [0.0, -0.85, -0.42]];
    for (k = 0; k < STEM && CEREB + k < rest.length; k++) {
      var st = stems[k];
      pos[rest[CEREB + k] * 3] = st[0]; pos[rest[CEREB + k] * 3 + 1] = st[1]; pos[rest[CEREB + k] * 3 + 2] = st[2];
    }
  })();
  /* ---------------- 3D 脑体表面网格（带平滑法线的立体雕塑，垫在连线与节点后面） ---------------- */
  var MESH = { verts: [], faces: [] };
  (function buildMesh() {
    function norm3(v) {
      var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    }
    function addParamVertex(fn, u, phi, center) {
      var p = fn(u, phi), eps = 0.004;
      var uc = Math.max(-0.9995, Math.min(0.9995, u));
      var pu = fn(Math.min(0.9995, uc + eps), phi), pd = fn(Math.max(-0.9995, uc - eps), phi);
      var pp = fn(uc, phi + eps), pm = fn(uc, phi - eps);
      var du = [pu[0] - pd[0], pu[1] - pd[1], pu[2] - pd[2]];
      var dp = [pp[0] - pm[0], pp[1] - pm[1], pp[2] - pm[2]];
      var n = norm3([du[1] * dp[2] - du[2] * dp[1], du[2] * dp[0] - du[0] * dp[2], du[0] * dp[1] - du[1] * dp[0]]);
      var rx = p[0] - center[0], ry = p[1] - center[1], rz = p[2] - center[2];
      if (n[0] * rx + n[1] * ry + n[2] * rz < 0) n = [-n[0], -n[1], -n[2]];
      MESH.verts.push({ p: p, n: n });
      return MESH.verts.length - 1;
    }
    function addPole(p, n) {
      MESH.verts.push({ p: p, n: n });
      return MESH.verts.length - 1;
    }
    function addSurface(fn, nu, nv, center, caps) {
      var grid = [], j, k, row;
      for (j = 0; j < nu; j++) {
        var u = -1 + 2 * (j + 0.5) / nu;
        row = [];
        for (k = 0; k < nv; k++) row.push(addParamVertex(fn, u, Math.PI * 2 * k / nv, center));
        grid.push(row);
      }
      for (j = 0; j < nu - 1; j++) {
        for (k = 0; k < nv; k++) {
          MESH.faces.push([grid[j][k], grid[j + 1][k], grid[j + 1][(k + 1) % nv], grid[j][(k + 1) % nv]]);
        }
      }
      if (caps) {
        var pa = fn(-1, 0), na = norm3([pa[0] - center[0], pa[1] - center[1], pa[2] - center[2]]);
        var pb = fn(1, 0), nb = norm3([pb[0] - center[0], pb[1] - center[1], pb[2] - center[2]]);
        var ia = addPole(pa, na), ib = addPole(pb, nb);
        for (k = 0; k < nv; k++) {
          MESH.faces.push([ia, grid[0][(k + 1) % nv], grid[0][k]]);
          MESH.faces.push([ib, grid[nu - 1][k], grid[nu - 1][(k + 1) % nv]]);
        }
      }
    }
    /* 左右大脑半球 */
    for (var sg = -1; sg <= 1; sg += 2) {
      (function (sign) {
        addSurface(function (u, phi) { return brainVert(sign, u, phi); }, 9, 32, [sign * 0.44, CONT_Y, 0], true);
      })(sg);
    }
    /* 小脑：带横纹的小椭球 */
    for (var cs = -1; cs <= 1; cs += 2) {
      (function (sign) {
        addSurface(function (u, phi) {
          var ring = Math.sqrt(Math.max(0, 1 - u * u));
          var ridge = 1 + 0.055 * Math.sin(u * 8 + phi * 2.5);
          return [
            sign * 0.26 + 0.23 * u,
            -0.49 + 0.16 * Math.sin(phi) * ring * ridge,
            -0.57 + 0.29 * Math.cos(phi) * ring * ridge
          ];
        }, 5, 16, [sign * 0.26, -0.49, -0.57], true);
      })(cs);
    }
    /* 脑干：向下收细的管状（两端藏在脑内，不用封口） */
    (function () {
      var nu = 5, nv = 8, base = MESH.verts.length, j, k;
      for (j = 0; j < nu; j++) {
        var t = (j + 0.5) / nu;
        var cy0 = -0.36 - t * 0.52, cz0 = -0.22 - t * 0.22, rr = 0.105 - t * 0.035;
        for (k = 0; k < nv; k++) {
          var a = Math.PI * 2 * k / nv;
          var nx0 = Math.cos(a), nz0 = Math.sin(a);
          MESH.verts.push({
            p: [nx0 * rr * 1.05, cy0, cz0 + nz0 * rr * 0.9],
            n: norm3([nx0, 0.08, nz0])
          });
        }
      }
      for (j = 0; j < nu - 1; j++) {
        for (k = 0; k < nv; k++) {
          MESH.faces.push([
            base + j * nv + k,
            base + (j + 1) * nv + k,
            base + (j + 1) * nv + (k + 1) % nv,
            base + j * nv + (k + 1) % nv
          ]);
        }
      }
    })();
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
    for (j = 0; j < MESH.verts.length; j++) {
      var mpv = MESH.verts[j].p;
      mpv[0] = (mpv[0] - ox) * sc; mpv[1] = (mpv[1] - oy) * sc; mpv[2] = (mpv[2] - oz) * sc;
    }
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
  (function buildLocalLinks() {
    var gid, arr, ii, jj, a, b, dx, dy, dz, d, best, bestD, second, secondD;
    for (gid in members) {
      if (!members.hasOwnProperty(gid)) continue;
      arr = members[gid];
      for (ii = 0; ii < arr.length; ii++) {
        a = arr[ii];
        best = -1; second = -1; bestD = 1e9; secondD = 1e9;
        for (jj = 0; jj < arr.length; jj++) {
          if (jj === ii) continue;
          b = arr[jj];
          dx = pos[a * 3] - pos[b * 3]; dy = pos[a * 3 + 1] - pos[b * 3 + 1]; dz = pos[a * 3 + 2] - pos[b * 3 + 2];
          d = dx * dx + dy * dy + dz * dz;
          if (d < bestD) { secondD = bestD; second = best; bestD = d; best = b; }
          else if (d < secondD) { secondD = d; second = b; }
        }
        if (best >= 0) addLink(a, best);
        if (second >= 0) addLink(a, second);
      }
    }
  })();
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
  var rotX = -0.10, rotY = -1.30;
  var velX = 0, velY = 0;
  var autoW = 1, idleAt = 0;
  var dragging = false, moved = false, lastX = 0, lastY = 0, startX = 0, startY = 0;
  var pointer = { x: -1, y: -1, inside: false };
  var hover = -1;
  var selected = 0, hasSelected = false, focusGroup = null;
  var proj = [];
  for (i = 0; i < N; i++) proj.push({ x: 0, y: 0, z: 0, k: 1, r: 2 });
  var inView = false, running = false, raf = 0, lastT = 0, lastDraw = 0, dirty = true;
  function poke() { dirty = true; if (!running) draw(performance.now()); }
  var CAM = 4.0;
  var hlKey = '', hlOn = null, hlEdge = null, hlGroup = null;
  var meshProj = null, meshOrder = null;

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
    var accent = dark ? [232, 86, 86] : [176, 34, 34];
    var bgRGBA = dark ? 'rgba(0,0,0,.72)' : 'rgba(251,251,253,.86)';
    var inkA = function (a) { return 'rgba(' + ink[0] + ',' + ink[1] + ',' + ink[2] + ',' + a.toFixed(3) + ')'; };
    var accA = function (a) { return 'rgba(' + accent[0] + ',' + accent[1] + ',' + accent[2] + ',' + a.toFixed(3) + ')'; };

    var cx = w * (w < 560 ? 0.5 : 0.52), cy = h * (w < 560 ? 0.42 : 0.48);
    var R = Math.min(w * 0.35, h * 0.365);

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

    /* 立体脑体：用平滑法线着色的不透明网格，画家算法按深度铺出 3D 体积 */
    var mv = MESH.verts, ML = mv.length;
    if (!meshProj || meshProj.length !== ML * 6) meshProj = new Float32Array(ML * 6);
    for (i = 0; i < ML; i++) {
      x0 = mv[i].p[0]; y0 = mv[i].p[1]; z0 = mv[i].p[2];
      x1 = x0 * cyv + z0 * syv;
      z1 = -x0 * syv + z0 * cyv;
      y2 = y0 * cxv - z1 * sxv;
      z2 = y0 * sxv + z1 * cxv;
      k = R * CAM / (CAM - z2);
      meshProj[i * 6] = cx + x1 * k;
      meshProj[i * 6 + 1] = cy - y2 * k;
      meshProj[i * 6 + 2] = z2;
      var vnx = mv[i].n[0], vny = mv[i].n[1], vnz = mv[i].n[2];
      var vnx1 = vnx * cyv + vnz * syv, vnz1 = -vnx * syv + vnz * cyv;
      meshProj[i * 6 + 3] = vnx1;
      meshProj[i * 6 + 4] = vny * cxv - vnz1 * sxv;
      meshProj[i * 6 + 5] = vny * sxv + vnz1 * cxv;
    }
    var mf = MESH.faces, MLF = mf.length;
    if (!meshOrder || meshOrder.length !== MLF) {
      meshOrder = new Array(MLF);
      for (i = 0; i < MLF; i++) meshOrder[i] = i;
    }
    var fdep = new Float32Array(MLF);
    for (i = 0; i < MLF; i++) {
      var ff = mf[i];
      fdep[i] = (meshProj[ff[0] * 6 + 2] + meshProj[ff[1] * 6 + 2] + meshProj[ff[2] * 6 + 2]) / 3;
    }
    meshOrder.sort(function (p, q) { return fdep[p] - fdep[q]; });
    /* 光照：左上前方的柔光 + 一点高光，双色阶随深浅色主题 */
    var LX = -0.38, LY = 0.55, LZ = 0.74;
    var HX = -0.16, HY = 0.24, HZ = 0.96;
    var HL = Math.sqrt(HX * HX + HY * HY + HZ * HZ); HX /= HL; HY /= HL; HZ /= HL;
    var toneA = dark ? [18, 18, 22] : [122, 122, 132];
    var toneM = dark ? [52, 52, 60] : [190, 190, 198];
    var toneH = dark ? [92, 92, 104] : [230, 230, 236];
    var specCol = dark ? 0.24 : 0.12;
    for (var qi = 0; qi < MLF; qi++) {
      var fq = mf[meshOrder[qi]];
      var f0 = fq[0] * 6, f1 = fq[1] * 6, f2 = fq[2] * 6;
      var has4 = fq.length > 3;
      var f3 = has4 ? fq[3] * 6 : f2;
      var nnx = meshProj[f0 + 3] + meshProj[f1 + 3] + meshProj[f2 + 3] + (has4 ? meshProj[f3 + 3] : 0);
      var nny = meshProj[f0 + 4] + meshProj[f1 + 4] + meshProj[f2 + 4] + (has4 ? meshProj[f3 + 4] : 0);
      var nnz = meshProj[f0 + 5] + meshProj[f1 + 5] + meshProj[f2 + 5] + (has4 ? meshProj[f3 + 5] : 0);
      var nl = Math.sqrt(nnx * nnx + nny * nny + nnz * nnz) || 1;
      nnx /= nl; nny /= nl; nnz /= nl;
      if (nnz < -0.06) continue;                   /* 背面剔除，只画朝向观众的半面 */
      var diff = nnx * LX + nny * LY + nnz * LZ;
      if (diff < 0) diff = 0;
      var spec = nnx * HX + nny * HY + nnz * HZ;
      spec = spec > 0 ? Math.pow(spec, 22) * specCol : 0;
      var t = 0.16 + 0.84 * diff;
      var r0, g0, b0;
      if (t < 0.62) {
        var u0 = t / 0.62;
        r0 = toneA[0] + (toneM[0] - toneA[0]) * u0;
        g0 = toneA[1] + (toneM[1] - toneA[1]) * u0;
        b0 = toneA[2] + (toneM[2] - toneA[2]) * u0;
      } else {
        var u1 = (t - 0.62) / 0.38;
        r0 = toneM[0] + (toneH[0] - toneM[0]) * u1;
        g0 = toneM[1] + (toneH[1] - toneM[1]) * u1;
        b0 = toneM[2] + (toneH[2] - toneM[2]) * u1;
      }
      r0 = Math.min(255, r0 + spec * 255); g0 = Math.min(255, g0 + spec * 255); b0 = Math.min(255, b0 + spec * 255);
      var fcol = 'rgb(' + (r0 | 0) + ',' + (g0 | 0) + ',' + (b0 | 0) + ')';
      ctx.fillStyle = fcol;
      ctx.strokeStyle = fcol;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(meshProj[f0], meshProj[f0 + 1]);
      ctx.lineTo(meshProj[f1], meshProj[f1 + 1]);
      ctx.lineTo(meshProj[f2], meshProj[f2 + 1]);
      if (has4) ctx.lineTo(meshProj[f3], meshProj[f3 + 1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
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
      p.r = (nodes[i].hub ? 5.5 : (nodes[i].major ? 3.9 : 3.0)) * p.k;
    }

    /* 连线 */
    ctx.lineCap = 'round';
    for (i = 0; i < links.length; i++) {
      var a = links[i][0], b = links[i][1];
      var pa = proj[a], pb = proj[b];
      var lv = hlEdge[i];
      var tf = 0.5 + 0.5 * ((pa.z + pb.z) * 0.5 + 1) * 0.5;
      if (lv === 2) {
        ctx.strokeStyle = accA(0.5 * tf);
        ctx.lineWidth = 1.15;
      } else if (lv === 0) {
        ctx.strokeStyle = inkA((dark ? 0.035 : 0.03) * tf);
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = inkA((dark ? 0.2 : 0.17) * tf);
        ctx.lineWidth = 1.05;
      }
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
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
      var col = isHot || (focusGroup && nd.g === focusGroup && i === hubs[focusGroup]) ? accent : ink;
      var alpha = (0.42 + 0.5 * pp.k) * (lvl >= 0.9 ? 1 : (lvl >= 0.5 ? 0.85 : 0.9));
      if (lvl < 0.5) alpha *= lvl < 0.3 ? (dark ? 0.62 : 0.5) : 0.8;

      if (isHot) {
        var halo = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, pp.r * 4.4);
        halo.addColorStop(0, accA(0.34));
        halo.addColorStop(0.45, accA(0.12));
        halo.addColorStop(1, accA(0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r * 4.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + Math.min(1, alpha).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, isHot ? pp.r + 1.3 : pp.r, 0, Math.PI * 2);
      ctx.fill();

      if ((nd.hub || nd.major) && lvl > 0.3 && (!curLabel || curLabel.idx !== i)) {
        /* 主节点小标签：按近到远绘制，撞上已有标签就暂不显示，旋转后再现身 */
        var la = (0.62 * (0.55 + 0.45 * pp.k)) * (isHot ? 1 : 0.9);
        if (hover >= 0 && hover !== i && lvl < 0.9) la *= 0.35;
        if (focusGroup && nd.g !== focusGroup) la *= 0.3;
        ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        var tw2 = ctx.measureText(nd.label).width;
        var tx2 = pp.x + pp.r + 6, ty2 = pp.y;
        if (!hitsLabel(tx2 - 2, ty2 - 8, tw2 + 4, 16)) {
          labelRects.push({ x: tx2 - 2, y: ty2 - 8, w: tw2 + 4, h: 16 });
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillStyle = inkA(la);
          ctx.fillText(nd.label, tx2, ty2 + 0.5);
        }
      }
    }

    /* 当前节点的大标签（红色胶囊底） */
    if (curLabel) {
      var txt = nodes[curLabel.idx].label;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = bgRGBA;
      roundRect(ctx, curLabel.x - 9, curLabel.y - 13, curLabel.w + 18, 26, 13);
      ctx.fill();
      ctx.fillStyle = accA(1);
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
      var hit = Math.max(13, p.r + 9);
      if (d < hit && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* ---------------- 卡片 / 图例 ---------------- */
  var cardSwapTimer = null;
  function showCard(idx) {
    var nd = nodes[idx] || nodes[0];
    if (!nd) return;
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
  function resetView() {
    focusGroup = null; hasSelected = false; selected = 0;
    showCard(0); syncLegend(); poke();
  }
  var resetBtn = document.getElementById('theoryReset');
  if (resetBtn) resetBtn.addEventListener('click', resetView);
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
    dragging = true; moved = false;
    startX = lastX = e.clientX; startY = lastY = e.clientY;
    velX = velY = 0; autoW = 0;
    pointer.x = e.clientX - canvas.getBoundingClientRect().left;
    pointer.y = e.clientY - canvas.getBoundingClientRect().top;
    pointer.inside = true;
    canvas.style.cursor = 'grabbing';
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.pointerType === 'mouse') e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    var rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.inside = true;
    if (dragging) {
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 6) moved = true;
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
      }
      syncLegend();
    }
    poke();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function (e) { dragging = false; idleAt = performance.now(); poke(); });
  canvas.addEventListener('pointerleave', function () {
    pointer.inside = false;
    if (!dragging) { hover = -1; canvas.style.cursor = 'grab'; }
    poke();
  });
  canvas.addEventListener('keydown', function (e) {
    var step = 0.12;
    if (e.key === 'ArrowLeft') rotY -= step;
    else if (e.key === 'ArrowRight') rotY += step;
    else if (e.key === 'ArrowUp') rotX = Math.max(-1.05, rotX - step);
    else if (e.key === 'ArrowDown') rotX = Math.min(1.05, rotX + step);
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

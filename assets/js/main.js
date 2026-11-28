/* 人民万岁 · 交互 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var nav = doc.getElementById('nav');
  var bar = doc.getElementById('progressBar');
  var toggle = doc.getElementById('navToggle');
  var menu = doc.getElementById('menu');
  var themeBtn = doc.getElementById('themeToggle');
  var themeTxt = doc.getElementById('themeTxt');
  var metaTheme = doc.querySelector('meta[name="theme-color"]');
  var heroEl = doc.querySelector('.hero');
  var heroHasMedia = !!doc.querySelector('.hero__media');
  var THEME_KEY = 'pz-theme';

  /* ---------- 深 / 浅色 ---------- */
  function applyTheme(name) {
    var isDark = name === 'dark';
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#08080a' : '#ffffff');
    if (themeBtn) {
      themeBtn.setAttribute('aria-label', isDark ? '切换为浅色背景' : '切换为深色背景');
    }
    if (themeTxt) themeTxt.textContent = isDark ? '浅色' : '深色';
  }

  applyTheme(root.getAttribute('data-theme'));

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------- 滚动进度 + 导航状态 ---------- */
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.pageYOffset || doc.documentElement.scrollTop;
      var h = doc.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? (y / h) * 100 : 0;

      if (bar) bar.style.width = Math.min(100, Math.max(0, p)) + '%';
      if (nav) {
        nav.classList.toggle('is-scrolled', y > 40);
        if (heroHasMedia) {
          var heroH = heroEl ? heroEl.offsetHeight : 0;
          nav.classList.toggle('on-dark', y < heroH - 84);
        } else {
          nav.classList.remove('on-dark');
        }
      }
      ticking = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();

  /* ---------- 手机菜单 ---------- */
  function setMenu(open) {
    if (!menu || !toggle) return;
    menu.classList.toggle('is-open', open);
    toggle.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    syncLock();
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      setMenu(!menu.classList.contains('is-open'));
    });
  }
  if (menu) {
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
  }

  /* ---------- 滚动揭示 ---------- */
  var items = Array.prototype.slice.call(doc.querySelectorAll('.reveal'));

  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var group = Array.prototype.slice.call(
          el.parentElement ? el.parentElement.children : []
        ).filter(function (n) { return n.classList && n.classList.contains('reveal'); });
        var idx = group.indexOf(el);
        if (idx > 0 && group.length <= 8) {
          el.style.setProperty('--d', Math.min(idx, 6) * 0.09 + 's');
        }
        el.classList.add('in');
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });

    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 首屏视差 ---------- */
  if (window.matchMedia('(min-width: 981px)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var heroMedia = doc.querySelector('.hero__media');
    var heroInner = doc.querySelector('.hero__inner');
    if (heroMedia) {
      var pTick = false;
      window.addEventListener('scroll', function () {
        if (pTick) return;
        pTick = true;
        requestAnimationFrame(function () {
          var y = window.pageYOffset;
          if (y < window.innerHeight * 1.2) {
            heroMedia.style.transform = 'translate3d(0,' + (y * 0.06) + 'px,0)';
            if (heroInner) {
              heroInner.style.transform = 'translate3d(0,' + (y * 0.16) + 'px,0)';
              heroInner.style.opacity = String(Math.max(0, 1 - y / (window.innerHeight * 0.8)));
            }
          }
          pTick = false;
        });
      }, { passive: true });
    }
  }

  /* =========================================================
     音乐播放器
     ========================================================= */
  var audio = doc.getElementById('bgm');
  var player = doc.getElementById('player');
  var scrim = doc.getElementById('playerScrim');
  var openBtn = doc.getElementById('openPlayer');
  var closeBtn = doc.getElementById('playerClose');
  var playBtn = doc.getElementById('playBtn');
  var prevBtn = doc.getElementById('prevBtn');
  var nextBtn = doc.getElementById('nextBtn');
  var titleEl = doc.getElementById('trackTitle');
  var subEl = doc.getElementById('trackSub');
  var trackList = doc.getElementById('trackList');
  var progTrack = doc.getElementById('progressTrack');
  var progFill = doc.getElementById('progressFill');
  var progThumb = doc.getElementById('progressThumb');
  var curEl = doc.getElementById('curTime');
  var durEl = doc.getElementById('durTime');

  if (!audio) return;

  var TRACKS = [
    { src: 'assets/audio/qiansixi.mp3', name: '牵丝戏', sub: '纯 音 乐 · 一' },
    { src: 'assets/audio/pipaxing.mp3', name: '琵琶行', sub: '纯 音 乐 · 二' }
  ];
  var current = 0;
  var userPaused = false;

  function fmt(s) {
    if (!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60);
    var x = Math.floor(s % 60);
    return m + ':' + (x < 10 ? '0' + x : x);
  }

  function loadTrack(i, auto) {
    current = (i + TRACKS.length) % TRACKS.length;
    var tr = TRACKS[current];
    audio.src = tr.src;
    if (titleEl) titleEl.textContent = tr.name;
    if (subEl) subEl.textContent = tr.sub;
    if (progFill) progFill.style.width = '0%';
    if (progThumb) progThumb.style.left = '0%';
    if (curEl) curEl.textContent = '0:00';
    if (durEl) durEl.textContent = '0:00';
    if (trackList) {
      Array.prototype.forEach.call(trackList.children, function (li, k) {
        li.classList.toggle('is-active', k === current);
      });
    }
    try { localStorage.setItem('pz-track', String(current)); } catch (e) {}
    if (auto) {
      audio.play().catch(function () {});
    }
  }

  function play() {
    userPaused = false;
    audio.play().catch(function () {});
  }

  function togglePlay() {
    if (audio.paused) play();
    else { userPaused = true; audio.pause(); }
  }

  /* 自动播放：先尝试，被拦则在首次交互时播放 */
  function armAutoplay() {
    var fired = false;
    function start() {
      if (fired) return;
      fired = true;
      if (!userPaused && audio.paused) audio.play().catch(function () {});
      cleanup();
    }
    function cleanup() {
      ['pointerdown', 'touchend', 'click', 'keydown', 'scroll'].forEach(function (ev) {
        window.removeEventListener(ev, start);
      });
    }
    ['pointerdown', 'touchend', 'click', 'keydown', 'scroll'].forEach(function (ev) {
      window.addEventListener(ev, start, { passive: true, once: false });
    });
  }

  var savedTrack = 0;
  try {
    var st = parseInt(localStorage.getItem('pz-track'), 10);
    if (!isNaN(st) && st >= 0 && st < TRACKS.length) savedTrack = st;
  } catch (e) {}
  loadTrack(savedTrack, false);

  audio.volume = 0.55;

  var autoplayPromise = audio.play();
  if (autoplayPromise && autoplayPromise.catch) {
    autoplayPromise.catch(function () { armAutoplay(); });
  }

  if (playBtn) playBtn.addEventListener('click', function () { if (audio.paused) play(); else { userPaused = true; audio.pause(); } });
  if (prevBtn) prevBtn.addEventListener('click', function () { loadTrack(current - 1, true); });
  if (nextBtn) nextBtn.addEventListener('click', function () { loadTrack(current + 1, true); });

  if (trackList) {
    trackList.addEventListener('click', function (e) {
      var li = e.target.closest('li');
      if (!li) return;
      loadTrack(parseInt(li.getAttribute('data-i'), 10), true);
    });
  }

  audio.addEventListener('play', function () {
    player.classList.add('is-playing');
    if (playBtn) playBtn.setAttribute('aria-label', '暂停');
  });
  audio.addEventListener('pause', function () {
    player.classList.remove('is-playing');
    if (playBtn) playBtn.setAttribute('aria-label', '播放');
  });
  audio.addEventListener('ended', function () { loadTrack(current + 1, true); });
  audio.addEventListener('loadedmetadata', function () {
    if (durEl) durEl.textContent = fmt(audio.duration);
  });
  audio.addEventListener('timeupdate', function () {
    var d = audio.duration || 0;
    var pct = d ? (audio.currentTime / d) * 100 : 0;
    if (progFill) progFill.style.width = pct + '%';
    if (progThumb) progThumb.style.left = pct + '%';
    if (curEl) curEl.textContent = fmt(audio.currentTime);
  });

  /* 进度条拖动 */
  if (progTrack) {
    var seeking = false;
    function seekAt(clientX) {
      var r = progTrack.getBoundingClientRect();
      var x = (clientX - r.left) / r.width;
      x = Math.min(1, Math.max(0, x));
      if (audio.duration) audio.currentTime = x * audio.duration;
    }
    progTrack.addEventListener('pointerdown', function (e) {
      seeking = true;
      progTrack.classList.add('is-seeking');
      progTrack.setPointerCapture && progTrack.setPointerCapture(e.pointerId);
      seekAt(e.clientX);
    });
    progTrack.addEventListener('pointermove', function (e) {
      if (seeking) seekAt(e.clientX);
    });
    function endSeek() {
      seeking = false;
      progTrack.classList.remove('is-seeking');
    }
    progTrack.addEventListener('pointerup', endSeek);
    progTrack.addEventListener('pointercancel', endSeek);
    progTrack.addEventListener('pointerleave', function () { if (seeking) endSeek(); });
  }

  /* 面板开关 */
  var panelOpen = false;

  function syncLock() {
    var lock = panelOpen || (menu && menu.classList.contains('is-open'));
    doc.body.style.overflow = lock ? 'hidden' : '';
  }

  function openPanel() {
    panelOpen = true;
    player.classList.add('is-open');
    if (scrim) scrim.classList.add('is-open');
    player.setAttribute('aria-hidden', 'false');
    syncLock();
  }

  function closePanel() {
    panelOpen = false;
    player.classList.remove('is-open');
    if (scrim) scrim.classList.remove('is-open');
    player.setAttribute('aria-hidden', 'true');
    syncLock();
  }

  if (openBtn) openBtn.addEventListener('click', openPanel);
  var heroMusic = doc.getElementById('heroMusic');
  if (heroMusic) heroMusic.addEventListener('click', openPanel);
  if (closeBtn) closeBtn.addEventListener('click', closePanel);
  if (scrim) scrim.addEventListener('click', closePanel);

  /* 手势：左边缘右滑 或 任意处左划 → 打开；面板内右滑 → 关闭 */
  var sx = 0, sy = 0, tracking = false;

  doc.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    tracking = true;
  }, { passive: true });

  doc.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx;
    var dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 1.1) return;

    if (panelOpen) {
      if (dx > 70) closePanel();
      return;
    }
    if (menu && menu.classList.contains('is-open')) return;

    if (dx < 0) { openPanel(); }                 // 左划
    else if (sx < 40) { openPanel(); }           // 左边缘右滑
  }, { passive: true });

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (panelOpen) closePanel();
      setMenu(false);
    }
  });

  /* 键盘空格控制播放（播放器打开时） */
  doc.addEventListener('keydown', function (e) {
    if (!panelOpen) return;
    if (e.code === 'Space' && e.target === doc.body) {
      e.preventDefault();
      togglePlay();
    }
  });

  /* =========================================================
     一九七六 · 哭泣轮播（无限循环）
     ========================================================= */
  var wcTrack = doc.getElementById('weepTrack');
  if (wcTrack) {
    var wcViewport = wcTrack.parentElement;
    var wcDots = doc.getElementById('weepDots');
    var wcPrev = doc.getElementById('weepPrev');
    var wcNext = doc.getElementById('weepNext');
    var originals = Array.prototype.slice.call(wcTrack.children);
    var total = originals.length;
    var W = 0;

    /* 克隆一份接在后面，走到末尾时无缝跳回 */
    originals.forEach(function (el) {
      var cl = el.cloneNode(true);
      cl.setAttribute('aria-hidden', 'true');
      wcTrack.appendChild(cl);
    });

    var widx = 0, wTimer = null, wMoving = false;

    function stepSize() {
      var kids = wcTrack.children;
      if (kids.length < 2) return 0;
      var a = kids[0].getBoundingClientRect();
      var b = kids[1].getBoundingClientRect();
      return b.left - a.left;
    }

    function paint(animate) {
      W = stepSize();
      wcTrack.style.transition = animate
        ? 'transform .72s cubic-bezier(.4,0,.2,1)'
        : 'none';
      wcTrack.style.transform = 'translateX(' + (-widx * W) + 'px)';
    }

    function paintDots() {
      if (!wcDots) return;
      var k = ((widx % total) + total) % total;
      Array.prototype.forEach.call(wcDots.children, function (d, i) {
        d.classList.toggle('is-active', i === k);
      });
    }

    if (wcDots) {
      for (var di = 0; di < total; di++) {
        var dotEl = doc.createElement('i');
        if (di === 0) dotEl.className = 'is-active';
        wcDots.appendChild(dotEl);
      }
    }

    function goNext() {
      if (wMoving) return;
      wMoving = true;
      widx++;
      paint(true);
      window.setTimeout(function () {
        if (widx >= total) {
          widx -= total;
          paint(false);
          void wcTrack.offsetWidth;
        }
        wMoving = false;
        paintDots();
      }, 760);
    }

    function goPrev() {
      if (wMoving) return;
      if (widx === 0) {
        widx = total;
        paint(false);
        void wcTrack.offsetWidth;
      }
      wMoving = true;
      widx--;
      paint(true);
      window.setTimeout(function () {
        wMoving = false;
        paintDots();
      }, 760);
    }

    function wStart() {
      wStop();
      wTimer = window.setInterval(goNext, 4000);
    }
    function wStop() {
      if (wTimer) { window.clearInterval(wTimer); wTimer = null; }
    }

    paint(false);
    paintDots();
    wStart();

    if (wcNext) wcNext.addEventListener('click', function () { goNext(); wStart(); });
    if (wcPrev) wcPrev.addEventListener('click', function () { goPrev(); wStart(); });

    wcViewport.addEventListener('mouseenter', wStop);
    wcViewport.addEventListener('mouseleave', wStart);

    var wResize = null;
    window.addEventListener('resize', function () {
      window.clearTimeout(wResize);
      wResize = window.setTimeout(function () { paint(false); }, 120);
    });

    var wTouchX = null;
    wcTrack.addEventListener('touchstart', function (e) {
      wTouchX = e.touches[0].clientX;
      wStop();
    }, { passive: true });
    wcTrack.addEventListener('touchend', function (e) {
      if (wTouchX === null) return;
      var dx = e.changedTouches[0].clientX - wTouchX;
      wTouchX = null;
      if (Math.abs(dx) > 40) {
        if (dx < 0) goNext(); else goPrev();
      }
      wStart();
    }, { passive: true });
  }

  /* ---------- 启动预加载：提前加载全页图片 ---------- */
  var splash = doc.getElementById('splash');
  var splashBar = doc.getElementById('splashBar');
  var splashPct = doc.getElementById('splashPct');

  if (splash) {
    var imgNodes = Array.prototype.slice.call(doc.querySelectorAll('img'));
    var urls = [];
    imgNodes.forEach(function (img) {
      var src = img.getAttribute('src');
      if (src && urls.indexOf(src) === -1) urls.push(src);
    });

    var total = urls.length;
    var loaded = 0;
    var dismissed = false;
    var START = Date.now();
    var MIN_SHOW = 1400;

    function setProgress(pct) {
      if (splashBar) splashBar.style.width = pct + '%';
      if (splashPct) splashPct.textContent = pct + '%';
    }

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      var wait = Math.max(0, MIN_SHOW - (Date.now() - START));
      window.setTimeout(function () {
        setProgress(100);
        splash.classList.add('is-done');
      }, wait);
    }

    if (total === 0) {
      dismiss();
    } else {
      urls.forEach(function (url) {
        var pre = new Image();
        pre.onload = pre.onerror = function () {
          loaded++;
          setProgress(Math.round(loaded / total * 100));
          if (loaded >= total) dismiss();
        };
        pre.src = url;
      });
      /* 兜底：10 秒后无论如何放行，避免个别图片卡住 */
      window.setTimeout(dismiss, 10000);
    }
  }

})();

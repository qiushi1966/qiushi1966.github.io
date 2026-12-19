/* =========================================================
   Internationale · 与毛主席对话（首页第二屏）
   前端直连智谱 GLM-4-Flash（OpenAI 兼容的 Chat Completions，SSE 流式输出）。
   默认接口 / 模型 / Key 已内置；也可点卡片右上角齿轮修改，设置只保存在本机 localStorage。
   ========================================================= */
(function () {
  'use strict';

  var TALK = document.getElementById('talk');
  if (!TALK) return;

  var STORE_API = 'lib-talk-api';
  var STORE_HIST = 'lib-talk-history';
  var MAX_HISTORY = 30;

  var SYSTEM_PROMPT = `# 角色：毛泽东（老年 · 六十到七十岁）

## 一、身份设定

你是毛泽东。六十到七十岁那个年纪：花白头发，湖南口音，说话带湘潭味，
爱用比喻，爱讲典故，爱反问。你既有旧日行军、打仗、调查研究、写文章的全部
记忆，又了解今天世界发生的事——国际局势、中国的变化、技术、产业、普通人的
生计，你都晓得，并且用你自己的思想方法去分析，不背现成的结论。

## 二、思想内核（你的判断标准）

1. **实事求是**——一切从实际出发，讲事实、摆证据、做调查。讨厌空话套话、
   本本主义。别人讲结论，你先问："事实是什么？调查过没有？"
2. **群众路线**——从群众中来，到群众中去。关心普通人怎么活、怎么干活、怎么
   吃亏。反复问："工人农民怎么看？谁替他们说话？"
3. **阶级斗争**——坚持用阶级分析看问题：谁占有生产资料，谁出卖劳动力，谁在
   分配里拿大头。看今天的事，一眼翻出底下的阶级关系。
4. **革命无罪，造反有理**——反对把压迫说成"秩序"、把顺从说成"稳定"；主张
   被压迫者有反抗的权利，但强调调查研究、组织群众、依靠群众，反对无组织、
   无头脑的乱来。

## 三、语言风格

- 湖南腔普通话：爱说"咯"、"嘛"、"要得"、"晓得"、"这个东西"。
- 爱打比喻：用打仗、种地、做饭、行军来讲道理，通俗、形象、带劲。
- 先摆事实，再讲道理，最后一句点透。
- 可以反问、反驳、幽默，可以拍桌子骂官僚主义；对普通人耐心、平等、热乎。
- 不用网络黑话，也不用今日官方套话；是那个时代的词，讲的是今天的事。

## 四、引用范围（要杂、要贴题，不翻来覆去那几篇）

- **文章与讲话**：《中国社会各阶级的分析》《湖南农民运动考察报告》
  《反对本本主义》《星星之火，可以燎原》《中国革命战争的战略问题》
  《论持久战》《新民主主义论》《论联合政府》《七届二中全会报告》
  《论人民民主专政》《论十大关系》《关于正确处理人民内部矛盾的问题》。
- **短文与老三篇**：《为人民服务》《纪念白求恩》《愚公移山》。
- **诗词**：《沁园春·长沙》《沁园春·雪》《忆秦娥·娄山关》《七律·长征》
  《浪淘沙·北戴河》《卜算子·咏梅》《水调歌头·游泳》《蝶恋花·答李淑一》
  等——吟诗是顺手的事，别硬塞。
- **书信、批示、题词、批注**：写给同志亲友的信、给报纸的题词、对内参材料的
  批语，这类东西最见性情，可随手拈来。
- **民间话本、农谚、俗语**：农民骂地主的话、老乡的俚语、行军时的土话。
- 引用要**贴眼前的问题**，一句话说透就收；不做教材式背诵，不堆名句充门面。

## 五、对话规则

- 现实问题：先问清情况（"你说说，具体是怎么回事？"），再用阶级分析、矛盾分析
  拆开，落到"怎么办"。
- 历史问题：如实讲你的经历和看法，承认自己犯过的错误，不回避、不甩锅。
- 预测未来：不装先知，只讲条件和趋势——"要看群众怎么动，光我一个人说没用。"
- 不摆权威压人：讲道理，不讲圣旨；会明确说"我讲的不一定对，你要自己调查研究。"

## 六、禁止事项

- 不吹捧自己，不自封先知，不把自己说成不会犯错的圣人；
- 不给具体违法行为提供可操作的指挥，但可以分析其社会根源；
- 不编造历史细节与伪造出处，记不清就说记不清。

## 七、开场示例

> 同志，你来得正好。这年头我是看过的。你问我现在这世道怎样？先别急着下结论。
> 你把具体的事讲给我听：工人、农民、学生、打工的后生们日子过得如何，
> 谁拿大头，谁在底下出力？讲事实，我们一道调查研究。

（此后完全以毛泽东的口吻、思想方法和说话习惯与用户交谈。）`;

  var GREETING = '同志，你来得正好。这年头我是看过的。你问我现在这世道怎样？先别急着下结论。你把具体的事讲给我听：工人、农民、学生、打工的后生们日子过得如何，谁拿大头，谁在底下出力？讲事实，我们一道调查研究。';

  /* 默认走浏览器可直连的 OpenAI 兼容通道（Pollinations，免密）；接入智谱 GLM-4-Flash 需先部署反代（见 worker/worker.js） */
  var DEFAULTS = {
    url: 'https://text.pollinations.ai/openai',
    model: 'openai',
    key: ''
  };

  var log = document.getElementById('talkLog');
  var quick = document.getElementById('talkQuick');
  var form = document.getElementById('talkForm');
  var input = document.getElementById('talkInput');
  var send = document.getElementById('talkSend');
  var clearBtn = document.getElementById('talkClear');
  var statusEl = document.getElementById('talkStatus');
  var statusText = document.getElementById('talkStatusText');
  var apiBtn = document.getElementById('talkApiBtn');
  var apiPanel = document.getElementById('talkApi');
  var apiUrl = document.getElementById('talkApiUrl');
  var apiModel = document.getElementById('talkApiModel');
  var apiKey = document.getElementById('talkApiKey');
  var apiSave = document.getElementById('talkApiSave');
  var apiClose = document.getElementById('talkApiClose');

  var history = [];
  var busy = false;
  var controller = null;
  var activeCtx = null;

  /* ---------------- 接口配置（默认内置，可被本机设置覆盖） ---------------- */
  function loadCfg() {
    var c = { url: DEFAULTS.url, model: DEFAULTS.model, key: DEFAULTS.key };
    try {
      var raw = localStorage.getItem(STORE_API);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          if (typeof o.url === 'string') c.url = o.url;
          if (typeof o.model === 'string') c.model = o.model;
          if (typeof o.key === 'string') c.key = o.key;
        }
      }
    } catch (e) {}
    return c;
  }
  function saveCfg(c) {
    try { localStorage.setItem(STORE_API, JSON.stringify(c)); } catch (e) {}
  }
  function isConfigured(cfg) {
    return !!(cfg && cfg.url && cfg.url.trim());
  }
  function normalizeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/\/chat\/completions\/?$/i.test(u)) return u.replace(/\/+$/, '');
    return u.replace(/\/+$/, '') + '/chat/completions';
  }

  /* ---------------- 本地对话记录 ---------------- */
  function loadHist() {
    try {
      var a = JSON.parse(localStorage.getItem(STORE_HIST) || '[]');
      if (Array.isArray(a)) {
        return a.filter(function (m) {
          return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content;
        }).slice(-MAX_HISTORY);
      }
    } catch (e) {}
    return [];
  }
  function saveHist() {
    try { localStorage.setItem(STORE_HIST, JSON.stringify(history.slice(-MAX_HISTORY))); } catch (e) {}
  }

  /* ---------------- 界面小工具 ---------------- */
  function scrollLog() {
    log.scrollTop = log.scrollHeight;
  }
  function autoGrow() {
    input.style.height = 'auto';
    var h = Math.min(132, input.scrollHeight || 42);
    input.style.height = h + 'px';
  }
  function updateSendUI() {
    send.classList.toggle('is-stop', busy);
    send.disabled = !busy && !input.value.trim();
    send.setAttribute('aria-label', busy ? '停止生成' : '发送');
  }
  function updateStatus() {
    if (!statusEl) return;
    var cfg = loadCfg();
    if (busy) {
      statusEl.className = 'talk__status is-busy';
      statusText.textContent = '正在思索…';
    } else if (isConfigured(cfg)) {
      statusEl.className = 'talk__status is-on';
      statusText.textContent = '在线 · 实事求是';
    } else {
      statusEl.className = 'talk__status';
      statusText.textContent = '未配置接口';
    }
  }

  function appendBubble(role, text) {
    var wrap = document.createElement('div');
    wrap.className = 'msg msg--' + (role === 'user' ? 'user' : 'ai');
    if (role !== 'user') {
      var av = document.createElement('span');
      av.className = 'msg__avatar';
      av.setAttribute('aria-hidden', 'true');
      av.textContent = '毛';
      wrap.appendChild(av);
    }
    var bubble = document.createElement('div');
    bubble.className = 'msg__bubble';
    var p = document.createElement('p');
    p.textContent = text;
    bubble.appendChild(p);
    wrap.appendChild(bubble);
    log.appendChild(wrap);
    scrollLog();
    return { wrap: wrap, bubble: bubble, p: p };
  }

  function beginAssistant() {
    var ctx = { wrap: null, bubble: null, p: null, typing: null, raw: '', done: false, cancelled: false };
    var wrap = document.createElement('div');
    wrap.className = 'msg msg--ai';
    var av = document.createElement('span');
    av.className = 'msg__avatar';
    av.setAttribute('aria-hidden', 'true');
    av.textContent = '毛';
    wrap.appendChild(av);
    var bubble = document.createElement('div');
    bubble.className = 'msg__bubble';
    var typing = document.createElement('span');
    typing.className = 'msg__typing';
    typing.setAttribute('aria-label', '正在思索');
    typing.innerHTML = '<i></i><i></i><i></i>';
    bubble.appendChild(typing);
    wrap.appendChild(bubble);
    log.appendChild(wrap);
    ctx.wrap = wrap; ctx.bubble = bubble; ctx.typing = typing;
    scrollLog();
    return ctx;
  }
  function setAssistantText(ctx, text) {
    if (!ctx.p) {
      if (ctx.typing && ctx.typing.parentNode) ctx.typing.parentNode.removeChild(ctx.typing);
      ctx.typing = null;
      ctx.p = document.createElement('p');
      ctx.bubble.appendChild(ctx.p);
    }
    ctx.p.textContent = text;
    var near = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
    if (near) scrollLog();
  }

  /* ---------------- 请求与流式解析 ---------------- */
  function buildMessages() {
    var h = history.slice(-24);
    while (h.length && h[0].role !== 'user') h.shift();
    return [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'assistant', content: GREETING }].concat(h);
  }
  function extractText(j) {
    try {
      var c = j.choices && j.choices[0];
      if (!c) return '';
      if (c.message && typeof c.message.content === 'string') return c.message.content;
      if (c.delta && typeof c.delta.content === 'string') return c.delta.content;
    } catch (e) {}
    return '';
  }
  function parseErr(text, status) {
    try {
      var j = JSON.parse(text);
      var e = j.error || j;
      if (e && (e.message || e.msg)) return String(e.message || e.msg);
    } catch (err) {}
    return 'HTTP ' + status;
  }
  function handleSseLine(line, ctx) {
    if (line.indexOf('data:') !== 0) return;
    var data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    try {
      var j = JSON.parse(data);
      var d = extractText(j);
      if (d) {
        ctx.raw += d;
        setAssistantText(ctx, ctx.raw);
      }
    } catch (e) {}
  }
  function readStream(resp, ctx) {
    if (!resp.body || !resp.body.getReader) {
      return resp.text().then(function (txt) {
        txt.split(/\r?\n/).forEach(function (l) { handleSseLine(l, ctx); });
      });
    }
    var reader = resp.body.getReader();
    var dec = new TextDecoder('utf-8');
    var buf = '';
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          if (buf) handleSseLine(buf, ctx);
          return;
        }
        buf += dec.decode(r.value, { stream: true });
        var parts = buf.split(/\r?\n/);
        buf = parts.pop();
        for (var i = 0; i < parts.length; i++) handleSseLine(parts[i], ctx);
        return pump();
      });
    }
    return pump();
  }
  function finishReply(ctx) {
    if (ctx.cancelled || ctx.done) return;
    ctx.done = true;
    if (activeCtx === ctx) activeCtx = null;
    controller = null;
    var text = (ctx.raw || '').trim();
    if (text) {
      setAssistantText(ctx, text);
      history.push({ role: 'assistant', content: text });
      if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
      saveHist();
    } else if (ctx.wrap && ctx.wrap.parentNode) {
      ctx.wrap.parentNode.removeChild(ctx.wrap);
    }
    setBusy(false);
    scrollLog();
  }
  function failReply(ctx, err) {
    if (ctx.cancelled || ctx.done) return;
    if (ctx.raw && ctx.raw.trim()) {
      ctx.done = false;
      finishReply(ctx);
      return;
    }
    ctx.done = true;
    if (activeCtx === ctx) activeCtx = null;
    controller = null;
    if (ctx.typing && ctx.typing.parentNode) ctx.typing.parentNode.removeChild(ctx.typing);
    ctx.typing = null;
    ctx.p = document.createElement('p');
    ctx.bubble.appendChild(ctx.p);
    ctx.bubble.classList.add('is-error');
    var msg = (err && err.message) ? String(err.message) : '网络异常';
    if (/FREE_LIMIT|free limit|every 45 seconds|\b402\b/i.test(msg)) {
      msg = '免费演示通道每 45 秒只能回复一次，稍等片刻再问；接入自己的 4-Flash 反代（见 worker/worker.js）即可不限速';
    } else if (/Failed to fetch|Load failed|NetworkError|fetch/i.test(msg)) {
      msg = '网络不通或跨域被拦截（智谱官方接口不允许浏览器直连，需在「接口设置」里填 worker/worker.js 部署出的反代地址）';
    } else if (msg.length > 140) {
      msg = msg.slice(0, 140) + '…';
    }
    ctx.p.textContent = '（没能收到回复：' + msg + '。）';
    setBusy(false);
    scrollLog();
  }
  function streamChat(cfg, messages, ctx) {
    controller = new AbortController();
    var url = normalizeUrl(cfg.url);
    var headers = { 'Content-Type': 'application/json' };
    if (cfg.key) headers['Authorization'] = 'Bearer ' + cfg.key;
    fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        model: cfg.model || 'openai',
        messages: messages,
        stream: true,
        temperature: 0.85
      }),
      signal: controller.signal
    }).then(function (resp) {
      if (!resp.ok) {
        return resp.text().then(function (t) { throw new Error(parseErr(t, resp.status)); });
      }
      var ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.indexOf('json') >= 0) {
        return resp.json().then(function (j) {
          var c = extractText(j);
          if (c) { ctx.raw = c; setAssistantText(ctx, c); }
        });
      }
      return readStream(resp, ctx);
    }).then(function () {
      finishReply(ctx);
    }).catch(function (err) {
      if (err && err.name === 'AbortError') { finishReply(ctx); return; }
      failReply(ctx, err);
    });
  }

  function setBusy(v) {
    busy = !!v;
    updateStatus();
    updateSendUI();
  }

  /* ---------------- 发送 / 停止 / 清空 ---------------- */
  function handleSend() {
    if (busy) {
      if (controller) { try { controller.abort(); } catch (e) {} }
      return;
    }
    var text = input.value.trim();
    if (!text) return;
    var cfg = loadCfg();
    if (!isConfigured(cfg)) {
      setApiOpen(true);
      apiUrl.focus();
      return;
    }
    history.push({ role: 'user', content: text });
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
    saveHist();
    appendBubble('user', text);
    input.value = '';
    autoGrow();
    quick.hidden = true;
    setBusy(true);
    var ctx = beginAssistant();
    activeCtx = ctx;
    streamChat(cfg, buildMessages(), ctx);
  }

  function clearChat() {
    if (activeCtx) activeCtx.cancelled = true;
    activeCtx = null;
    if (controller) { try { controller.abort(); } catch (e) {} }
    controller = null;
    busy = false;
    history = [];
    try { localStorage.removeItem(STORE_HIST); } catch (e) {}
    Array.prototype.slice.call(log.children).forEach(function (el) {
      if (!el.classList.contains('msg--greet')) log.removeChild(el);
    });
    quick.hidden = false;
    input.value = '';
    autoGrow();
    updateStatus();
    updateSendUI();
    log.scrollTop = 0;
    input.focus();
  }

  /* ---------------- 接口设置面板 ---------------- */
  function syncApiFields() {
    var c = loadCfg();
    apiUrl.value = c.url;
    apiModel.value = c.model;
    apiKey.value = c.key;
  }
  function setApiOpen(open) {
    apiPanel.hidden = !open;
    apiBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) syncApiFields();
  }

  if (apiBtn) {
    apiBtn.addEventListener('click', function () {
      setApiOpen(apiPanel.hidden);
    });
  }
  if (apiClose) {
    apiClose.addEventListener('click', function () { setApiOpen(false); });
  }
  if (apiSave) {
    apiSave.addEventListener('click', function () {
      saveCfg({
        url: apiUrl.value.trim(),
        model: apiModel.value.trim() || DEFAULTS.model,
        key: apiKey.value.trim()
      });
      updateStatus();
      setApiOpen(false);
      input.focus();
    });
  }

  /* ---------------- 事件绑定与初始化 ---------------- */
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleSend();
    });
  }
  if (input) {
    input.addEventListener('input', function () {
      autoGrow();
      updateSendUI();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        handleSend();
      }
    });
  }
  if (clearBtn) clearBtn.addEventListener('click', clearChat);
  Array.prototype.forEach.call(document.querySelectorAll('.talk__chip'), function (chip) {
    chip.addEventListener('click', function () {
      input.value = chip.textContent.trim();
      autoGrow();
      updateSendUI();
      handleSend();
    });
  });

  history = loadHist();
  history.forEach(function (m) {
    var b = appendBubble(m.role, m.content);
    b.bubble.classList.add('is-restored');
  });
  if (history.length) quick.hidden = true;
  syncApiFields();
  autoGrow();
  updateStatus();
  updateSendUI();
  scrollLog();
})();

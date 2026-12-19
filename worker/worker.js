/**
 * Internationale · 智谱 GLM-4-Flash 中转（Cloudflare Worker）
 * ------------------------------------------------------------
 * 智谱开放平台 API 不允许浏览器直接跨域调用（OPTIONS 预检没有 CORS 放行头），
 * 且把 API Key 写进公开的 GitHub Pages 前端会被任何人看到。
 * 部署这个 Worker 后：浏览器 → 本 Worker（带 CORS）→ 智谱 API，Key 只存在 Worker 的环境变量里。
 *
 * 部署（免费额度足够个人使用）：
 *   1) npm i -g wrangler
 *   2) wrangler login
 *   3) wrangler secret put ZHIPU_API_KEY     # 粘贴你的智谱 API Key
 *   4) wrangler deploy
 *   5) 把得到的 https://xxx.workers.dev 填入网页对话卡片右上角「接口设置 → API 地址」，
 *      模型填 glm-4-flash，Key 留空即可。
 *
 * 可选环境变量：
 *   ALLOW_ORIGIN  允许的来源，默认 *（可收紧为 https://qiushi1966.github.io）
 *   RELAY_TOKEN   若填写，前端「API Key」里必须填同样的口令（放在 Authorization: Bearer 中）
 */

const UPSTREAM = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const DEFAULT_MODEL = 'glm-4-flash';

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400'
  };
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    const url = new URL(request.url);
    if (request.method !== 'POST' || !/\/chat\/completions\/?$/.test(url.pathname)) {
      return new Response('Not found', { status: 404, headers: cors });
    }
    if (!env.ZHIPU_API_KEY) {
      return new Response(JSON.stringify({ error: { message: 'Worker 未配置 ZHIPU_API_KEY' } }), {
        status: 500, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)
      });
    }
    if (env.RELAY_TOKEN) {
      const auth = request.headers.get('Authorization') || '';
      if (auth !== 'Bearer ' + env.RELAY_TOKEN) {
        return new Response(JSON.stringify({ error: { message: '口令不正确' } }), {
          status: 401, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)
        });
      }
    }
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return new Response(JSON.stringify({ error: { message: '请求体不是合法 JSON' } }), {
        status: 400, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)
      });
    }
    body.model = body.model || DEFAULT_MODEL;

    const upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + env.ZHIPU_API_KEY
      },
      body: JSON.stringify(body)
    });

    const headers = new Headers();
    const ct = upstream.headers.get('Content-Type') || 'application/json; charset=utf-8';
    headers.set('Content-Type', ct);
    headers.set('Cache-Control', 'no-cache');
    Object.keys(cors).forEach(function (k) { headers.set(k, cors[k]); });

    // 原样透传 upstream 的 SSE 流 / JSON（不缓冲，保持逐字输出）
    return new Response(upstream.body, { status: upstream.status, headers: headers });
  }
};

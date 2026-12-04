/**
 * Translation proxy for the archive — a Cloudflare Worker.
 *
 * Speaks the small LibreTranslate-compatible API that the site's
 * "endpoint" provider expects, and keeps the real translation key on
 * the server (a Worker secret), never in the page.
 *
 *   GET  /languages  -> [{ code, name }]
 *   POST /translate  { q: [..], source, target, format: "text" }
 *                    -> { translatedText: [..] }
 *
 * Backend: DeepL API (free or pro). Set the key with
 *   npx wrangler secret put DEEPL_KEY
 * and the allowed site origin in wrangler.toml (ALLOW_ORIGIN).
 *
 * Not deployed by the site build: see README.md in this folder.
 */

const MAX_ITEMS = 60;
const MAX_CHARS = 5000;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOW_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || 'null',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && allowed.length && !allowed.includes(origin)) {
      return json({ error: 'origin not allowed' }, 403, cors);
    }
    if (!env.DEEPL_KEY) return json({ error: 'translation key not configured' }, 503, cors);

    const api = env.DEEPL_KEY.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
    const auth = { Authorization: `DeepL-Auth-Key ${env.DEEPL_KEY}` };
    const url = new URL(request.url);

    try {
      if (request.method === 'GET' && url.pathname === '/languages') {
        const r = await fetch(`${api}/v2/languages?type=target`, { headers: auth, cf: { cacheTtl: 86400 } });
        if (!r.ok) return json({ error: 'upstream error' }, 502, cors);
        const list = await r.json();
        const out = list.map((l) => ({ code: l.language.toLowerCase(), name: l.name }));
        return json(out, 200, { ...cors, 'Cache-Control': 'public, max-age=86400' });
      }

      if (request.method === 'POST' && url.pathname === '/translate') {
        const body = await request.json().catch(() => null);
        const q = body && Array.isArray(body.q) ? body.q : null;
        if (!q || !q.length || typeof body.target !== 'string') return json({ error: 'bad request' }, 400, cors);
        const chars = q.reduce((n, s) => n + String(s).length, 0);
        if (q.length > MAX_ITEMS || chars > MAX_CHARS) return json({ error: 'request too large' }, 413, cors);

        const r = await fetch(`${api}/v2/translate`, {
          method: 'POST',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: q.map(String),
            target_lang: body.target.toUpperCase(),
            source_lang: body.source ? String(body.source).toUpperCase() : undefined,
            preserve_formatting: true,
          }),
        });
        if (r.status === 429 || r.status === 456) return json({ error: 'busy' }, 429, cors);
        if (r.status === 400) return json({ error: 'unsupported' }, 400, cors);
        if (!r.ok) return json({ error: 'upstream error' }, 502, cors);
        const data = await r.json();
        return json({ translatedText: data.translations.map((t) => t.text) }, 200, cors);
      }
    } catch (e) {
      return json({ error: 'upstream unreachable' }, 502, cors);
    }

    return json({ error: 'not found' }, 404, cors);
  },
};

function json(value, status, headers) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

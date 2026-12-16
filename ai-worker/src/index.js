// Bloom's assistant: a small Cloudflare Worker between Dilara's app and the Claude API.
// It holds the API key (a Worker secret, never in the app), checks that the request comes from a paired
// Bloom (the pairing code of Yağız's notes space), and returns { reply, actions } for the app to apply.
// Nothing is stored here and her messages are not logged.
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM, SCHEMA } from './prompt.js';

const LIMITS = { message: 1500, context: 12000, recent: 4, recentText: 700, actions: 12 };
const RATE = { perSpace: 30, windowMs: 10 * 60 * 1000 };
const DEFAULT_ORIGINS = 'https://makaveli20.github.io,https://localhost';

// Per Worker instance only (Cloudflare may run several): enough to stop a runaway loop, while the
// spend limit on the Anthropic account is the real cap.
const spaceUntil = new Map();
const hits = new Map();

const clip = (v, n) => String(v == null ? '' : v).slice(0, n).trim();

function cors(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin) || (env.ALLOW_LOCALHOST === '1' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0] || 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// A space is real once Yağız has sent at least one note, task or surprise to it from his panel.
async function spaceOk(space, env) {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(space)) return false;
  const now = Date.now();
  if ((spaceUntil.get(space) || 0) > now) return true;
  const base = env.FIRESTORE_BASE || 'https://firestore.googleapis.com/v1';
  const url = `${base}/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/spaces/${encodeURIComponent(space)}/items?pageSize=1`;
  const r = await fetch(url);
  if (!r.ok) return false;
  const data = await r.json();
  const ok = Array.isArray(data.documents) && data.documents.length > 0;
  if (ok) spaceUntil.set(space, now + 60 * 60 * 1000);
  return ok;
}
function rateOk(space) {
  const now = Date.now();
  const list = (hits.get(space) || []).filter((t) => now - t < RATE.windowMs);
  if (list.length >= RATE.perSpace) { hits.set(space, list); return false; }
  list.push(now);
  hits.set(space, list);
  return true;
}

function userContent(body) {
  const recent = (Array.isArray(body.recent) ? body.recent : []).slice(-LIMITS.recent)
    .map((x) => `Dilara: ${clip(x && x.q, LIMITS.recentText)}\nBloom: ${clip(x && x.a, LIMITS.recentText)}`).join('\n\n');
  return [
    `<now>${clip(body.now, 80)}</now>`,
    `<app_data>\n${clip(body.context, LIMITS.context)}\n</app_data>`,
    recent ? `<recent_chat>\n${recent}\n</recent_chat>` : '',
    clip(body.message, LIMITS.message),
  ].filter(Boolean).join('\n\n');
}

const client = (env) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1, timeout: 60 * 1000 });

async function ask(body, env) {
  const model = env.MODEL || 'claude-opus-5-5';
  const params = {
    model,
    max_tokens: 4096,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: env.EFFORT || 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: userContent(body) }],
  };
  // On a safety decline, the API retries on Anthropic's recommended fallback model. Haiku has no fallback.
  const withFallback = !/^claude-haiku/.test(model);
  const c = client(env);
  return withFallback
    ? c.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : c.messages.create(params);
}

let lastCheck = { at: 0, result: '' };
async function keyCheck(env) {
  if (Date.now() - lastCheck.at < 60 * 1000) return lastCheck.result;
  let result = 'ok';
  try {
    await client(env).models.retrieve(env.MODEL || 'claude-opus-5-5');
  } catch (e) {
    const status = e instanceof Anthropic.APIError ? e.status : 0;
    result = status === 401 || status === 403 ? 'bad_key' : status === 404 ? 'no_model' : 'error';
  }
  lastCheck = { at: Date.now(), result };
  return result;
}

export default {
  async fetch(request, env) {
    const headers = cors(request.headers.get('Origin') || '', env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method === 'GET') {
      const out = { ok: true, model: env.MODEL || 'claude-opus-5-5', ready: !!env.ANTHROPIC_API_KEY };
      // ?check=1 (used by the deploy workflow): ask the API about the model, which costs nothing and proves the key works.
      if (new URL(request.url).searchParams.get('check') === '1' && out.ready) out.key = await keyCheck(env);
      return json(out, 200, headers);
    }
    if (request.method !== 'POST') return json({ error: 'method' }, 405, headers);

    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'bad_request' }, 400, headers); }
    if (!body || typeof body !== 'object' || !clip(body.message, LIMITS.message)) return json({ error: 'bad_request' }, 400, headers);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_ready' }, 503, headers);
    const space = String(body.space || '');
    let paired = false;
    try { paired = await spaceOk(space, env); } catch (e) { return json({ error: 'busy' }, 503, headers); }
    if (!paired) return json({ error: 'not_paired' }, 403, headers);
    if (!rateOk(space)) return json({ error: 'busy' }, 429, headers);

    let res;
    try {
      res = await ask(body, env);
    } catch (e) {
      const status = e instanceof Anthropic.APIError ? e.status : 0;
      console.log('claude error', status || (e && e.name));
      if (status === 401 || status === 403) return json({ error: 'not_ready' }, 503, headers);
      if (status === 429 || status === 529 || status >= 500) return json({ error: 'busy' }, 503, headers);
      return json({ error: 'failed' }, 502, headers);
    }
    if (res.stop_reason === 'refusal') return json({ error: 'refusal' }, 200, headers);
    if (res.stop_reason === 'max_tokens') return json({ error: 'too_long' }, 200, headers);
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    let out;
    try { out = JSON.parse(text); } catch (e) { console.log('unparsable answer'); return json({ error: 'failed' }, 502, headers); }
    return json({
      reply: clip(out.reply, 6000),
      actions: (Array.isArray(out.actions) ? out.actions : []).slice(0, LIMITS.actions),
    }, 200, headers);
  },
};

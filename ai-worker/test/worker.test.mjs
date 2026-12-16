// Runs the Worker in Node against fake Firestore and Claude servers: request shape, pairing check, answers, errors.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import worker from '../src/index.js';

let server, base, lastClaude = null, claudeReply = null, claudeStatus = 200;
before(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      if (req.url.startsWith('/fs/')) {
        const paired = req.url.includes('/spaces/bPAIRED');
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(paired ? { documents: [{ name: 'x' }] } : {}));
        return;
      }
      lastClaude = { url: req.url, headers: req.headers, body: JSON.parse(raw || '{}') };
      res.writeHead(claudeStatus, { 'content-type': 'application/json' });
      res.end(JSON.stringify(claudeStatus === 200 ? claudeReply : { type: 'error', error: { type: 'overloaded_error', message: 'busy' } }));
    });
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const env = () => ({ ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `${base}/claude`, FIRESTORE_BASE: `${base}/fs`, FIREBASE_PROJECT: 'p', MODEL: 'claude-opus-5-5', EFFORT: 'low' });
const post = (body, origin = 'https://localhost') => new Request('https://bloom-ai.example.workers.dev/', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
const message = (obj, extra = {}) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(obj) }], ...extra });

test('health check says which model and whether the key is set', async () => {
  const r = await worker.fetch(new Request('https://x/', { method: 'GET' }), env());
  assert.deepEqual(await r.json(), { ok: true, model: 'claude-opus-5-5', ready: true });
});

test('?check=1 asks the API about the model and reports the key state', async () => {
  claudeStatus = 200; claudeReply = { id: 'claude-opus-5-5', type: 'model', display_name: 'Claude Opus 5.5', created_at: '2026-11-01T00:00:00Z' };
  let r = await (await worker.fetch(new Request('https://bloom-ai.example.workers.dev/?check=1'), env())).json();
  assert.equal(r.key, 'ok');
  assert.equal(lastClaude.url.split('?')[0], '/claude/v1/models/claude-opus-5-5');
  claudeStatus = 401; lastClaude = null;
  r = await (await worker.fetch(new Request('https://bloom-ai.example.workers.dev/?check=1'), env())).json();
  assert.equal(r.key, 'ok', 'cached for a minute');
  assert.equal(lastClaude, null);
  claudeStatus = 200;
});

test('CORS: the app origins are echoed back, others are not', async () => {
  const pre = await worker.fetch(new Request('https://x/', { method: 'OPTIONS', headers: { origin: 'https://makaveli20.github.io' } }), { ...env(), ALLOWED_ORIGINS: 'https://makaveli20.github.io,https://localhost' });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'https://makaveli20.github.io');
  const other = await worker.fetch(new Request('https://x/', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), { ...env(), ALLOWED_ORIGINS: 'https://makaveli20.github.io,https://localhost' });
  assert.equal(other.headers.get('access-control-allow-origin'), 'https://makaveli20.github.io');
});

test('an unpaired app is turned away before Claude is called', async () => {
  lastClaude = null;
  const r = await worker.fetch(post({ space: 'bNOTREAL1234', message: 'merhaba' }), env());
  assert.equal(r.status, 403);
  assert.deepEqual(await r.json(), { error: 'not_paired' });
  assert.equal(lastClaude, null);
});

test('a paired request reaches Claude with the right shape and returns reply + actions', async () => {
  claudeStatus = 200;
  claudeReply = message({ reply: 'Ekledim! 📌', actions: [{ type: 'exam', subject: 'Fizik', kind: 'hw', date: '2026-12-17', time: '23:59', place: '', note: 'Lab raporu' }] });
  const r = await worker.fetch(post({ space: 'bPAIRED123456', message: 'yarın fizik lab raporu teslim', context: 'Courses: Fizik', now: '2026-12-16 Çarşamba 10:05',
    recent: [{ q: 'selam', a: 'Selam Dilara!' }] }), env());
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.reply, 'Ekledim! 📌');
  assert.equal(out.actions.length, 1);
  assert.equal(out.actions[0].kind, 'hw');
  const b = lastClaude.body;
  assert.equal(lastClaude.url.split('?')[0], '/claude/v1/messages');
  const auth = lastClaude.headers['x-api-key'] || String(lastClaude.headers.authorization || '').replace(/^Bearer /, '');
  assert.equal(auth, 'test-key');
  assert.match(lastClaude.headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.equal(b.model, 'claude-opus-5-5');
  assert.equal(b.fallbacks, 'default');
  assert.equal(b.output_config.effort, 'low');
  assert.equal(b.output_config.format.type, 'json_schema');
  assert.equal(b.system[0].cache_control.type, 'ephemeral');
  assert.equal(b.thinking, undefined);
  assert.equal(b.messages.length, 1);
  const c = b.messages[0].content;
  assert.match(c, /<now>2026-12-16 Çarşamba 10:05<\/now>/);
  assert.match(c, /<app_data>\nCourses: Fizik\n<\/app_data>/);
  assert.match(c, /<recent_chat>\nDilara: selam\nBloom: Selam Dilara!\n<\/recent_chat>/);
  assert.ok(c.endsWith('yarın fizik lab raporu teslim'));
});

test('Haiku goes to the plain endpoint without fallbacks', async () => {
  claudeReply = message({ reply: 'ok', actions: [] });
  await worker.fetch(post({ space: 'bPAIRED123456', message: 'merhaba' }), { ...env(), MODEL: 'claude-haiku-5-5' });
  assert.equal(lastClaude.url.split('?')[0], '/claude/v1/messages');
  assert.doesNotMatch(String(lastClaude.headers['anthropic-beta'] || ''), /server-side-fallback/);
  assert.equal(lastClaude.body.fallbacks, undefined);
  assert.equal(lastClaude.body.model, 'claude-haiku-5-5');
});

test('a refusal and an overloaded API come back as friendly error codes', async () => {
  claudeReply = message({}, { stop_reason: 'refusal', content: [] });
  let r = await worker.fetch(post({ space: 'bPAIRED123456', message: 'x' }), env());
  assert.deepEqual(await r.json(), { error: 'refusal' });
  claudeStatus = 529;
  r = await worker.fetch(post({ space: 'bPAIRED123456', message: 'x' }), env());
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { error: 'busy' });
  claudeStatus = 200;
});

test('missing key and empty messages are rejected', async () => {
  let r = await worker.fetch(post({ space: 'bPAIRED123456', message: '  ' }), env());
  assert.equal(r.status, 400);
  r = await worker.fetch(post({ space: 'bPAIRED123456', message: 'hi' }), { ...env(), ANTHROPIC_API_KEY: '' });
  assert.deepEqual(await r.json(), { error: 'not_ready' });
});

test('the schema follows the structured-output rules: every object closed, every property required', async () => {
  const { SCHEMA } = await import('../src/prompt.js');
  const walk = (s, path) => {
    if (s.type === 'object') {
      assert.equal(s.additionalProperties, false, path);
      assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort(), path);
      Object.entries(s.properties).forEach(([k, v]) => walk(v, `${path}.${k}`));
    }
    if (s.type === 'array') walk(s.items, `${path}[]`);
    if (s.anyOf) { assert.equal(s.type, undefined, path); s.anyOf.forEach((x, i) => walk(x, `${path}|${i}`)); }
  };
  walk(SCHEMA, '$');
});

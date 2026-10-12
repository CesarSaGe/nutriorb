import test from 'node:test';
import assert from 'node:assert/strict';
import fn, { config } from '../netlify/functions/ai.mjs';

const realFetch = globalThis.fetch;
const reset = () => { globalThis.fetch = realFetch; delete process.env.ANTHROPIC_API_KEY; delete process.env.APP_PASSCODE; };

test('la función responde en /api/ai y /api/ai/status', () => {
  assert.deepEqual(config.path, ['/api/ai', '/api/ai/status']);
});

test('status sin clave: IA apagada', async () => {
  reset();
  const r = await fn(new Request('https://x.netlify.app/api/ai/status'));
  assert.equal((await r.json()).enabled, false);
});

test('con código de acceso: rechaza sin código y acepta con el correcto', async () => {
  reset();
  process.env.ANTHROPIC_API_KEY = 'k';
  process.env.APP_PASSCODE = 'tacos123';
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"ids":["huevo"],"desconocidos":[]}' }] }) });

  const st = await (await fn(new Request('https://x/api/ai/status'))).json();
  assert.equal(st.needsCode, true);
  assert.equal(st.codeOk, false);

  const body = JSON.stringify({ task: 'parse', payload: { text: 'huevos' } });
  const bad = await fn(new Request('https://x/api/ai', { method: 'POST', body, headers: { 'x-app-code': 'mal' } }));
  assert.equal(bad.status, 401);

  const ok = await fn(new Request('https://x/api/ai', { method: 'POST', body, headers: { 'x-app-code': 'tacos123' } }));
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).result.ids, ['huevo']);
  reset();
});

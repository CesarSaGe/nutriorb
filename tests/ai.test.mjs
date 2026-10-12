import test from 'node:test';
import assert from 'node:assert/strict';
import { extractJson } from '../server/json.js';
import { TASKS } from '../server/prompts.js';
import { createAiHandler } from '../server/aiProxy.js';

/** Respuesta HTTP falsa para probar el handler sin servidor. */
function fakeRes() {
  return {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(b) { this.body = b; this.done?.(); },
    json() { return JSON.parse(this.body); },
  };
}
function fakeReq(method, url, body) {
  const listeners = {};
  const req = {
    method, url,
    on(ev, fn) { listeners[ev] = fn; return req; },
    destroy() {},
  };
  setTimeout(() => { if (body) listeners.data?.(JSON.stringify(body)); listeners.end?.(); }, 0);
  return req;
}
const run = (handler, req) => new Promise((resolve) => { const res = fakeRes(); res.done = () => resolve(res); handler(req, res, () => resolve(res)); });

test('extractJson tolera bloques de código y texto alrededor', () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Claro: {"b":[1,2]} listo'), { b: [1, 2] });
  assert.throws(() => extractJson('sin json'));
});

test('parse descarta ids que no existen', () => {
  const out = TASKS.parse.clean({ ids: ['pollo', 'pizza', 'pollo', 'arroz'], desconocidos: ['pizza'] });
  assert.deepEqual(out.ids, ['pollo', 'arroz']);
});

test('la receta incluye exactamente las cantidades calculadas', () => {
  const { user } = TASKS.recipe.build({ slot: 'comida', dayType: 'entreno', items: [{ id: 'pollo', grams: 190, units: 19 }, { id: 'huevo', grams: 100, units: 2 }], totals: { k: 900, p: 60, c: 100, f: 25 } });
  assert.match(user, /Pechuga de pollo: 190 g en crudo/);
  assert.match(user, /Huevos: 100 g en crudo \(2 huevos\)/);
});

test('sin clave: status apagado y POST responde 503', async () => {
  const h = createAiHandler({});
  const st = await run(h, fakeReq('GET', '/status'));
  assert.equal(st.json().enabled, false);
  const r = await run(h, fakeReq('POST', '/', { task: 'parse', payload: { text: 'pollo' } }));
  assert.equal(r.statusCode, 503);
});

test('con clave: llama a la API con los headers correctos y limpia la respuesta', async () => {
  let sent;
  const fakeFetch = async (url, opts) => {
    sent = { url, opts, body: JSON.parse(opts.body) };
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"ids":["pollo","xyz"],"desconocidos":[]}' }] }) };
  };
  const h = createAiHandler({ ANTHROPIC_API_KEY: 'test-key', AI_MODEL: 'claude-haiku-5-5' }, fakeFetch);
  const r = await run(h, fakeReq('POST', '/', { task: 'parse', payload: { text: 'media pechuga' } }));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json().result.ids, ['pollo']);
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.opts.headers['x-api-key'], 'test-key');
  assert.equal(sent.opts.headers['anthropic-version'], '2023-06-01');
  assert.equal(sent.body.model, 'claude-haiku-5-5');
});

test('tarea desconocida responde 400', async () => {
  const h = createAiHandler({ ANTHROPIC_API_KEY: 'k' }, async () => { throw new Error('no debería llamar'); });
  const r = await run(h, fakeReq('POST', '/', { task: 'hackear', payload: {} }));
  assert.equal(r.statusCode, 400);
});

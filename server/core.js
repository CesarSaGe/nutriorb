import { TASKS } from './prompts.js';
import { extractJson } from './json.js';

/**
 * Lógica de la IA independiente del servidor: la usan el proxy local de Vite
 * (server/aiProxy.js) y la función de Netlify (netlify/functions/ai.mjs).
 */
export const MAX_BODY = 20_000;
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const GEMINI_URL = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

/**
 * Proveedor de IA:
 *  - Claude (de pago):  ANTHROPIC_API_KEY  (+ AI_MODEL opcional)
 *  - Gemini (gratis con límites): GEMINI_API_KEY (+ GEMINI_MODEL opcional)
 * Si hay las dos claves, AI_PROVIDER=gemini|anthropic decide; si no, usa la que exista.
 */
export function aiConfig(env = {}) {
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim() || '';
  const geminiKey = env.GEMINI_API_KEY?.trim() || '';
  const wanted = env.AI_PROVIDER?.trim().toLowerCase();
  let provider = wanted === 'gemini' || wanted === 'anthropic' ? wanted : anthropicKey ? 'anthropic' : geminiKey ? 'gemini' : 'none';
  if (provider === 'anthropic' && !anthropicKey && geminiKey) provider = 'gemini';
  if (provider === 'gemini' && !geminiKey && anthropicKey) provider = 'anthropic';
  const key = provider === 'gemini' ? geminiKey : provider === 'anthropic' ? anthropicKey : '';
  const model = provider === 'gemini'
    ? env.GEMINI_MODEL?.trim() || 'gemini-flash-latest'
    : env.AI_MODEL?.trim() || 'claude-haiku-5-5';
  return { provider: key ? provider : 'none', key, model, code: env.APP_PASSCODE?.trim() || '' };
}

/** Llama al proveedor y devuelve el texto de la respuesta. */
async function callModel(cfg, { system, user, maxTokens }, fetchImpl, signal) {
  if (cfg.provider === 'gemini') {
    const r = await fetchImpl(GEMINI_URL(cfg.model), {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        // Margen amplio: los modelos que «piensan» gastan tokens antes de responder.
        generationConfig: { maxOutputTokens: Math.max(maxTokens * 4, 2048), responseMimeType: 'application/json', temperature: 0.6 },
      }),
    });
    const data = await r.json();
    if (!r.ok) throw Object.assign(new Error(data?.error?.message || `Error de Gemini (${r.status})`), { upstream: r.status });
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('\n');
    if (!text) throw new Error('Gemini no devolvió texto (puede ser un límite del plan gratuito). Intenta en un minuto.');
    return text;
  }
  const r = await fetchImpl(ANTHROPIC_URL, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data?.error?.message || `Error de la API (${r.status})`), { upstream: r.status });
  return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
}

/** Comparación en tiempo constante para el código de acceso. */
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * @param {{method:string, path:string, bodyText?:string, code?:string}} req
 * @returns {Promise<{status:number, body:object}>}
 */
export async function handleAi({ method, path, bodyText = '', code = '' }, env, fetchImpl = globalThis.fetch) {
  const cfg = aiConfig(env);
  const codeOk = !cfg.code || safeEqual(String(code || ''), cfg.code);

  if (method === 'GET' && String(path).endsWith('/status')) {
    return { status: 200, body: { enabled: Boolean(cfg.key), provider: cfg.provider, model: cfg.model, needsCode: Boolean(cfg.code), codeOk } };
  }
  if (method !== 'POST') return { status: 405, body: { error: 'Método no permitido' } };
  if (!cfg.key) return { status: 503, body: { error: 'IA desactivada: falta GEMINI_API_KEY o ANTHROPIC_API_KEY (en .env o en las variables de entorno de Netlify).' } };
  if (!codeOk) return { status: 401, body: { error: 'Código de acceso incorrecto.', needsCode: true } };
  if (bodyText.length > MAX_BODY) return { status: 413, body: { error: 'Petición demasiado grande' } };

  let body;
  try { body = JSON.parse(bodyText || '{}'); } catch { return { status: 400, body: { error: 'JSON inválido' } }; }
  const task = TASKS[body?.task];
  if (!task) return { status: 400, body: { error: 'Tarea desconocida' } };

  const { system, user } = task.build(body.payload || {});
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const text = await callModel(cfg, { system, user, maxTokens: task.maxTokens }, fetchImpl, ctrl.signal);
    return { status: 200, body: { result: task.clean(extractJson(text)), provider: cfg.provider, model: cfg.model } };
  } catch (e) {
    return { status: 502, body: { error: e.name === 'AbortError' ? 'La IA tardó demasiado; intenta de nuevo.' : e.message } };
  } finally {
    clearTimeout(timer);
  }
}

import { TASKS } from './prompts.js';
import { extractJson } from './json.js';

/**
 * Lógica de la IA independiente del servidor: la usan el proxy local de Vite
 * (server/aiProxy.js) y la función de Netlify (netlify/functions/ai.mjs).
 */
export const MAX_BODY = 20_000;
const API_URL = 'https://api.anthropic.com/v1/messages';

export function aiConfig(env = {}) {
  return {
    key: env.ANTHROPIC_API_KEY?.trim() || '',
    model: env.AI_MODEL?.trim() || 'claude-haiku-5-5',
    code: env.APP_PASSCODE?.trim() || '',
  };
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
    return { status: 200, body: { enabled: Boolean(cfg.key), model: cfg.model, needsCode: Boolean(cfg.code), codeOk } };
  }
  if (method !== 'POST') return { status: 405, body: { error: 'Método no permitido' } };
  if (!cfg.key) return { status: 503, body: { error: 'IA desactivada: falta ANTHROPIC_API_KEY (en .env o en las variables de entorno de Netlify).' } };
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
    const r = await fetchImpl(API_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: cfg.model, max_tokens: task.maxTokens, system, messages: [{ role: 'user', content: user }] }),
    });
    const data = await r.json();
    if (!r.ok) return { status: 502, body: { error: data?.error?.message || `Error de la API (${r.status})` } };
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    return { status: 200, body: { result: task.clean(extractJson(text)), model: cfg.model } };
  } catch (e) {
    return { status: 502, body: { error: e.name === 'AbortError' ? 'La IA tardó demasiado; intenta de nuevo.' : e.message } };
  } finally {
    clearTimeout(timer);
  }
}

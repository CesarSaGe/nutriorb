/** Cliente de la IA: habla con /api/ai (proxy local de Vite o función de Netlify). */

const CODE_KEY = 'nutriorb:code';
let statusCache = null;

export function getCode() {
  try { return localStorage.getItem(CODE_KEY) || ''; } catch { return ''; }
}
export function setCode(code) {
  try { localStorage.setItem(CODE_KEY, code); } catch { /* ignorar */ }
  statusCache = null;
}

export async function aiStatus({ fresh = false } = {}) {
  if (statusCache && !fresh) return statusCache;
  try {
    const r = await fetch('/api/ai/status', { headers: { 'x-app-code': getCode() } });
    const ok = r.ok && (r.headers.get('content-type') || '').includes('json');
    statusCache = ok ? await r.json() : { enabled: false };
  } catch {
    statusCache = { enabled: false };
  }
  return statusCache;
}

async function call(task, payload) {
  let r;
  try {
    r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-code': getCode() },
      body: JSON.stringify({ task, payload }),
    });
  } catch {
    throw new Error('No hay conexión con el servidor.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data.error || 'La IA no respondió.');
    err.needsCode = r.status === 401;
    throw err;
  }
  return data.result;
}

export const aiParse = (text) => call('parse', { text });
export const aiRecipe = (payload) => call('recipe', payload);
export const aiCoach = (payload) => call('coach', payload);

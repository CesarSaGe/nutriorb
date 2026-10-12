import { handleAi, MAX_BODY } from './core.js';

/**
 * Plugin de Vite que expone /api/ai en tu servidor local (npm run dev / preview).
 * La clave ANTHROPIC_API_KEY vive en tu archivo .env y nunca llega al navegador.
 * En Netlify, lo mismo lo hace netlify/functions/ai.mjs.
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > MAX_BODY) { reject(new Error('Petición demasiado grande')); req.destroy(); }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export function createAiHandler(env, fetchImpl = globalThis.fetch) {
  return async function handler(req, res) {
    let bodyText = '';
    if (req.method === 'POST') {
      try { bodyText = await readBody(req); } catch (e) { bodyText = 'x'.repeat(MAX_BODY + 1); }
    }
    const { status, body } = await handleAi(
      { method: req.method, path: (req.url || '').split('?')[0], bodyText, code: req.headers?.['x-app-code'] },
      env,
      fetchImpl,
    );
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
}

export function aiProxyPlugin(env) {
  const handler = createAiHandler(env);
  // Ojo: el hook no debe devolver nada (Vite trataría lo devuelto como middleware posterior).
  const mount = (server) => { server.middlewares.use('/api/ai', handler); };
  return { name: 'nutriorb-ai-proxy', configureServer: mount, configurePreviewServer: mount };
}

import { handleAi } from '../../server/core.js';

/**
 * Función de Netlify: la misma IA que en local, pero en la nube.
 * Configura en Netlify → Site configuration → Environment variables:
 *   ANTHROPIC_API_KEY  (obligatoria)
 *   APP_PASSCODE       (muy recomendado: código que la app te pide para usar la IA)
 *   AI_MODEL           (opcional)
 */
export default async (req) => {
  const url = new URL(req.url);
  const bodyText = req.method === 'POST' ? await req.text() : '';
  const { status, body } = await handleAi(
    { method: req.method, path: url.pathname, bodyText, code: req.headers.get('x-app-code') || '' },
    process.env,
  );
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
};

export const config = { path: ['/api/ai', '/api/ai/status'] };

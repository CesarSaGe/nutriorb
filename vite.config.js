import { defineConfig, loadEnv } from 'vite';
import { aiProxyPlugin } from './server/aiProxy.js';

export default defineConfig(({ mode }) => {
  // Carga TODAS las variables de .env solo en el servidor (no se exponen al navegador).
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [aiProxyPlugin(env)],
    server: { host: 'localhost', port: 5173, open: true },
    preview: { host: 'localhost' },
    build: { chunkSizeWarningLimit: 900 },
  };
});

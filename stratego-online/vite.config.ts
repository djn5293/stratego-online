import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'
import 'dotenv/config';


// const targetURL = import.meta.env.VITE_BACKEND_HOST;
// const targetURL = env.VITE_BACKEND_HOST;

// https://vite.dev/config/
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');

  const targetURL = env.VITE_BACKEND_HOST;
  const maxAge = 24 * 60 * 60 * 1000;

  // console.log(process.cwd(), Object.keys(env).filter(k => k.startsWith('VITE_')));
  // console.log(targetURL);
  const proxy = {
    '/api': {
      target: targetURL,
      changeOrigin: true,
      secure: true,
      ws: true,
      rewrite: (path: string) => path.replace(/^\/api/, ''),
    },
  };
  return {
  plugins: [
    vue(),
    vueJsx(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { proxy,
    headers: {
      "strict-transport-security": `max-age=${maxAge}; includeSubDomains`,
      "x-content-type-options": "nosniff",
      "x-frame-options": "deny",
      "x-xss-protection": "1; mode=block",
      "content-security-policy": "script-src 'self' 'sha256-ljgfRyA+rQLdERYr90sJ9dRLkTYUnUIAHmR1dX6cvmQ='",
      "X-Frame-Options": "'DENY' 'SAMEORIGIN'",
    },
    host: '0.0.0.0',
    allowedHosts: true,
   },
  // `vite preview` serves the production build; it needs its own proxy config.
  preview: {
    proxy,
    host: '0.0.0.0',
    allowedHosts: true,
  },

}})

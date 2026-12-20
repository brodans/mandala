import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const runtimeEnv = (Reflect.get(globalThis, 'process') as { env?: Record<string, string | undefined> } | undefined)?.env;
const host = runtimeEnv?.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: host || false,
    port: 5173,
    strictPort: true,
    fs: {
      deny: ['**/fluxion/**', '**/keystore/**', '**/pairdrop/**', 'wifi.py'],
    },
    watch: {
      ignored: ['**/fluxion/**', '**/keystore/**', '**/pairdrop/**', '**/wifi.py'],
    },
    hmr: host ? { protocol: 'ws', host, port: 5174 } : undefined,
  },
  build: {
    target: 'es2021',
    minify: 'esbuild',
    sourcemap: false,
  },
});

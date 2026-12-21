import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const shared = fileURLToPath(new URL('../../shared', import.meta.url));

export default defineConfig({
  base: './',
  resolve: {
    alias: [{ find: /^adapter\/(.*)$/, replacement: resolve(root, 'channels/taptap/adapter/$1') }],
  },
  server: {
    port: 3010,
    strictPort: false,
    fs: { allow: [root, shared] },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
  },
});

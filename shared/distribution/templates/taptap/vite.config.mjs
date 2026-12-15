import { defineConfig } from 'vite';
import autoprefixer from 'autoprefixer';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import fs from 'node:fs';
import { taptapPlugins as defaultTapPlugins } from '../../../../shared/distribution/build/vite-channel-default.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const gameRoot = resolve(__dirname, '../..');

async function gameChannelHooks() {
  const hook = resolve(gameRoot, 'build/vite-channel.mjs');
  if (!fs.existsSync(hook)) return { plugins: [], alias: [] };
  // Windows 下 import() 必须用 file:// URL，直接传绝对路径会抛 ERR_UNSUPPORTED_ESM_URL_SCHEME。
  const mod = await import(pathToFileURL(hook).href);
  return {
    plugins: typeof mod.taptapPlugins === 'function' ? mod.taptapPlugins({ gameRoot, channelRoot: __dirname }) : [],
    alias: typeof mod.taptapAliases === 'function' ? mod.taptapAliases({ gameRoot, channelRoot: __dirname }) : [],
  };
}

const hooks = await gameChannelHooks();
const baseCtx = { gameRoot, channelRoot: __dirname };
const hookFile = resolve(gameRoot, 'build/vite-channel.mjs');
const plugins = fs.existsSync(hookFile) ? hooks.plugins : defaultTapPlugins(baseCtx);

export default defineConfig({
  base: './',
  publicDir: 'public',

  resolve: {
    alias: [
      { find: 'mta-apm-aig', replacement: resolve(__dirname, 'adapter/apm-stub.js') },
      // 业务 runtime/apm.js 里写死了 233 上报域名；渠道包整模块换成空实现。
      { find: /^\.\/runtime\/apm\.js$/, replacement: resolve(__dirname, 'adapter/apm.js') },
      { find: './game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
      { find: './config/game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
      { find: '../config/game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
      ...hooks.alias,
    ],
  },

  define: {
    __PM_BUILD_ID__: JSON.stringify(`taptap-${Date.now()}`),
    __PM_SELF_TEST_ENABLED__: JSON.stringify(false),
  },

  plugins,

  css: {
    postcss: {
      plugins: [
        autoprefixer({ overrideBrowserslist: ['chrome >= 80', 'ios >= 12'] }),
      ],
    },
  },

  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
    minify: 'esbuild',
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
      // 小 json 内联成 data: URL 会被渠道预览域 CSP 拦 fetch，统一产出真实文件。
      assetsInlineLimit: 0,
  },
});
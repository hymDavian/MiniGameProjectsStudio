import { defineConfig } from 'vite';
import autoprefixer from 'autoprefixer';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import fs from 'node:fs';
import { hupuPlugins as defaultHupuPlugins } from '../../../../../shared/distribution/build/vite-channel-default.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const gameRoot = resolve(__dirname, '../../../');

async function gameChannelHooks() {
  const hook = resolve(gameRoot, 'build/vite-channel.mjs');
  if (!fs.existsSync(hook)) return { plugins: [], alias: [] };
  // Windows 下 import() 必须用 file:// URL，直接传绝对路径会抛 ERR_UNSUPPORTED_ESM_URL_SCHEME。
  const mod = await import(pathToFileURL(hook).href);
  return {
    plugins: typeof mod.hupuPlugins === 'function' ? mod.hupuPlugins({ gameRoot, channelRoot: __dirname }) : [],
    alias: typeof mod.hupuAliases === 'function' ? mod.hupuAliases({ gameRoot, channelRoot: __dirname }) : [],
  };
}

const hooks = await gameChannelHooks();
const baseCtx = { gameRoot, channelRoot: __dirname };

const hookFile = resolve(gameRoot, 'build/vite-channel.mjs');

export default defineConfig(({ mode }) => {
  const compact = mode === 'compact';
  const plugins = fs.existsSync(hookFile) ? hooks.plugins : defaultHupuPlugins(baseCtx);
  return {
    base: './',
    publicDir: compact ? 'public-compact' : 'public',

    resolve: {
      alias: [
        { find: 'mta-apm-aig', replacement: resolve(__dirname, 'adapter/apm-stub.js') },
        { find: /^\.\/runtime\/apm\.js$/, replacement: resolve(__dirname, 'adapter/apm.js') },
        { find: /^\.\/apm\.js$/, replacement: resolve(__dirname, 'adapter/apm.js') },
        { find: /^\.\.\/services\/giftCodeService\.js$/, replacement: resolve(__dirname, 'adapter/gift-code-stub.js') },
        { find: /^\.\.\/\.\.\/services\/giftCodeService\.js$/, replacement: resolve(__dirname, 'adapter/gift-code-stub.js') },
        { find: './game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
        { find: './config/game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
        { find: '../config/game.js', replacement: resolve(__dirname, 'adapter/game-config.js') },
        ...hooks.alias,
      ],
    },

    define: {
      __PM_BUILD_ID__: JSON.stringify(`hupu-${compact ? 'compact-' : ''}${Date.now()}`),
      __PM_SELF_TEST_ENABLED__: JSON.stringify(false),
      __PM_HUPU_COMPACT__: JSON.stringify(compact),
    },

    plugins,

    css: {
      postcss: {
        plugins: [
          autoprefixer({ overrideBrowserslist: ['chrome >= 80', 'ios >= 14'] }),
        ],
      },
    },

    build: {
      outDir: 'h5',
      assetsDir: 'assets',
      emptyOutDir: true,
      target: 'es2018',
      minify: 'esbuild',
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      // 小 json（如 src/runtime/project-meta.json）被内联成 data: URL 后，预览域 CSP 会拦 fetch；
      // 渠道包统一产出真实文件。
      assetsInlineLimit: 0,
    },
  };
});
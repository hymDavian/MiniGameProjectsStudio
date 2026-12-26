/**
 * 需要构建时使用 `pnpm run build`；官方 JS 源码预览不运行本配置。
 * 对外包请使用 `pnpm run build:release`（见 vite.config.release.js）。
 */
import { defineConfig } from "vite";
import legacy from "@vitejs/plugin-legacy";
import autoprefixer from "autoprefixer";
import { gameApmReleasePlugin } from "mta-apm-aig/plugins/vite";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sceneDocumentsPlugin } from "./build/scene-documents.mjs";
import { rigBindingsDevSavePlugin } from "./build/rig-bindings-dev-save.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    // 场景 JSON 只在运行时 fetch，必须显式 emit；否则 dist 预览/无宿主环境无法进入战役与演练。
    sceneDocumentsPlugin({ gameRoot: ROOT }),
    rigBindingsDevSavePlugin(ROOT),
    gameApmReleasePlugin(),
    legacy({
      targets: ["chrome >= 60"],
      polyfills: false,
      externalSystemJS: true,
    }),
  ],
  define: {
    __PM_BUILD_ID__: JSON.stringify(String(Date.now())),
    __PM_SELF_TEST_ENABLED__: JSON.stringify(true),
  },
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    target: "es2020",
    cssTarget: "chrome60",
    // The boot loader fetches configuration from the same origin in the Browser Worker.
    assetsInlineLimit: (file) => file.endsWith(".json") ? false : undefined,
    minify: true,
    rollupOptions: {
      input: {
        main: "./index.html",
      },
    },
  },
  css: {
    postcss: {
      plugins: [
        autoprefixer({
          overrideBrowserslist: ["chrome >= 60", "ios >= 12"],
        }),
      ],
    },
  },
  server: {
    port: 3000,
    open: false,
  },
});

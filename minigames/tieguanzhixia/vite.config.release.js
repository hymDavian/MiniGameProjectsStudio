/**
 * 对外发布构建：乐园上架、分享链接、导出 zip 等须使用 `pnpm run build:release`。
 * 含 @vitejs/plugin-legacy 与 IE11 兼容 postcss。
 *
 * externalSystemJS:true → 入口依赖全局 System；须由 index.html 加载本地
 * `./vendor/system.min.js`（public/vendor 会拷进 dist）。平台 release 收尾也会再兜底注入。
 * 禁止指望 CDN / wstatic 单独提供 System（乐园弱网会纯色屏）。
 */
import { defineConfig } from "vite";
import legacy from "@vitejs/plugin-legacy";
import postcssPresetEnv from "postcss-preset-env";
import autoprefixer from "autoprefixer";
import { gameApmReleasePlugin } from "mta-apm-aig/plugins/vite";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sceneDocumentsPlugin } from "./build/scene-documents.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  define: {
    __PM_BUILD_ID__: JSON.stringify(String(Date.now())),
    __PM_SELF_TEST_ENABLED__: JSON.stringify(false),
  },
  plugins: [
    // 场景 JSON 只在运行时 fetch，必须显式 emit；release 包同样需要（见 build/scene-documents.mjs）。
    sceneDocumentsPlugin({ gameRoot: ROOT }),
    gameApmReleasePlugin(),
    legacy({
      targets: ["ie >= 11", "chrome >= 60"],
      renderModernChunks: false,
      polyfills: false,
      externalSystemJS: true,
    }),
  ],
  build: {
    outDir: "dist",
    assetsDir: "assets",
    // The boot loader fetches configuration from the same origin in the Browser Worker.
    assetsInlineLimit: (file) => file.endsWith(".json") ? false : undefined,
    chunkSizeWarningLimit: 1200,
    cssMinify: "esbuild",
    // 保留变量混淆和去空白，跳过耗时的 Terser compress 优化。
    terserOptions: { compress: false },
    rollupOptions: {
      input: {
        main: "./index.html",
      },
    },
  },
  css: {
    postcss: {
      plugins: [
        postcssPresetEnv({
          stage: 0,
          features: {
            "nesting-rules": true,
            // JS 会在运行时更新缩放、主题等变量；保留 var()，静态值仅作旧内核兜底。
            "custom-properties": { preserve: true },
            "logical-properties-and-values": true,
          },
          browsers: ["ie >= 11", "chrome >= 60"],
        }),
        autoprefixer({
          overrideBrowserslist: ["ie >= 11", "chrome >= 60"],
        }),
      ],
    },
  },
  server: {
    port: 3000,
    open: false,
  },
});

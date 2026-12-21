/**
 * 需要构建时使用 `pnpm run build`；官方 JS 源码预览不运行本配置。
 * 对外包请使用 `pnpm run build:release`（见 vite.config.release.js）。
 */
import { defineConfig } from "vite";
import legacy from "@vitejs/plugin-legacy";
import autoprefixer from "autoprefixer";
import { gameApmReleasePlugin } from "mta-apm-aig/plugins/vite";

export default defineConfig({
  plugins: [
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
        rules: "./tests/index.html",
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

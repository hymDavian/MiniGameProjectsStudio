/**
 * 需要构建时使用 `pnpm run build`；官方 JS 源码预览不运行本配置。
 * 对外包请使用 `pnpm run build:release`（见 vite.config.release.js）。
 */
import { defineConfig } from "vite";
import autoprefixer from "autoprefixer";
import { gameApmReleasePlugin } from "mta-apm-aig/plugins/vite";

export default defineConfig({
  plugins: [gameApmReleasePlugin()],
  define: {
    __PM_BUILD_ID__: JSON.stringify(String(Date.now())),
    __PM_SELF_TEST_ENABLED__: JSON.stringify(true),
  },
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    target: "es2020",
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
          overrideBrowserslist: ["chrome >= 80", "ios >= 12"],
        }),
      ],
    },
  },
  server: {
    port: 3000,
    open: false,
  },
});

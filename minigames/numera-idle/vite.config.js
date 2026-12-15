import { defineConfig } from "vite";
import autoprefixer from "autoprefixer";

export default defineConfig({
  base: "./",
  define: {
    __PM_BUILD_ID__: JSON.stringify(String(Date.now())),
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    target: "es2020",
    minify: true,
    rollupOptions: {
      input: { main: "./index.html" },
    },
  },
  css: {
    postcss: {
      plugins: [
        autoprefixer({ overrideBrowserslist: ["chrome >= 80", "ios >= 12"] }),
      ],
    },
  },
  server: { port: 3001, open: false },
});

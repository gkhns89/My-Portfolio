import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Animasyonda expression yok: eval içermeyen, yarı boyutlu SVG oynatıcısı yeterli
      "lottie-web": "lottie-web/build/player/lottie_light",
      // package.json'daki "browser" alanı UMD derlemesini gösteriyor; lazy import'ta
      // default export nesne olarak geliyor (React #306). ESM derlemesini kullan.
      "lottie-react": "lottie-react/build/index.es.js",
    },
  },
  server: {
    port: 3000,
    open: true,
  },
  build: {
    // CRA ile aynı çıktı klasörü — deploy düzeni değişmesin
    outDir: "build",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.js",
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";

// PHP API sunucuda bu şemalarla doğrular; tek kaynak src altındaki dosyalar
const API_FILES = {
  "api/content.schema.json": "src/content/content.schema.json",
  "api/quote.schema.json": "src/quotes/quote.schema.json",
  "api/quote-settings.schema.json": "src/quotes/quote-settings.schema.json",
  "api/quote-defaults.json": "src/quotes/quote-defaults.json",
  "api/post.schema.json": "src/blog/post.schema.json",
};
const emitContentSchema = () => ({
  name: "emit-api-schemas",
  generateBundle() {
    for (const [fileName, src] of Object.entries(API_FILES)) {
      this.emitFile({ type: "asset", fileName, source: readFileSync(src, "utf8") });
    }
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), emitContentSchema()],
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
    // Yerelde PHP API: `npm run api` (php -S 127.0.0.1:8000)
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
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

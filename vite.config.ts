import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

/** `base: "./"` solo en build empaquetado (file://). En Vercel usar `/` evita 404 de assets al recargar en /pos, /billing, etc. */
export default defineConfig(({ mode }) => ({
  base: mode === "electron" ? "./" : "/",
  plugins: [react()],
  assetsInclude: ["**/*.wasm"],
  optimizeDeps: {
    exclude: ["sql.js"]
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src")
    }
  }
}));

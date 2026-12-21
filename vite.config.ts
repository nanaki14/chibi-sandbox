import stylex from "@stylexjs/unplugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [stylex({ devMode: "full" }), react()],
  // chibi-runtime resolves its .wasm via `new URL(..., import.meta.url)` and dynamic imports.
  // Pre-bundling would move the JS away from dist/, so keep it out of the dep optimizer.
  optimizeDeps: { exclude: ["chibi-runtime"] },
  worker: { format: "es" },
});

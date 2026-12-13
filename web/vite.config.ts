import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1000 },
  server: {
    // Local evaluator: python -m robotics.http_api
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
  test: {
    environment: "node",
  },
});

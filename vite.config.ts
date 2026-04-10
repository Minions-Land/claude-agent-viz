import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  root: "src/web",
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:7890",
      "/ws": {
        target: "ws://localhost:7890",
        ws: true,
      },
    },
  },
  build: {
    outDir: "../../dist/web",
  },
});

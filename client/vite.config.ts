/// <reference types="vitest" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * The MERN client: the original HealthTrack's TypeScript React front end, served
 * by the Express API in production and proxied to it in development.
 *
 * The proxy points at the Express server (port 8080 here, not the Python
 * project's 8000), so `npm run dev:client` talks to the MERN API on the same
 * paths the Python app used.
 */
const api = process.env.VITE_API_PROXY || "http://127.0.0.1:8080";

export default defineConfig({
  base: "/",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { port: 5173, strictPort: true, host: "127.0.0.1", proxy: { "/api": api, "/docs": api, "/redoc": api, "/openapi.json": api } },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test/setup.ts"], css: false },
});

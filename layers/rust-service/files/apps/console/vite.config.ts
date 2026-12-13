import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The daemon serves the built page (`run --web apps/console/dist`) and the
// API on one origin. In development Vite serves the page and forwards /api
// to a daemon on its default address, so the page never names a host.
export default defineConfig({
  plugins: [tailwindcss(), viteReact()],
  server: { proxy: { "/api": "http://127.0.0.1:8090" } },
});

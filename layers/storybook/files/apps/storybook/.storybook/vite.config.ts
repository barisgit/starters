import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Only React and Tailwind: stories render packages/ui alone, without the web
// app's TanStack Start, Convex or routing.
export default defineConfig({
  plugins: [viteReact(), tailwindcss()],
});

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// The server reads its environment from the process (packages/api/src/env.ts):
// `bun run dev` loads .env.local from the repository root, and deployed hosts
// set the variables. No variable reaches the browser bundle.
export default defineConfig({
  plugins: [
    tailwindcss(),
    tanstackStart(),
    // Nitro packages the server for its host: a Node server in .output by
    // default, or the preset NITRO_PRESET names. The compatibility date is
    // pinned to keep builds reproducible; raise it deliberately when
    // upgrading Nitro.
    nitro({ compatibilityDate: "2026-10-11" }),
    viteReact(),
  ],
});

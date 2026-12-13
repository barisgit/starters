import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// The server reads its environment from the process (packages/api/src/env.ts):
// `bun run dev` loads .env.local from the repository root, and deployed hosts
// set the variables. No variable reaches the browser bundle.
export default defineConfig(({ command }) => ({
  // The build bundles every server dependency in one pass, React included.
  // Left external, React is imported by the ESM code but `require`d at run
  // time by CommonJS code bundled from packages the app does not list (Base
  // UI's use-sync-external-store), which loads a second React and fails every
  // signed-in render with "Invalid hook call".
  environments:
    command === "build" ? { ssr: { resolve: { noExternal: true } } } : {},
  plugins: [
    tailwindcss(),
    tanstackStart(),
    // Nitro packages the server for its host: a Bun server in .output
    // (`bun .output/server/index.mjs`), or the preset NITRO_PRESET names or
    // Nitro detects on a hosting provider. The compatibility date is pinned
    // to keep builds reproducible; raise it deliberately when upgrading Nitro.
    nitro({ compatibilityDate: "2026-10-11", defaultPreset: "bun" }),
    viteReact(),
  ],
}));

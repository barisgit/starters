import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // `convex dev` writes the local deployment's URLs to packages/backend/.env.local.
  // Reading env from there means local development needs no second env file.
  // In deployed builds the same names come from the process environment.
  envDir: "../../packages/backend",
  envPrefix: ["CONVEX_URL", "CONVEX_SITE_URL"],
  // The Better Auth component ships untranspiled code that must be bundled for SSR.
  ssr: { noExternal: ["@convex-dev/better-auth"] },
  // Modules Vite's dependency scan misses because TanStack Start's client
  // entry and the auth client import them late. Without this the first page
  // load after a cache reset fails until Vite re-optimizes and reloads, which
  // breaks the first journey of a fresh checkout. Update it when Vite logs
  // "new dependencies optimized" after an upgrade.
  optimizeDeps: {
    include: [
      "@better-auth/core/db",
      "@better-auth/core/env",
      "@better-auth/core/error",
      "@better-auth/core/utils/db",
      "@better-auth/core/utils/json",
      "@better-auth/core/utils/string",
      "@better-auth/core/utils/url",
      "@better-auth/utils/base64",
      "@better-auth/utils/binary",
      "@better-auth/utils/hmac",
      "@better-fetch/fetch",
      "@noble/hashes/hkdf.js",
      "@noble/hashes/sha2.js",
      "@tanstack/router-core",
      "@tanstack/router-core/isServer",
      "@tanstack/router-core/ssr/client",
      "better-call",
      "defu",
      "jose",
      "nanostores",
      "seroval",
    ],
  },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    // Nitro packages the server for its host: the Vercel preset when Vercel
    // builds (VERCEL=1) or NITRO_PRESET=vercel, else a Node server in
    // .output. The compatibility date is pinned to keep builds reproducible;
    // raise it deliberately when upgrading Nitro.
    nitro({ compatibilityDate: "2026-10-11" }),
    viteReact(),
  ],
});

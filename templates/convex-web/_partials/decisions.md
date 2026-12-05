## Stack

- **Turborepo monorepo**: thin apps (`web`, `e2e`) beside packages by
  responsibility (`backend`, `domain`, `ui`). Turbo's `transit` task reruns a
  package's typecheck and tests when a workspace it imports changes.
- **Convex** for data, functions and realtime queries, read in React through
  `@convex-dev/react-query` with SSR.
- **Better Auth** through `@convex-dev/better-auth`, email and password.
  Email verification is off because no mail sender is configured; turn on
  `requireEmailVerification` with a sender before real users sign up. The web
  app proxies `/api/auth/*` to Convex so the session cookie is first-party,
  and `apps/web/src/auth/session.ts` keeps live queries from briefly running
  signed out on page load.
- **Generated code is committed.** `convex codegen` needs a deployment once a
  component is installed, so `convex/_generated` (and the route tree) are
  committed and `check` runs offline. CI regenerates them against an
  anonymous local deployment and fails on a diff.
- **Local backend without an account.** `bun run setup` runs the Convex CLI
  with `CONVEX_AGENT_MODE=anonymous`; each checkout has its own deployment and
  data, and the CLI picks free ports when another is running.
- **Playwright + axe** journeys run against the local stack, not mocks, and
  fail on WCAG A/AA violations.
- **Vercel** hosts the web app; Nitro's compatibility date is pinned in
  `apps/web/vite.config.ts`.

<!-- include: decisions-i18n.md -->

<!-- include: decisions-storybook.md -->

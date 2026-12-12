A web app on TanStack Start and Convex, with email and password sign-in.

## Run it

Needs Bun (the version in package.json `packageManager`). No Convex account:
the backend runs locally from the Convex CLI, with its data in
`packages/backend/.convex`.

```sh
bun run setup   # once per checkout; safe to rerun
bun run dev     # http://localhost:3000
```

Create an account on the sign-in page, then add items. The browser journey
(`bun run test:e2e`) does the same with axe accessibility checks, including a
failed row action and retry. It starts its own stack: stop any app on :3000
first, even this checkout's `bun run dev`, so it cannot test another checkout.

## Brand

The look is set in one file, `packages/ui/src/styles.css`: change
`--brand-hue` (0-360) and `--brand-chroma` to move the accent and the tinted
neutrals, in light and dark, and `--font-sans`/`--font-mono` (with their
Fontsource imports) to change the type. Replace the letter mark in
`apps/web/src/shell/Brand.tsx` with the product's logo.

<!-- include: readme-selfhost.md -->

<!-- include: readme-i18n.md -->

<!-- include: readme-storybook.md -->

## Deploy

The web app deploys to Vercel with the root directory `apps/web`
(`apps/web/vercel.json`); the build deploys the Convex functions first
(`bun run build:vercel`). On Vercel set `CONVEX_DEPLOY_KEY` (from the Convex
dashboard) and `CONVEX_SITE_URL` (the deployment's `.convex.site` URL). On the
Convex deployment set `SITE_URL` (the web app's origin) and
`BETTER_AUTH_SECRET` (`openssl rand -base64 32`) with `bunx convex env set`,
run from `packages/backend`. Email verification is off because no mail
sender is configured; add one and turn on `requireEmailVerification` in
`packages/backend/convex/auth.ts` before real users sign up.

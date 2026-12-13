import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import authConfig from "./auth.config";
import { backendEnv } from "./env";

export const authComponent = createClient<DataModel>(components.betterAuth);

/**
 * Better Auth on the Convex deployment: email and password accounts, with
 * sessions that the convex plugin turns into tokens Convex accepts. Add
 * providers or plugins here; the web app's auth client mirrors client plugins.
 */
export const createAuth = (ctx: GenericCtx<DataModel>) => {
  const env = backendEnv();
  return betterAuth({
    baseURL: env.SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: authComponent.adapter(ctx),
    // No email delivery is configured, so addresses are not verified. Add a
    // mail sender and requireEmailVerification before real users sign up.
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    plugins: [convex({ authConfig })],
  });
};

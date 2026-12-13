import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignInPage } from "../auth/SignInPage";

export const Route = createFileRoute("/sign-in")({
  beforeLoad: ({ context }) => {
    if (context.isAuthenticated) throw redirect({ to: "/" });
  },
  staticData: { column: "narrow" },
  head: () => ({ meta: [{ title: "Sign in - __PROJECT__" }] }),
  component: SignInPage,
});

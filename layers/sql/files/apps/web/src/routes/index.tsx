import { createFileRoute, redirect } from "@tanstack/react-router";
import { ItemsPage } from "../items/ItemsPage";

export const Route = createFileRoute("/")({
  beforeLoad: ({ context }) => {
    if (!context.isAuthenticated) throw redirect({ to: "/sign-in" });
  },
  head: () => ({ meta: [{ title: "Items - __PROJECT__" }] }),
  component: ItemsPage,
});

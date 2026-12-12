import { Button } from "@__PROJECT__/ui";
import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { signOut } from "../auth/auth-client";
import type { Viewer } from "../auth/session";
import { Brand } from "./Brand";

/** Every screen's frame: the header with the product and the viewer, over the content column. */
export function AppShell({
  viewer,
  children,
}: {
  viewer: Viewer | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-line border-b bg-surface">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4 sm:px-6">
          <Brand />
          {viewer !== null && (
            <div className="ml-auto flex min-w-0 items-center gap-1">
              {viewer.email !== null && (
                <span className="hidden truncate px-2 text-fg-subtle text-sm sm:block">
                  {viewer.email}
                </span>
              )}
              <Button variant="quiet" size="sm" onClick={() => void signOut()}>
                <LogOut aria-hidden="true" />
                Sign out
              </Button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {children}
      </main>
    </div>
  );
}

import { cn, Notice } from "@__PROJECT__/ui";
import { useMatches } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { signOut } from "../auth/auth-client";
import type { Viewer } from "../auth/session";
import { Account } from "./Account";
import { Brand } from "./Brand";
import { LocaleMenu } from "./LocaleMenu";

/** Every screen's frame: the header with the product, the language and the viewer, over the content column. */
export function AppShell({
  viewer,
  children,
}: {
  viewer: Viewer | null;
  children: ReactNode;
}) {
  // The header shares the content's column, so both edges line up.
  const narrow = useMatches({
    select: (matches) => matches.some((m) => m.staticData.column === "narrow"),
  });
  const { t } = useTranslation();
  const [signOutFailed, setSignOutFailed] = useState(false);
  const column = cn(
    "mx-auto w-full px-4 sm:px-6",
    narrow ? "max-w-md" : "max-w-3xl",
  );
  async function onSignOut() {
    setSignOutFailed(false);
    setSignOutFailed(!(await signOut()));
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-line border-b bg-surface">
        <div className={cn(column, "flex h-14 items-center gap-3")}>
          <Brand />
          {/* The negative margin lines the last button's label up with the column edge. */}
          <div className="-mr-2.5 ml-auto flex min-w-0 items-center gap-1">
            <LocaleMenu />
            {viewer !== null && (
              <Account
                email={viewer.email}
                onSignOut={() => void onSignOut()}
              />
            )}
          </div>
        </div>
      </header>
      <main className={cn(column, "flex-1 py-8 sm:py-12")}>
        {signOutFailed && (
          <Notice tone="bad" role="alert" className="mb-6">
            {t("shell.signOutFailed")}
          </Notice>
        )}
        {children}
      </main>
    </div>
  );
}

import type { ReactNode } from "react";
import { LocaleSwitcher } from "./LocaleSwitcher";

/**
 * The frame of every page: the locale switcher, then a title row with
 * optional actions over the content.
 */
export function Page({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-10">
      <div className="flex justify-end">
        <LocaleSwitcher />
      </div>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-semibold text-xl">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}

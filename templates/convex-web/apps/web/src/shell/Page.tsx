import type { ReactNode } from "react";

/** A screen in the shell's content column: its title, optional actions, then the content. */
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
    <div className="flex flex-col gap-6">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h1 className="font-semibold text-2xl tracking-tight">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  );
}

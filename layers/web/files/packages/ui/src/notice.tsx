// The notice: a message inside the page (a warning, an error or a
// confirmation) in the toasts' look, with optional next-step actions.
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { StatusMark } from "./icons";

const tones = {
  info: { box: "border-line", mark: "info", ink: "text-ink-3" },
  ok: { box: "border-ok-line", mark: "ok", ink: "text-ok" },
  warn: { box: "border-warn-line", mark: "alert", ink: "text-warn" },
  bad: { box: "border-bad-line", mark: "alert", ink: "text-bad" },
} as const;

/**
 * A message in the page. Pass `role="alert"` for an error that appears
 * after an action, `role="status"` for a confirmation.
 */
export function Notice({
  tone = "info",
  title,
  actions,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  tone?: keyof typeof tones;
  title?: ReactNode;
  /** Buttons or links for the next step, shown under the text. */
  actions?: ReactNode;
}) {
  const { box, mark, ink } = tones[tone];
  return (
    <div
      data-slot="notice"
      className={cn(
        "flex gap-2.5 rounded-sm border bg-surface px-3.5 py-3 text-ink",
        box,
        className,
      )}
      {...props}
    >
      <StatusMark kind={mark} className={cn("mt-px", ink)} />
      <div className="flex min-w-0 flex-col gap-1">
        {title !== undefined && <p className="font-[650]">{title}</p>}
        {children}
        {actions !== undefined && (
          <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}

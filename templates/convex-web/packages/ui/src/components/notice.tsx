import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/cn";

const tones = {
  info: {
    box: "border-line bg-surface-muted",
    icon: Info,
    iconClass: "text-fg-subtle",
  },
  ok: {
    box: "border-ok/30 bg-ok-soft",
    icon: CircleCheck,
    iconClass: "text-ok",
  },
  warn: {
    box: "border-warn/30 bg-warn-soft",
    icon: TriangleAlert,
    iconClass: "text-warn",
  },
  danger: {
    box: "border-danger/30 bg-danger-soft",
    icon: CircleAlert,
    iconClass: "text-danger",
  },
} as const;

type NoticeProps = Omit<ComponentProps<"div">, "title"> & {
  tone?: keyof typeof tones;
  title?: ReactNode;
  /** Buttons or links for the next step, shown under the text. */
  actions?: ReactNode;
};

/**
 * A message inside the page: a warning, an error or a confirmation. Pass
 * `role="alert"` for an error that appears after an action, `role="status"`
 * for a confirmation.
 */
export function Notice({
  tone = "info",
  title,
  actions,
  className,
  children,
  ...props
}: NoticeProps) {
  const { box, icon: Icon, iconClass } = tones[tone];
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg border px-3.5 py-3 text-fg",
        box,
        className,
      )}
      {...props}
    >
      <Icon
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", iconClass)}
      />
      <div className="flex min-w-0 flex-col gap-1">
        {title !== undefined && <p className="font-medium">{title}</p>}
        {children}
        {actions !== undefined && (
          <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}

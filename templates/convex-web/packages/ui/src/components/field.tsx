import { CircleAlert } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cn } from "../lib/cn";

/** Props a Field hands to its control so the label, help and error are associated. */
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
};

type FieldProps = {
  label: ReactNode;
  /** Shown under the control and announced with it. Off unless a user would otherwise fail. */
  help?: ReactNode;
  /** Shown under the control, announced with it, and marks the control invalid. */
  error?: ReactNode;
  className?: string;
  /** Renders the control, spreading the props it is given onto it. */
  children: (control: FieldControlProps) => ReactNode;
};

/** A label, a control, optional help and an error message, wired together for assistive tech. */
export function Field({ label, help, error, className, children }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [
    help === undefined ? null : helpId,
    error === undefined ? null : errorId,
  ]
    .filter((part) => part !== null)
    .join(" ");
  const control: FieldControlProps = {
    id,
    ...(describedBy === "" ? {} : { "aria-describedby": describedBy }),
    ...(error === undefined ? {} : { "aria-invalid": true }),
  };
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="font-medium text-fg text-sm">
        {label}
      </label>
      {children(control)}
      {help !== undefined && (
        <p id={helpId} className="text-fg-subtle text-sm">
          {help}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} className="flex gap-1.5 text-danger text-sm">
          <CircleAlert
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />
          {error}
        </p>
      )}
    </div>
  );
}

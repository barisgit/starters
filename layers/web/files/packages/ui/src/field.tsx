// The field: a label, one control, optional help and an error, wired
// together for assistive tech by Base UI's Field.
import { Field as FieldPrimitive } from "@base-ui/react/field";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { StatusMark } from "./icons";

/**
 * A labelled control: put one Input (or another Base UI control) inside.
 * Help and error are announced with the control; an error also marks it
 * invalid. Help is off unless a user would otherwise fail.
 */
export function Field({
  label,
  help,
  error,
  className,
  children,
}: {
  label: ReactNode;
  help?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <FieldPrimitive.Root
      data-slot="field"
      invalid={error !== undefined}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <FieldPrimitive.Label className="font-[550] text-ink text-sm leading-[1.125rem]">
        {label}
      </FieldPrimitive.Label>
      {children}
      {help !== undefined && (
        <FieldPrimitive.Description className="text-ink-3 text-sm">
          {help}
        </FieldPrimitive.Description>
      )}
      {error !== undefined && (
        <FieldPrimitive.Error match className="flex gap-1.5 text-bad text-sm">
          <StatusMark kind="alert" className="mt-px size-3.5" />
          {error}
        </FieldPrimitive.Error>
      )}
    </FieldPrimitive.Root>
  );
}

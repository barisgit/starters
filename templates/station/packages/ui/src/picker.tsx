// The picker: a field-like trigger opening a list of options. It replaces a
// native select, which the theme cannot style.
import { useState } from "react";
import { cn } from "./cn";
import { Chevron } from "./icons";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { RadioCard, RadioGroup } from "./radio-group";

export interface PickerOption {
  value: string;
  label: string;
}

/** A field-like trigger opening a list (or grid) of choices; a pick applies at once and closes it. */
export function Picker({
  label,
  value,
  options,
  onPick,
  columns = 1,
  mono = false,
  disabled = false,
}: {
  label: string;
  value: string | null;
  options: PickerOption[];
  onPick: (value: string) => void;
  columns?: number;
  mono?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label={`${label}: ${current?.label ?? "not chosen"}`}
        className={cn(
          "flex h-8 min-w-38 items-center justify-between gap-2.5 rounded-sm border border-control-line bg-surface px-2.5 text-left text-md text-ink",
          "hover:not-disabled:bg-surface-hover data-popup-open:border-accent",
          "disabled:border-line disabled:text-ink-3",
          mono && "font-mono text-code tabular-nums",
        )}
      >
        <span className={current ? undefined : "font-sans text-ink-3"}>
          {current?.label ?? "Choose"}
        </span>
        <Chevron dir="down" className="text-ink-3" />
      </PopoverTrigger>
      <PopoverContent aria-label={label}>
        <RadioGroup<string | null>
          value={value}
          onValueChange={(v) => {
            if (v === null) return;
            setOpen(false);
            onPick(v);
          }}
          aria-label={label}
          className="max-h-75 min-w-55 overflow-auto"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {options.map((o) => (
            <RadioCard<string | null>
              key={o.value}
              value={o.value}
              className="grid-cols-[auto_1fr] px-2.5 py-1.5"
            >
              <span className={cn("font-[550]", mono && "mono")}>
                {o.label}
              </span>
            </RadioCard>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}

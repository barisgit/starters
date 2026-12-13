import { Link } from "@tanstack/react-router";

const name = "__PROJECT__";

/**
 * The product's mark and name, linking home. The mark is a placeholder
 * drawn from the accent and the name's first letter: replace it with the
 * product's logo.
 */
export function Brand() {
  return (
    <Link
      to="/"
      className="-mx-1.5 flex min-w-0 items-center pointer-coarse:min-h-11 gap-2.5 rounded-sm px-1.5 py-1 font-semibold text-ink text-md tracking-tight"
    >
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-sm bg-accent font-bold text-accent-ink text-sm"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="truncate">{name}</span>
    </Link>
  );
}

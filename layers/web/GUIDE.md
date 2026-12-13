# Base UI kit: one theme, one component set, every web page

`packages/ui` (`@__PROJECT__/ui`) is the only source of controls, tokens and fonts for every web page in the project. It wraps `@base-ui/react` parts in the project's look; screens compose these components and token utilities and never style a control from scratch.

## Layout

```text
packages/ui/
  package.json        one export map: "." (src/index.ts) and "./styles.css"
  src/index.ts        the public API; anything not exported here is internal
  src/styles.css      the theme: brand, light/dark tokens, type, radius, base rules, utilities (panel, mono, stripes)
  src/cn.ts           class joiner; tailwind-merge taught the theme's token names
  src/icons.tsx       internal inline SVGs (chevron, cross, check, status marks, spinner)
  src/button.tsx      Button: primary | secondary | quiet | danger, sm | md, loading, render as link
  src/badge.tsx       Badge: neutral | accent | ok | warn | bad
  src/field.tsx       Field: label, one control, help, error (Base UI Field)
  src/input.tsx       Input: single-line text (Base UI Input; joins the Field)
  src/menu.tsx        Menu, MenuTrigger, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem
  src/notice.tsx      Notice: in-page message, info | ok | warn | bad, optional actions
  src/popover.tsx     Popover, PopoverTrigger, PopoverContent (focus-trapping)
  src/picker.tsx      Picker: select replacement built on Popover + RadioGroup
  src/radio-group.tsx RadioGroup, RadioCard (whole-card options)
  src/progress.tsx    Progress: known fraction or moving stripes
  src/toast.tsx       createToasts, showError, Toaster (manager usable outside React)
```

An app imports `@__PROJECT__/ui` for components and `@import "@__PROJECT__/ui/styles.css"; @source "./";` in its own stylesheet.

## Rules

- **Tokens only.** `styles.css` clears Tailwind's palette, type scale, radii and shadows (`--color-*: initial` etc.), so `bg-blue-500` or `text-base` does not compile. Use `page/surface/surface-2/surface-hover`, `line/line-soft/control-line`, `ink/ink-2/ink-3`, `accent*`, `ok/warn/bad` (+`-soft`, `-line`), `text-xs…2xl`, `rounded-sm`, `shadow-pop`. Reason: one look across stacks and themes. A new token goes in `styles.css` and its name in `cn.ts`, or tailwind-merge drops conflicting classes silently.
- **Brand via `--brand-hue` / `--brand-chroma`** (top of `styles.css`). The hue tints the accent and every neutral; the chroma sets accent strength. Re-skin there, never by editing individual tokens; recheck contrast light and dark after a change.
- **Light and dark** follow `prefers-color-scheme`: the light set in `:root`, the dark set in the media query, `color-scheme: light dark`. Never write `dark:` variants in screens; a token that differs per theme is a token pair in `styles.css`.
- **Focus and touch targets.** The base layer draws one focus ring (`:focus-visible` outline in the accent); components do not add their own. Every control grows to 44 px on coarse pointers (`pointer-coarse:min-h-11`, see `button.tsx`, `input.tsx`, `menu.tsx`). Keep both on any new control.
- **Compose Base UI parts, one wrapper per part.** Wrap a part as a function that sets `data-slot`, merges `className` through `cn` and spreads the rest (`menu.tsx`, `popover.tsx`). Type `className` as `string` (`Omit<…, "className"> & { className?: string }`): Base UI also accepts a state function, which `cn` would drop. Links that look like buttons use `render={<Link …/>} nativeButton={false}`, never a nested `<a>` in a `<button>`.
- **Stack-free.** The kit depends only on React, Base UI, clsx, tailwind-merge, Tailwind and fonts: no router, data client or backend. Icons for screens come from the app (the kit's icons are internal).
- **Every file opens with a comment saying what it owns** (the local-server layer's `bun run headers` checks it).

## The example

`field.tsx` + `input.tsx`: `Field` is `Field.Root` with `invalid={error !== undefined}`, a `Field.Label`, the child control, `Field.Description` for help and `Field.Error match` for the error. Base UI wires the label `for`, `aria-describedby` and `aria-invalid` from context, so `Input` (Base UI `Input`) needs no props passed in; it styles its invalid state from `data-invalid`. A screen writes:

```tsx
<Field label="New item" error={error ?? undefined}>
  <Input name="title" maxLength={itemTitleMaxLength} required />
</Field>
<Button type="submit" loading={pending} className="mt-6">Add</Button>
```

`mt-6` equals the label's fixed line (18 px) plus the field gap (6 px), so the button lines up with the input; both are `h-10`.

## Mistakes to avoid

- A new stylesheet without `@source "./"`: the theme imports Tailwind with `source(none)`, so the app's classes are not generated and layout silently collapses.
- Per-component subpath imports (`@__PROJECT__/ui/button`): the export map has `.` and `./styles.css` only.
- Hiding a loading label with `invisible`: it removes the button's accessible name; `button.tsx` uses `opacity-0`.
- `onSelect` on menu items (Radix): Base UI uses `onClick`. `MenuRadioItem` closes the menu on pick by default.
- Tinted card backgrounds to mark state: state goes in a Badge, a word or a border; panels stay `bg-surface`.
- Raw colours, arbitrary radii or shadows in screens; a missing token is a kit change.

## Remove

Delete a component by removing its file and its line in `src/index.ts`, then its story (when the project has Storybook) and every screen import; the project's gate finds the rest. Removing the kit entirely means replacing every `@__PROJECT__/ui` import and the stylesheet import in each app.

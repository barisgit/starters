import type { ItemStatus } from "@__PROJECT__/domain";
import type { ParseKeys } from "i18next";
import type { resources } from "./resources";

/** A catalog namespace: one JSON file per area. */
export type Namespace = keyof (typeof resources)["en"];

/**
 * A fully qualified key (`items:items.status.open`) for code that keeps keys
 * as data. `t` accepts it when the component loads that namespace.
 */
export type TranslationKey = {
  [N in Namespace]: `${N}:${ParseKeys<N>}`;
}[Namespace];

/**
 * The copy of each Item status, keyed by the domain registry: a new status in
 * packages/domain fails the typecheck here until it has its keys.
 */
export const itemStatusKeys = {
  open: { label: "items:items.status.open", action: "items:items.mark.open" },
  done: { label: "items:items.status.done", action: "items:items.mark.done" },
} as const satisfies Record<
  ItemStatus,
  { label: TranslationKey; action: TranslationKey }
>;

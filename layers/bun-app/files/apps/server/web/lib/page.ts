// What the page's components share, built once in main.tsx: the API and the
// run store.
import { createContext, use } from "react";
import type { Api } from "./api";
import type { Runs } from "./runs";

export type Page = { api: Api; runs: Runs };

export const PageContext = createContext<Page | null>(null);

export function usePage(): Page {
  const page = use(PageContext);
  if (page === null) throw new Error("usePage outside PageContext");
  return page;
}

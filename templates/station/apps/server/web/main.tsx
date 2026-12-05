// The page's composition root: builds the API client, the toasts and the run
// store once, and mounts the app with them.
import "./styles.css";
import { createToasts, Toaster } from "@__PROJECT__/ui/toast";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { createApi } from "./lib/api";
import { PageContext } from "./lib/page";
import { Runs } from "./lib/runs";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");
const api = createApi(location.origin);
const toasts = createToasts();
const runs = new Runs(api, toasts);
createRoot(root).render(
  <StrictMode>
    <Toaster toasts={toasts} />
    <QueryClientProvider client={api.queryClient}>
      <PageContext value={{ api, runs }}>
        <App />
      </PageContext>
    </QueryClientProvider>
  </StrictMode>,
);

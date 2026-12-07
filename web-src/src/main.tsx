// Standalone entry point for the Ten Thousand Things app bundle.
//
// The Muse space version of this file wraps the app in the space SDK's
// shared QueryClient and a `hatch-space-root` shell. The app build needs
// neither: a plain TanStack QueryClient and a plain root div are enough —
// all state comes from ./api, which is backed by localStorage.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

const queryClient = new QueryClient();

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("missing #root element");
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

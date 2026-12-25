// Position is load-bearing: the transport must be installed before any other
// module's evaluation can reach an invoke() — this import stays FIRST.
import "@/lib/transport/install-desktop";
import { QueryClientProvider } from "@tanstack/react-query";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorDialog } from "@/features/errors/ErrorDialog";
import { initAnalytics, trackCaughtError } from "@/lib/analytics";
import { calmTransition } from "@/lib/motion";
import { queryClient } from "@/lib/query-client";
import { settingsQueryOptions } from "@/lib/settings/queries";
import { commitTheme, initTheme } from "@/lib/theme";
import App from "./App.tsx";
import "./App.css";
// Position is load-bearing: the vendored diff-view CSS must be imported plain
// (UNLAYERED) and LAST, so its rules win utility-name ties on the library's own
// markup — e.g. the add-widget "+" button reveals via `group-hover:visible`,
// which our `.invisible` utility would otherwise beat if this sheet were demoted
// into a cascade layer. Its two harmful `color: initial` slot-resets are stripped
// at build time instead (see vite.config.ts), so no layering is needed.
import "@git-diff-view/react/styles/diff-view.css";

// Apply the saved theme (System / Light / Dark / Slate) before first paint,
// reading a localStorage mirror synchronously so a saved override doesn't flash
// through the OS default; the authoritative store value reconciles below.
initTheme();

// Boot analytics after settings load — never blocks the render. Session replay
// stays off unless the user opted in (recordReplay).
// Seed the same query App's `useSettings()` observes: the boot reconciliation
// and the first render share one store read instead of racing two of them.
queryClient
  .fetchQuery(settingsQueryOptions())
  .then((s) => {
    // Reconcile the flash-mirror against the authoritative persisted value.
    commitTheme(s.theme);
    initAnalytics(s.analyticsEnabled, s.recordReplay);
  })
  .catch(() => {
    // Analytics is best-effort — never surface its failures.
  });

// Wire up unhandled errors to PostHog after the page loads. trackCaughtError
// dedupes by identity, so errors already reported by an ErrorBoundary (fatal)
// aren't re-counted here as non-fatal.
window.addEventListener("error", (e) => {
  trackCaughtError(e.error ?? e.message, false);
});
window.addEventListener("unhandledrejection", (e) => {
  trackCaughtError(e.reason, false);
});

// The splash is in index.html so it paints before this bundle is evaluated.
// Keep it up until the first real app screen is ready, then crossfade over it.
const splash = document.getElementById("startup-splash");
if (splash) {
  const started =
    performance.getEntriesByName("gd:splash-start")[0]?.startTime ??
    performance.now();
  const minimum = new Promise<void>((resolve) => {
    window.setTimeout(resolve, Math.max(0, started + 1150 - performance.now()));
  });
  const ready = new Promise<void>((resolve) => {
    window.addEventListener("gd:app-ready", () => resolve(), { once: true });
    // Reveal the error boundary if startup fails before App can signal readiness.
    window.setTimeout(resolve, 8000);
  });
  void Promise.all([minimum, ready]).then(() => {
    splash.classList.add("is-exiting");
    window.setTimeout(() => splash.remove(), 350);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ErrorBoundary>
          {/* One calm motion baseline: reducedMotion="user" disables transform/
              layout motion for users who ask (opacity still fades); LazyMotion +
              `m` keeps the bundle small (use m.*, never motion.*). */}
          <LazyMotion features={domAnimation} strict>
            <MotionConfig reducedMotion="user" transition={calmTransition}>
              <App />
            </MotionConfig>
          </LazyMotion>
        </ErrorBoundary>
        <Toaster position="bottom-right" closeButton />
        <ErrorDialog />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);

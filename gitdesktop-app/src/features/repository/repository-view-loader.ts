import { lazy } from "react";

/**
 * The repository view, split out of the boot chunk so the welcome screen does
 * not parse every tab panel, detail view and dialog up front.
 */
export const RepositoryView = lazy(() =>
  import("./RepositoryView").then((m) => ({ default: m.RepositoryView })),
);

/**
 * Starts fetching the repository view chunk while a repo open is still warming
 * its shell queries, so the view switch does not suspend behind the import.
 */
export function preloadRepositoryView(): void {
  void import("./RepositoryView");
}

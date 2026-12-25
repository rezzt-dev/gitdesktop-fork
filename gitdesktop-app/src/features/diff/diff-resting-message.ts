// The Changes pane's no-selection message, shared by DiffViewer and the eager
// Suspense fallback that stands in for it, so the two can never disagree.
// Import-free so scripts/diff-resting-message.test.mjs loads it under Node's
// type stripping.

/** A failed FIRST status read (no data to show) says so. Otherwise "No changes
 *  to review" once the read has settled with no entries, else "Select a file to
 *  see its changes". A failed refetch keeps its data and its message. */
export function restingDiffMessage(
  statusPending: boolean,
  entryCount: number,
  readFailed: boolean,
): string {
  if (readFailed) return "Couldn't read the changes";
  return !statusPending && entryCount === 0
    ? "No changes to review"
    : "Select a file to see its changes";
}

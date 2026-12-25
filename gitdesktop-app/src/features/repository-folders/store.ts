import { useQuery } from "@tanstack/react-query";
import { withAppStoreLock } from "@/lib/app-store-lock";
import {
  memoizedStoreLoader,
  reloadToleratingEmptyStore,
} from "@/lib/plugin-store";
import { invoke } from "@/lib/tauri/invoke";
import { type FolderEntry, containsFolder, type FolderScan } from "./model";

interface Library {
  roots: string[];
  collapsed: string[];
}
export interface FolderLibraryData extends Library {
  entries: FolderEntry[];
  warnings: string[];
}
const getStore = memoizedStoreLoader("repository-folders.json");
export const foldersKey = ["repository-folders"] as const;
const SNAPSHOT_KEY = "gd:repository-folders-snapshot:v1";

function readSnapshot(): FolderLibraryData | undefined {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<FolderLibraryData>;
    if (
      !Array.isArray(parsed.roots) ||
      !parsed.roots.every((path) => typeof path === "string") ||
      !Array.isArray(parsed.collapsed) ||
      !parsed.collapsed.every((path) => typeof path === "string") ||
      !Array.isArray(parsed.entries) ||
      !parsed.entries.every(
        (entry) =>
          entry !== null &&
          typeof entry === "object" &&
          typeof entry.path === "string" &&
          (entry.parent === null || typeof entry.parent === "string") &&
          typeof entry.name === "string" &&
          typeof entry.repository === "boolean",
      )
    ) {
      return undefined;
    }
    return {
      roots: parsed.roots,
      collapsed: parsed.collapsed,
      entries: parsed.entries,
      warnings: Array.isArray(parsed.warnings)
        ? parsed.warnings.filter((w): w is string => typeof w === "string")
        : [],
    };
  } catch {
    return undefined;
  }
}

export function writeFolderSnapshot(data: FolderLibraryData): void {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or serialization errors; the disk scan remains authoritative.
  }
}
let writes: Promise<unknown> = Promise.resolve();
async function readLibrary(): Promise<Library> {
  const store = await getStore();
  const roots = (await store.get<unknown>("roots")) ?? [];
  const collapsed = (await store.get<unknown>("collapsed")) ?? [];
  if (
    !Array.isArray(roots) ||
    !roots.every((path) => typeof path === "string") ||
    !Array.isArray(collapsed) ||
    !collapsed.every((path) => typeof path === "string")
  ) {
    throw new Error(
      "The saved folder library is invalid. It has not been overwritten.",
    );
  }
  return { roots, collapsed };
}
export function changeLibrary(change: (library: Library) => Library) {
  const run = () =>
    withAppStoreLock("repository-folders.json", async () => {
      const store = await getStore();
      await reloadToleratingEmptyStore(store);
      const next = change(await readLibrary());
      const library = {
        ...next,
        roots: [...new Set(next.roots)].filter(
          (root, index, roots) =>
            !roots.some(
              (other, otherIndex) =>
                otherIndex !== index &&
                containsFolder(other, root) &&
                (!containsFolder(root, other) || otherIndex < index),
            ),
        ),
      };
      await store.set("roots", library.roots);
      await store.set("collapsed", library.collapsed);
      await store.save();
      return library;
    });
  const result = writes.then(run, run);
  writes = result.catch(() => undefined);
  return result;
}
export function addLibraryRoot(root: string) {
  return changeLibrary((library) => ({
    ...library,
    roots: library.roots.some((path) => containsFolder(path, root))
      ? library.roots
      : [...library.roots.filter((path) => !containsFolder(root, path)), root],
  }));
}
export const scanFolder = (path: string) =>
  invoke<FolderScan>("repository_folder_scan", { path });
export const scanFolders = (paths: string[]) =>
  invoke<FolderScan[]>("repository_folders_scan_many", { paths });
export function useFolderLibrary() {
  return useQuery({
    queryKey: foldersKey,
    queryFn: async () => {
      const read = async () => {
        const store = await getStore();
        await reloadToleratingEmptyStore(store);
        return readLibrary();
      };
      const pending = writes.then(read, read);
      writes = pending.catch(() => undefined);
      const library = await pending;
      const scans =
        library.roots.length > 0 ? await scanFolders(library.roots) : [];
      const data: FolderLibraryData = {
        ...library,
        entries: scans.flatMap((scan) => scan.entries),
        warnings: scans.flatMap((scan) => scan.warnings),
      };
      writeFolderSnapshot(data);
      return data;
    },
    initialData: () => readSnapshot(),
    // Show the cached tree immediately on launch while still refreshing once in
    // the background so filesystem changes are picked up without blocking paint.
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
    networkMode: "always",
  });
}

import { invoke } from "@/lib/tauri/invoke";

export interface CachedRepoMeta {
  path: string;
  owner?: string;
  host?: string;
  provider?: string;
  repoName?: string;
  visibility?: string;
  isFork?: boolean;
  forkParent?: string;
  probedAtMs?: number;
  probeFailed?: boolean;
}

export const getRepoMetaCache = () =>
  invoke<CachedRepoMeta[]>("repo_meta_cache_get");

export const setRepoMetaCache = (entries: CachedRepoMeta[]) =>
  invoke<void>("repo_meta_cache_set", { entries });

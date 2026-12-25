use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

use crate::error::AppResult;
use crate::git::remote::{git_fetch_core, git_fetch_remote_core, git_pull_core, git_remotes};
use crate::git::status::status_core;
use crate::state::AppState;

const DEFAULT_CONCURRENCY: usize = 4;
const MAX_CONCURRENCY: usize = 8;

static BATCH_SYNC_CANCEL: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum BatchSyncMode {
    Fetch,
    Pull,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchSyncResult {
    pub path: String,
    pub state: &'static str,
    pub detail: Option<String>,
    pub full_error: Option<String>,
    pub fetched_origin: bool,
}

fn pick_upstream_remote<'a>(remotes: &'a [String], upstream: &str) -> Option<&'a str> {
    remotes
        .iter()
        .filter(|name| {
            upstream.starts_with(name.as_str())
                && upstream
                    .as_bytes()
                    .get(name.len())
                    .is_some_and(|b| *b == b'/')
        })
        .max_by_key(|name| name.len())
        .map(String::as_str)
}

async fn sync_one_repo(state: &AppState, path: &str, mode: BatchSyncMode) -> BatchSyncResult {
    let remotes = match git_remotes(path.to_string()).await {
        Ok(remotes) => remotes,
        Err(err) => {
            let msg = err.to_string();
            return BatchSyncResult {
                path: path.to_string(),
                state: "failed",
                detail: Some(msg.clone()),
                full_error: Some(msg),
                fetched_origin: false,
            };
        }
    };
    if remotes.is_empty() {
        return BatchSyncResult {
            path: path.to_string(),
            state: "skipped",
            detail: Some("no remote configured.".to_string()),
            full_error: None,
            fetched_origin: false,
        };
    }

    match mode {
        BatchSyncMode::Fetch => {
            let fetched_origin = remotes.iter().any(|r| r == "origin");
            let result = if fetched_origin {
                git_fetch_remote_core(state, path.to_string(), "origin".to_string()).await
            } else {
                git_fetch_core(state, path.to_string()).await
            };
            match result {
                Ok(()) => BatchSyncResult {
                    path: path.to_string(),
                    state: "done",
                    detail: Some("fetched.".to_string()),
                    full_error: None,
                    fetched_origin,
                },
                Err(err) => {
                    let msg = err.to_string();
                    BatchSyncResult {
                        path: path.to_string(),
                        state: "failed",
                        detail: Some(msg.clone()),
                        full_error: Some(msg),
                        fetched_origin,
                    }
                }
            }
        }
        BatchSyncMode::Pull => {
            let before = match status_core(path).await {
                Ok(status) => status,
                Err(err) => {
                    let msg = err.to_string();
                    return BatchSyncResult {
                        path: path.to_string(),
                        state: "failed",
                        detail: Some(msg.clone()),
                        full_error: Some(msg),
                        fetched_origin: false,
                    };
                }
            };
            let head = before.branch;
            if head.detached || head.name.is_none() {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("check out a branch before pulling.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
            }
            if head.oid.is_none() {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("the current branch has no commits yet.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
            }
            let Some(upstream) = head.upstream.as_deref().filter(|_| !head.upstream_gone) else {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("the current branch has no available upstream.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
            };
            let Some(remote) = pick_upstream_remote(&remotes, upstream) else {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("the branch's upstream remote is unavailable.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
            };
            let fetched_origin = remote == "origin";
            if let Err(err) =
                git_fetch_remote_core(state, path.to_string(), remote.to_string()).await
            {
                let msg = err.to_string();
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "failed",
                    detail: Some(msg.clone()),
                    full_error: Some(msg),
                    fetched_origin,
                };
            }
            let status = match status_core(path).await {
                Ok(status) => status,
                Err(err) => {
                    let msg = err.to_string();
                    return BatchSyncResult {
                        path: path.to_string(),
                        state: "failed",
                        detail: Some(msg.clone()),
                        full_error: Some(msg),
                        fetched_origin,
                    };
                }
            };
            let current = status.branch;
            if current.name != head.name || current.upstream != head.upstream {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("the current branch changed during this batch.".to_string()),
                    full_error: None,
                    fetched_origin,
                };
            }
            if current.upstream_gone {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("the upstream branch is no longer available.".to_string()),
                    full_error: None,
                    fetched_origin,
                };
            }
            if current.ahead > 0 && current.behind > 0 {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some(
                        "branches diverged. resolve this repository individually.".to_string(),
                    ),
                    full_error: None,
                    fetched_origin,
                };
            }
            if current.behind == 0 {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "done",
                    detail: Some("already up to date.".to_string()),
                    full_error: None,
                    fetched_origin,
                };
            }
            if !status.entries.is_empty() {
                return BatchSyncResult {
                    path: path.to_string(),
                    state: "skipped",
                    detail: Some("uncommitted changes. commit or stash them first.".to_string()),
                    full_error: None,
                    fetched_origin,
                };
            }
            match git_pull_core(state, path.to_string(), "ffOnly".to_string()).await {
                Ok(()) => BatchSyncResult {
                    path: path.to_string(),
                    state: "done",
                    detail: Some("pulled.".to_string()),
                    full_error: None,
                    fetched_origin,
                },
                Err(err) => {
                    let msg = err.to_string();
                    BatchSyncResult {
                        path: path.to_string(),
                        state: "failed",
                        detail: Some(msg.clone()),
                        full_error: Some(msg),
                        fetched_origin,
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub async fn batch_sync_cancel() -> AppResult<()> {
    BATCH_SYNC_CANCEL.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub async fn batch_sync_repos(
    app: AppHandle,
    _state: State<'_, AppState>,
    repos: Vec<String>,
    mode: BatchSyncMode,
    concurrency: Option<usize>,
) -> AppResult<Vec<BatchSyncResult>> {
    BATCH_SYNC_CANCEL.store(false, Ordering::SeqCst);
    let limit = concurrency
        .unwrap_or(DEFAULT_CONCURRENCY)
        .clamp(1, MAX_CONCURRENCY);
    let semaphore = Arc::new(Semaphore::new(limit));
    let mut set = JoinSet::new();

    for path in repos {
        let permit_pool = Arc::clone(&semaphore);
        let app_handle = app.clone();
        set.spawn(async move {
            let Ok(_permit) = permit_pool.acquire_owned().await else {
                return BatchSyncResult {
                    path,
                    state: "skipped",
                    detail: Some("stopped before this repository.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
            };
            if BATCH_SYNC_CANCEL.load(Ordering::SeqCst) {
                let skipped = BatchSyncResult {
                    path,
                    state: "skipped",
                    detail: Some("stopped before this repository.".to_string()),
                    full_error: None,
                    fetched_origin: false,
                };
                let _ = app_handle.emit("batch-sync-progress", &skipped);
                return skipped;
            }
            let _ = app_handle.emit(
                "batch-sync-progress",
                &BatchSyncResult {
                    path: path.clone(),
                    state: "running",
                    detail: None,
                    full_error: None,
                    fetched_origin: false,
                },
            );
            let state = app_handle.state::<AppState>();
            let outcome = sync_one_repo(&state, &path, mode).await;
            let _ = app_handle.emit("batch-sync-progress", &outcome);
            outcome
        });
    }

    let mut results = Vec::new();
    while let Some(joined) = set.join_next().await {
        if let Ok(result) = joined {
            results.push(result);
        }
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_longest_matching_remote_prefix() {
        let remotes = vec!["origin".to_string(), "origin/extra".to_string()];
        assert_eq!(
            pick_upstream_remote(&remotes, "origin/extra/main"),
            Some("origin/extra")
        );
        assert_eq!(pick_upstream_remote(&remotes, "origin/main"), Some("origin"));
        assert_eq!(pick_upstream_remote(&remotes, "upstream/main"), None);
    }

    #[test]
    fn requires_slash_boundary_for_remote_prefix() {
        let remotes = vec!["orig".to_string()];
        assert_eq!(pick_upstream_remote(&remotes, "origin/main"), None);
    }
}

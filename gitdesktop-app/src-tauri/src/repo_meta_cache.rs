use std::collections::HashMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tokio::sync::{Mutex, OnceCell};

use crate::error::{AppError, AppResult};

const CACHE_FILE: &str = "repo-meta-cache.json";

static CACHE: OnceCell<Mutex<HashMap<String, CachedRepoMeta>>> = OnceCell::const_new();

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CachedRepoMeta {
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub host: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repo_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visibility: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_fork: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fork_parent: Option<String>,
    #[serde(default)]
    pub probed_at_ms: u64,
    #[serde(default)]
    pub probe_failed: bool,
}

fn cache_path(app: &AppHandle) -> AppResult<PathBuf> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Command(e.to_string()))?;
    Ok(dir.join(CACHE_FILE))
}

fn load_map(path: &PathBuf) -> HashMap<String, CachedRepoMeta> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return HashMap::new();
    };
    let Ok(entries) = serde_json::from_str::<Vec<CachedRepoMeta>>(&raw) else {
        return HashMap::new();
    };
    entries
        .into_iter()
        .filter(|entry| !entry.path.is_empty())
        .map(|entry| (entry.path.clone(), entry))
        .collect()
}

fn save_map(path: &PathBuf, map: &HashMap<String, CachedRepoMeta>) -> AppResult<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("json.tmp");
    let entries: Vec<&CachedRepoMeta> = map.values().collect();
    let payload = serde_json::to_vec(&entries).map_err(|e| AppError::Command(e.to_string()))?;
    std::fs::write(&tmp, payload)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

async fn get_cache(app: &AppHandle) -> AppResult<&'static Mutex<HashMap<String, CachedRepoMeta>>> {
    let path = cache_path(app)?;
    Ok(CACHE
        .get_or_init(|| async move {
            let map = tauri::async_runtime::spawn_blocking(move || load_map(&path))
                .await
                .unwrap_or_default();
            Mutex::new(map)
        })
        .await)
}

fn merge_entry(target: &mut CachedRepoMeta, incoming: CachedRepoMeta) {
    if incoming.owner.is_some() {
        target.owner = incoming.owner;
    }
    if incoming.host.is_some() {
        target.host = incoming.host;
    }
    if incoming.provider.is_some() {
        target.provider = incoming.provider;
    }
    if incoming.repo_name.is_some() {
        target.repo_name = incoming.repo_name;
    }
    if incoming.visibility.is_some() {
        target.visibility = incoming.visibility;
    }
    if incoming.is_fork.is_some() {
        target.is_fork = incoming.is_fork;
    }
    if incoming.fork_parent.is_some() {
        target.fork_parent = incoming.fork_parent;
    }
    if incoming.probed_at_ms > 0 {
        target.probed_at_ms = incoming.probed_at_ms;
        target.probe_failed = incoming.probe_failed;
    }
}

#[tauri::command]
pub async fn repo_meta_cache_get(app: AppHandle) -> AppResult<Vec<CachedRepoMeta>> {
    let cache = get_cache(&app).await?;
    let guard = cache.lock().await;
    Ok(guard.values().cloned().collect())
}

#[tauri::command]
pub async fn repo_meta_cache_set(
    app: AppHandle,
    entries: Vec<CachedRepoMeta>,
) -> AppResult<()> {
    let path = cache_path(&app)?;
    let cache = get_cache(&app).await?;
    let snapshot = {
        let mut guard = cache.lock().await;
        for entry in entries {
            if entry.path.is_empty() {
                continue;
            }
            let target = guard
                .entry(entry.path.clone())
                .or_insert_with(|| CachedRepoMeta {
                    path: entry.path.clone(),
                    ..CachedRepoMeta::default()
                });
            merge_entry(target, entry);
        }
        guard.clone()
    };
    tauri::async_runtime::spawn_blocking(move || save_map(&path, &snapshot))
        .await
        .map_err(|e| AppError::Command(e.to_string()))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merge_preserves_existing_fields_and_updates_probe_status() {
        let mut existing = CachedRepoMeta {
            path: "/repo".to_string(),
            owner: Some("alice".to_string()),
            host: Some("github.com".to_string()),
            provider: Some("github".to_string()),
            repo_name: Some("demo".to_string()),
            ..CachedRepoMeta::default()
        };
        merge_entry(
            &mut existing,
            CachedRepoMeta {
                path: "/repo".to_string(),
                visibility: Some("private".to_string()),
                is_fork: Some(false),
                probed_at_ms: 42,
                probe_failed: false,
                ..CachedRepoMeta::default()
            },
        );
        assert_eq!(existing.owner.as_deref(), Some("alice"));
        assert_eq!(existing.visibility.as_deref(), Some("private"));
        assert_eq!(existing.is_fork, Some(false));
        assert_eq!(existing.probed_at_ms, 42);
        assert!(!existing.probe_failed);
    }

    #[test]
    fn roundtrips_json_atomically() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("repo-meta-cache.json");
        let mut map = HashMap::new();
        map.insert(
            "/repo".to_string(),
            CachedRepoMeta {
                path: "/repo".to_string(),
                owner: Some("bob".to_string()),
                probed_at_ms: 100,
                ..CachedRepoMeta::default()
            },
        );
        save_map(&file, &map).unwrap();
        let loaded = load_map(&file);
        assert_eq!(loaded.get("/repo").and_then(|e| e.owner.as_deref()), Some("bob"));
    }
}

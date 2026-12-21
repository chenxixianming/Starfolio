// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Snapshot commands: importing Leyline files, listing the history,
//! reading back kept exports, and auto sync's timelines. The database lives
//! in the app's local data directory, which the portable build keeps in
//! `app-data`.

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use account::{Export, Keys, ParseError};
use serde::Serialize;
use storage::{Check, Db, Outcome, Session, Snapshot};
use tauri::State;

pub const PREVIEW_LIMIT: i64 = -4_000_000_000_000_000;
pub const DB_FILE: &str = "starfolio.db";

/// The database, or why it could not be opened. The app starts either way,
/// so the reason can be shown on the page.
pub struct Storage {
    dir: PathBuf,
    db: Mutex<Result<Db, String>>,
    live: Mutex<Option<Live>>,
    wish_imports: tokio::sync::RwLock<()>,
    preview: Mutex<Option<(Snapshot, String, [u8; 32])>>,
    pub revision: std::sync::atomic::AtomicU64,
}

/// The export auto sync holds now, which its newest batch led to: the page
/// gets it as it is, not rebuilt. Only auto sync sets one.
struct Live {
    batch: i64,
    json: String,
}

impl Storage {
    pub fn open(dir: PathBuf) -> Self {
        let db = Db::open(&dir.join(DB_FILE)).map_err(|err| {
            let message = format!("{err:#}");
            tracing::error!(error = %message, "opening the database failed");
            message
        });
        let storage = Self {
            dir,
            db: Mutex::new(db),
            live: Mutex::new(None),
            wish_imports: Default::default(),
            preview: Mutex::default(),
            revision: Default::default(),
        };
        storage.forget_old_causes();
        storage
    }

    /// Where the database, settings and the game data pack live.
    pub fn dir(&self) -> &std::path::Path {
        &self.dir
    }

    fn lock(&self) -> MutexGuard<'_, Result<Db, String>> {
        self.db.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn live(&self) -> MutexGuard<'_, Option<Live>> {
        self.live.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum SnapshotError {
    /// Not JSON, or a field of the wrong type; serde's message.
    Invalid(String),
    NotGood,
    UnsupportedVersion(u64),
    NotLeyline,
    Storage(String),
    OpenFolder(String),
    OpenLink(String),
}

impl From<ParseError> for SnapshotError {
    fn from(err: ParseError) -> Self {
        match err {
            ParseError::Json(err) => Self::Invalid(err.to_string()),
            ParseError::NotGood => Self::NotGood,
            ParseError::UnsupportedVersion(version) => Self::UnsupportedVersion(version),
            ParseError::NotLeyline => Self::NotLeyline,
        }
    }
}

fn storage_error(err: anyhow::Error) -> SnapshotError {
    SnapshotError::Storage(format!("{err:#}"))
}

#[derive(Serialize)]
pub struct Imported {
    outcome: Outcome,
    /// The file's distinct keys, for listing the ones the app has no name for.
    keys: Keys,
}

/// Imports one file. The page sends the file's modification time (unix
/// milliseconds) for a file without a time of its own.
#[tauri::command]
pub async fn import_snapshot(
    storage: State<'_, Storage>,
    text: String,
    modified_at: Option<i64>,
    confirmed: bool,
) -> Result<Imported, SnapshotError> {
    let check = if confirmed {
        Check::Confirmed
    } else {
        Check::Ask
    };
    import(&storage, &text, modified_at, check)
}

/// The snapshot an auto sync export went to.
pub struct Captured {
    /// False when the same content was stored already.
    #[cfg_attr(not(windows), allow(dead_code, reason = "only auto sync reads it"))]
    pub saved: bool,
    /// The session it joined: a new one when the one asked for was over.
    pub session: Option<i64>,
}

/// Saves an export auto sync read (`text`, parsed as `export`), marked for
/// review when it looks wrong next to its account's snapshot before it.
pub fn import_capture(
    storage: &Storage,
    export: &Export,
    text: &str,
    session: Option<Session>,
) -> Option<Captured> {
    match save(storage, export, text, None, Check::Mark, session) {
        Ok(Outcome::Saved { snapshot }) => {
            if snapshot.review {
                tracing::warn!(
                    "the snapshot looks wrong next to the one before; marked for review"
                );
            }
            Some(Captured {
                saved: true,
                session: snapshot.session,
            })
        }
        Ok(Outcome::Duplicate { id, .. }) => Some(Captured {
            saved: false,
            session: match session {
                Some(Session::New) => Some(id),
                Some(Session::Of(login)) => Some(login),
                None => None,
            },
        }),
        // Never with `Check::Mark`.
        Ok(Outcome::NeedsConfirmation { .. }) => None,
        Err(err) => {
            tracing::error!(error = ?err, "saving the snapshot failed");
            None
        }
    }
}

fn import(
    storage: &Storage,
    text: &str,
    modified_at: Option<i64>,
    check: Check,
) -> Result<Imported, SnapshotError> {
    let export = account::parse(text.as_bytes())?;
    let outcome = save(storage, &export, text, modified_at, check, None)?;
    Ok(Imported {
        outcome,
        keys: export.keys(),
    })
}

fn save(
    storage: &Storage,
    export: &Export,
    text: &str,
    modified_at: Option<i64>,
    check: Check,
    session: Option<Session>,
) -> Result<Outcome, SnapshotError> {
    let now = now_ms();
    let taken_at = export.taken_at().or(modified_at).unwrap_or(now);
    let mut guard = storage.lock();
    let db = guard
        .as_mut()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    let outcome = db
        .import(export, text.as_bytes(), taken_at, now, check, session)
        .map_err(storage_error)?;
    tracing::info!(
        bytes = text.len(),
        outcome = match outcome {
            Outcome::Saved { .. } => "saved",
            Outcome::Duplicate { .. } => "duplicate",
            Outcome::NeedsConfirmation { .. } => "needs confirmation",
        },
        "import finished"
    );
    storage.changed();
    Ok(outcome)
}

/// Keeps a snapshot auto sync marked for review.
#[tauri::command]
pub async fn keep_snapshot(storage: State<'_, Storage>, id: i64) -> Result<(), SnapshotError> {
    let guard = storage.lock();
    let db = guard
        .as_ref()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    db.keep(id).map_err(storage_error)
}

/// Deletes a snapshot; a login snapshot takes its session's batches along.
#[tauri::command]
pub async fn delete_snapshot(storage: State<'_, Storage>, id: i64) -> Result<(), SnapshotError> {
    let mut guard = storage.lock();
    let db = guard
        .as_mut()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    db.delete(id).map_err(storage_error)?;
    storage.changed();
    tracing::info!("snapshot deleted");
    Ok(())
}

/// Local notes are edited independently of snapshots and device sharing.
#[tauri::command]
pub async fn collection_notes(
    storage: State<'_, Storage>,
    uid: Option<u64>,
) -> Result<std::collections::BTreeMap<String, String>, SnapshotError> {
    storage.with_db(|db| db.collection_notes(uid))
}

#[tauri::command]
pub async fn save_collection_note(
    storage: State<'_, Storage>,
    uid: Option<u64>,
    entry: String,
    note: Option<String>,
) -> Result<(), SnapshotError> {
    storage.with_db(|db| db.save_collection_note(uid, &entry, note.as_deref()))
}

/// Deletes an account: all its snapshots with their sessions' batches, its
/// wishes, notes and its planner and task settings. `uid` `None` is the snapshots
/// of no account.
#[tauri::command]
pub async fn delete_account(
    app: tauri::AppHandle,
    storage: State<'_, Storage>,
    uid: Option<u64>,
) -> Result<(), SnapshotError> {
    let _exclusive = storage.wish_imports.write().await;
    let settings: Vec<String> = uid
        .map(|uid| {
            vec![
                crate::planner::key(uid),
                crate::gear::key(uid),
                crate::tasks::key(uid),
                // Reminder settings from before the overview's bells were removed.
                format!("reminders:{uid}"),
                crate::wishes::read_at_key(uid),
                format!("devices.last.{}", crate::planner::key(uid)),
                format!("devices.last.{}", crate::tasks::key(uid)),
            ]
        })
        .unwrap_or_default();
    let mut guard = storage.lock();
    let db = guard
        .as_mut()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    let snapshots = db.delete_account(uid, &settings).map_err(storage_error)?;
    drop(guard);
    #[cfg(windows)]
    if let Some(uid) = uid {
        use tauri::Manager as _;
        app.state::<crate::capture::service::AutoSync>()
            .forget_wish_key(uid);
    }
    #[cfg(not(windows))]
    let _ = app;
    storage.changed();
    tracing::info!(snapshots, "account deleted");
    Ok(())
}

impl Storage {
    /// A deletion waits for the current official read or file import to finish.
    pub async fn begin_wish_import(&self) -> tokio::sync::RwLockReadGuard<'_, ()> {
        self.wish_imports.read().await
    }

    /// Runs `f` on the database.
    pub fn with_db<T>(
        &self,
        f: impl FnOnce(&mut Db) -> anyhow::Result<T>,
    ) -> Result<T, SnapshotError> {
        let mut guard = self.lock();
        let db = guard
            .as_mut()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        f(db).map_err(storage_error)
    }

    /// A stored setting; `None` when unset.
    pub fn read_setting(&self, key: &str) -> Result<Option<String>, SnapshotError> {
        let guard = self.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.setting(key).map_err(storage_error)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), SnapshotError> {
        let guard = self.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.set_setting(key, value).map_err(storage_error)
    }

    /// A stored setting; `None` when unset or when the database is
    /// unavailable.
    pub fn setting(&self, key: &str) -> Option<String> {
        let guard = self.lock();
        let db = guard.as_ref().ok()?;
        db.setting(key).unwrap_or_else(|err| {
            tracing::error!(error = %format!("{err:#}"), key, "reading a setting failed");
            None
        })
    }

    /// The kept exports of `uid`'s snapshots, newest first, each read when
    /// asked for, so a caller that stops early reads no more.
    #[cfg(windows)]
    pub fn kept_exports(&self, uid: u64) -> impl Iterator<Item = Vec<u8>> + '_ {
        let ids: Vec<i64> = {
            let guard = self.lock();
            let list = guard.as_ref().ok().and_then(|db| db.list().ok());
            list.unwrap_or_default()
                .into_iter()
                .filter(|s| s.id > 0 && s.has_raw && s.uid == Some(uid))
                .map(|s| s.id)
                .collect()
        };
        ids.into_iter().filter_map(|id| {
            let guard = self.lock();
            guard.as_ref().ok()?.raw(id).ok()?
        })
    }

    /// Stores a batch of `session`'s changes, which lead to `export`, read
    /// at `at`, with the messages that led to it (`causes`, their JSON). Its
    /// id; `None` when the session's login snapshot is gone.
    pub fn append_batch(
        &self,
        session: i64,
        at: i64,
        export: &Export,
        changes: &[account::delta::Change],
        causes: Option<&[u8]>,
    ) -> Result<Option<i64>, String> {
        let json = serde_json::to_vec(changes).map_err(|err| err.to_string())?;
        let summary = export.summary();
        let guard = self.lock();
        let db = guard.as_ref().map_err(Clone::clone)?;
        db.append_batch(session, at, &summary, &export.content_hash, &json, causes)
            .map_err(|err| format!("{err:#}"))
    }

    /// Forgets the messages that led to the batches read over 30 days ago:
    /// on opening, and as each login settles.
    pub fn forget_old_causes(&self) {
        const KEPT_MS: i64 = 30 * 24 * 60 * 60 * 1000;
        let guard = self.lock();
        let Ok(db) = guard.as_ref() else {
            return;
        };
        match db.forget_causes(now_ms() - KEPT_MS) {
            Ok(0) => {}
            Ok(batches) => tracing::info!(batches, "old batch causes forgotten"),
            Err(err) => tracing::error!(error = %format!("{err:#}"), "forgetting causes failed"),
        }
    }

    /// Makes `json`, the export batch `batch` led to, the live point. Its
    /// head row.
    pub fn set_live(&self, batch: i64, json: String) -> Option<Snapshot> {
        *self.live() = Some(Live { batch, json });
        self.changed();
        let guard = self.lock();
        let head = guard.as_ref().ok()?.head(batch).unwrap_or_else(|err| {
            tracing::error!(error = %format!("{err:#}"), "reading a batch failed");
            None
        })?;
        Some(Snapshot {
            live: true,
            has_raw: true,
            ..head
        })
    }

    /// The live point is gone: a snapshot holds it now, or the login ended.
    /// Whether there was one.
    pub fn clear_live(&self) -> bool {
        let cleared = self.live().take().is_some() | self.clear_preview();
        if cleared {
            self.changed();
        }
        cleared
    }

    fn changed(&self) {
        self.revision
            .fetch_add(1, std::sync::atomic::Ordering::Release);
    }

    pub fn clear_preview(&self) -> bool {
        let had = self
            .preview
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
            .is_some();
        if had {
            self.changed();
        }
        had
    }

    pub fn preview(&self, session: i64, export: &Export, json: String) -> Option<Snapshot> {
        let mut slot = self.preview.lock().unwrap_or_else(|e| e.into_inner());
        if slot
            .as_ref()
            .is_some_and(|(_, _, hash)| *hash == export.content_hash)
        {
            return None;
        }
        let at = export.taken_at().unwrap_or_else(now_ms);
        // Keep ephemeral IDs well away from negated SQLite batch IDs and inside JS safe integers.
        let row = Snapshot {
            id: PREVIEW_LIMIT - now_ms(),
            taken_at: at,
            imported_at: now_ms(),
            uid: export.uid(),
            source: export.data.source.clone(),
            summary: export.summary(),
            has_raw: true,
            review: false,
            session: Some(session),
            played_until: None,
            live: true,
        };
        *slot = Some((row.clone(), json, export.content_hash));
        self.changed();
        Some(row)
    }
}

/// Every snapshot and every session's head row, newest first.
#[tauri::command]
pub async fn list_snapshots(storage: State<'_, Storage>) -> Result<Vec<Snapshot>, SnapshotError> {
    rows(&storage)
}

pub fn rows(storage: &Storage) -> Result<Vec<Snapshot>, SnapshotError> {
    let mut list = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.list().map_err(storage_error)?
    };
    if let Some(live) = storage.live().as_ref() {
        for row in list.iter_mut().filter(|row| row.id == -live.batch) {
            row.live = true;
            row.has_raw = true;
        }
    }
    if let Some((row, _, _)) = storage
        .preview
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        && list
            .iter()
            .any(|s| Some(s.id) == row.session && s.uid == row.uid)
    {
        list.retain(|s| s.id >= 0 || s.session != row.session);
        list.push(row.clone());
        list.sort_unstable_by_key(|s| std::cmp::Reverse((s.taken_at, s.id)));
    }
    Ok(list)
}

/// The original export of a snapshot, or `None` once it is no longer kept.
/// A head row's (negative id) is rebuilt, or the one held when it is live.
#[tauri::command]
pub async fn snapshot_export(
    storage: State<'_, Storage>,
    id: i64,
) -> Result<Option<String>, SnapshotError> {
    export_text(&storage, id)
}

pub fn export_text(storage: &Storage, id: i64) -> Result<Option<String>, SnapshotError> {
    if id < 0 {
        if let Some((row, json, _)) = storage
            .preview
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .as_ref()
            && row.id == id
        {
            return Ok(Some(json.clone()));
        }
        return head_export(storage, id);
    }
    let text = {
        let raw = {
            let guard = storage.lock();
            let db = guard
                .as_ref()
                .map_err(|err| SnapshotError::Storage(err.clone()))?;
            db.raw(id).map_err(storage_error)?
        };
        raw.map(String::from_utf8)
            .transpose()
            .map_err(|err| SnapshotError::Storage(err.to_string()))?
    };
    tracing::info!(bytes = text.as_ref().map(String::len), "export read");
    Ok(text)
}

fn head_export(storage: &Storage, id: i64) -> Result<Option<String>, SnapshotError> {
    let Some(batch) = id.checked_neg() else {
        return Ok(None);
    };
    if let Some(live) = storage.live().as_ref().filter(|live| live.batch == batch) {
        return Ok(Some(live.json.clone()));
    }
    // Only reading happens under the lock; the rebuild runs outside it.
    let parts = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.rebuild_parts(batch).map_err(storage_error)?
    };
    let Some(parts) = parts else {
        return Ok(None);
    };
    let batches = parts.batches.len();
    let text = account::delta::rebuild(
        &parts.base,
        parts.batches.iter().map(Vec::as_slice),
        parts.at,
        &parts.content_hash,
    )
    .map_err(|err| {
        tracing::error!(error = %err, batches, "rebuilding an export failed");
        SnapshotError::Storage(err.to_string())
    })?;
    tracing::info!(batches, "export rebuilt");
    Ok(Some(text))
}

/// An auto sync session's batches, oldest first: a JSON array of
/// `{id, at, changes}`, each `changes` as stored.
#[tauri::command]
pub async fn session_timeline(
    storage: State<'_, Storage>,
    session: i64,
) -> Result<String, SnapshotError> {
    let batches = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.timeline(session).map_err(storage_error)?
    };
    let mut json = String::from("[");
    for (index, batch) in batches.iter().enumerate() {
        if index > 0 {
            json.push(',');
        }
        let changes = std::str::from_utf8(&batch.changes)
            .map_err(|err| SnapshotError::Storage(err.to_string()))?;
        json.push_str(&format!(
            r#"{{"id":{},"at":{},"changes":{changes}}}"#,
            batch.id, batch.at
        ));
    }
    json.push(']');
    tracing::info!(batches = batches.len(), bytes = json.len(), "timeline read");
    Ok(json)
}

/// The log folder, under the data folder in both builds (portable: in
/// `app-data`).
#[tauri::command]
pub fn open_log_dir(app: tauri::AppHandle) -> Result<(), SnapshotError> {
    let dir = tauri::Manager::path(&app)
        .app_log_dir()
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))?;
    tauri_plugin_opener::open_path(&dir, None::<&str>)
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

#[tauri::command]
pub fn open_data_dir(storage: State<'_, Storage>) -> Result<(), SnapshotError> {
    tauri_plugin_opener::open_path(&storage.dir, None::<&str>)
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

/// The project's page (`repository` in the root Cargo.toml). The web page
/// passes no address, so this opens nothing else.
#[tauri::command]
pub fn open_homepage() -> Result<(), SnapshotError> {
    tauri_plugin_opener::open_url(env!("CARGO_PKG_REPOSITORY"), None::<&str>)
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// The Bilibili page the anecdotes guide is drawn from, credited on the
/// anecdotes page; fixed here like the homepage.
const TRAVELERS_TALES: &str = "https://www.bilibili.com/toy/genshin-travelers-tales";

#[tauri::command]
pub fn open_travelers_tales() -> Result<(), SnapshotError> {
    tauri_plugin_opener::open_url(TRAVELERS_TALES, None::<&str>)
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// The Lunar Arcana exchange site (BetterGI's); fixed here like the homepage.
const ARCANA_EXCHANGE: &str = "https://lunar.bettergi.com/";

/// Opens the exchange site with the Box code and UID after `#`, which the
/// browser keeps from the site's server; the site fills its import with them.
/// Without a code it opens the site alone.
#[tauri::command]
pub fn open_arcana_exchange(code: Option<String>, uid: Option<u64>) -> Result<(), SnapshotError> {
    let url = arcana_exchange_url(code.as_deref(), uid)
        .ok_or_else(|| SnapshotError::OpenLink("not a Box code".into()))?;
    tauri_plugin_opener::open_url(url, None::<&str>)
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// Only the Box code's own letters go into the address, so the page cannot
/// put anything else there.
fn arcana_exchange_url(code: Option<&str>, uid: Option<u64>) -> Option<String> {
    const LETTERS: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let Some(code) = code else {
        return Some(ARCANA_EXCHANGE.to_owned());
    };
    if code.is_empty() || code.len() > 64 || !code.bytes().all(|b| LETTERS.contains(&b)) {
        return None;
    }
    let uid = uid.map(|uid| format!("&uid={uid}")).unwrap_or_default();
    Some(format!(
        "{ARCANA_EXCHANGE}#import={code}{uid}&from=starfolio"
    ))
}

/// Video search, with its query parameter: Bilibili's for the Chinese UI,
/// YouTube's for the English one. The page passes only what to look for, such
/// as an achievement's name, so the addresses stay fixed here.
const BILIBILI_SEARCH: (&str, &str) = ("https://search.bilibili.com/all", "keyword");
const YOUTUBE_SEARCH: (&str, &str) = ("https://www.youtube.com/results", "search_query");

#[tauri::command]
pub fn open_video_search(keyword: String) -> Result<(), SnapshotError> {
    let url = video_search_url(&keyword, crate::text::is_english())?;
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>)
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

fn video_search_url(keyword: &str, english: bool) -> Result<reqwest::Url, SnapshotError> {
    let (address, query) = if english {
        YOUTUBE_SEARCH
    } else {
        BILIBILI_SEARCH
    };
    reqwest::Url::parse_with_params(address, [(query, keyword)])
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_search_keyword_stays_inside_the_query() {
        let url = video_search_url("a&b=c #d", false).expect("a fixed address parses");
        assert_eq!(url.host_str(), Some("search.bilibili.com"));
        assert_eq!(url.path(), "/all");
        let pairs: Vec<_> = url.query_pairs().into_owned().collect();
        assert_eq!(pairs, [("keyword".to_owned(), "a&b=c #d".to_owned())]);
        assert_eq!(url.fragment(), None);
    }

    #[test]
    fn the_english_ui_searches_youtube() {
        let url = video_search_url("a&b=c #d", true).expect("a fixed address parses");
        assert_eq!(url.host_str(), Some("www.youtube.com"));
        assert_eq!(url.path(), "/results");
        let pairs: Vec<_> = url.query_pairs().into_owned().collect();
        assert_eq!(pairs, [("search_query".to_owned(), "a&b=c #d".to_owned())]);
    }

    #[test]
    fn the_exchange_link_carries_only_a_box_code_and_uid() {
        assert_eq!(arcana_exchange_url(None, Some(1)).unwrap(), ARCANA_EXCHANGE);
        assert_eq!(
            arcana_exchange_url(Some("J7BG8AK4AALH4"), Some(112_345_678)).unwrap(),
            "https://lunar.bettergi.com/#import=J7BG8AK4AALH4&uid=112345678&from=starfolio"
        );
        assert_eq!(
            arcana_exchange_url(Some("J7BG"), None).unwrap(),
            "https://lunar.bettergi.com/#import=J7BG&from=starfolio"
        );
        for bad in ["", "J7BG&uid=1", "j7bg", "J7B0", &"2".repeat(65)] {
            assert_eq!(arcana_exchange_url(Some(bad), None), None, "{bad}");
        }
    }
}

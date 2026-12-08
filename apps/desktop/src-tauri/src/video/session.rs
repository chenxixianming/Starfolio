// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Shared guide state: the account scope, the selected video and part, the
//! last observed playback sample, and the layout the native child occupies.
//! Locks are held only while reading or changing these fields; native calls
//! and database writes happen outside them.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::VideoError;
use super::history::{History, Row};

pub const VIDEO_LABEL: &str = "video";
pub const STATUS_EVENT: &str = "video://status";
pub const PLAYBACK_EVENT: &str = "video://playback";
pub const HISTORY_EVENT: &str = "video://history";
pub const ERROR_EVENT: &str = "video://error";
pub const ESCAPE_EVENT: &str = "video://escape";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum View {
    #[default]
    Home,
    Results,
    Watch,
    History,
    Login,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum IdentityState {
    #[default]
    Unknown,
    Guest,
    SignedIn,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub state: IdentityState,
    pub mid: Option<String>,
    pub name: Option<String>,
    pub avatar: Option<String>,
}

impl Identity {
    pub fn signed_in(mid: String, name: Option<String>, avatar: Option<String>) -> Self {
        Self {
            state: IdentityState::SignedIn,
            mid: Some(mid),
            name,
            avatar,
        }
    }

    pub fn guest() -> Self {
        Self {
            state: IdentityState::Guest,
            ..Self::default()
        }
    }

    pub(crate) fn same_account(&self, other: &Self) -> bool {
        self.state == other.state && self.mid == other.mid
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Search {
    pub query: String,
    pub page: u32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    pub cid: Option<String>,
    pub page: u32,
    pub title: String,
    pub duration_ms: i64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Current {
    pub bvid: String,
    pub part: u32,
    pub cid: Option<String>,
    pub title: String,
    pub author: String,
    pub cover: Option<String>,
    pub duration_ms: Option<i64>,
    pub completed: bool,
}

#[derive(Clone, Debug, Default)]
pub struct Sample {
    pub position: f64,
    pub duration: f64,
    pub paused: bool,
    pub ended: bool,
    pub rate: f64,
    pub volume: f64,
    pub cid: Option<String>,
    pub page: u32,
    pub parts: Vec<Part>,
    pub title: String,
    pub author: String,
    pub cover: Option<String>,
    pub ready: bool,
    pub events: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Playback {
    pub bvid: String,
    pub part: u32,
    pub cid: Option<String>,
    pub title: String,
    pub author: String,
    pub cover: Option<String>,
    pub position: f64,
    pub duration: f64,
    pub paused: bool,
    pub ended: bool,
    pub rate: f64,
    pub volume: f64,
    pub completed: bool,
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Clone, Debug)]
pub struct PendingResume {
    pub position: f64,
    pub part: u32,
    pub cid: Option<String>,
    pub attempts: u8,
    pub verified_after: Option<u128>,
}

#[derive(Default)]
pub struct Inner {
    pub generation: u64,
    pub view: View,
    pub identity: Identity,
    pub account_key: String,
    pub search: Option<Search>,
    pub current: Option<Current>,
    pub parts: Vec<Part>,
    pub last: Option<Sample>,
    pub pending_resume: Option<PendingResume>,
    pub resume_blocked: Option<f64>,
    pub login_return: Option<String>,
    pub login_view: View,
    pub login_had_child: bool,
    pub started: bool,
    pub active: bool,
    pub visible: bool,
    pub layout: Option<Rect>,
    pub last_layout_revision: u64,
    pub last_saved_at_ms: i64,
    pub last_saved_key: Option<String>,
    pub last_saved_position: f64,
    pub suppressed: HashSet<(String, String)>,
    pub suppress_all: bool,
    pub history_epoch: u64,
    pub last_error: Option<&'static str>,
    pub last_promoted: Option<(String, u32, String)>,
}

impl Inner {
    pub fn account(&self) -> &str {
        &self.account_key
    }

    pub fn part_key(&self) -> Option<String> {
        let current = self.current.as_ref()?;
        Some(match &current.cid {
            Some(cid) => format!("cid:{cid}"),
            None => format!("p:{}", current.part),
        })
    }

    pub fn playback(&self) -> Option<Playback> {
        let current = self.current.as_ref()?;
        let sample = self.last.as_ref();
        Some(Playback {
            bvid: current.bvid.clone(),
            part: current.part,
            cid: current.cid.clone(),
            title: current.title.clone(),
            author: current.author.clone(),
            cover: current.cover.clone(),
            position: sample.map_or(0.0, |sample| sample.position),
            duration: sample.map_or(0.0, |sample| sample.duration),
            paused: sample.is_none_or(|sample| sample.paused),
            ended: sample.is_some_and(|sample| sample.ended) || current.completed,
            rate: sample.map_or(1.0, |sample| sample.rate),
            volume: sample.map_or(1.0, |sample| sample.volume),
            completed: current.completed,
        })
    }

    fn set_identity(&mut self, identity: Identity) -> bool {
        if self.identity.same_account(&identity) {
            self.identity = identity;
            return false;
        }
        self.identity = identity;
        let mid = self.identity.mid.clone();
        self.account_key = match (self.identity.state, mid) {
            (IdentityState::SignedIn, Some(mid)) => format!("mid:{mid}"),
            _ => "guest".to_owned(),
        };
        self.history_epoch = self.history_epoch.wrapping_add(1);
        self.current = None;
        self.parts.clear();
        self.last = None;
        self.pending_resume = None;
        self.resume_blocked = None;
        self.started = false;
        true
    }
}

pub struct HistoryState {
    pub history: Option<History>,
    pub error: Option<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub generation: u64,
    pub view: View,
    pub identity: Identity,
    pub search: Option<Search>,
    pub current: Option<Current>,
    pub parts: Vec<Part>,
    pub playback: Option<Playback>,
    pub resume_blocked: Option<f64>,
    pub error: Option<&'static str>,
    pub history_error: Option<&'static str>,
}

pub struct Video {
    pub inner: Mutex<Inner>,
    pub history: Mutex<HistoryState>,
    pub poll_epoch: AtomicU64,
    pub profile_dir: Option<PathBuf>,
}

impl Video {
    /// Opens the local database; a failure leaves playback usable and reports
    /// `HISTORY_IO` through the status instead of failing startup.
    pub fn new(app: &AppHandle) -> Self {
        let root = video_root(app);
        let profile_dir = root.as_ref().map(|root| {
            if let Err(err) = std::fs::create_dir_all(root) {
                tracing::warn!(error = %err, "could not create the video data directory");
            }
            root.join("webview")
        });
        let history = root.as_ref().and_then(|root| {
            let path = root.join("video_history.db");
            match History::open(&path) {
                Ok(history) => Some(history),
                Err(err) => {
                    tracing::warn!(error = %err, "could not open the video history");
                    None
                }
            }
        });
        let error = if history.is_none() {
            Some("HISTORY_IO")
        } else {
            None
        };
        Self {
            inner: Mutex::new(Inner {
                account_key: "guest".to_owned(),
                ..Inner::default()
            }),
            history: Mutex::new(HistoryState { history, error }),
            poll_epoch: AtomicU64::new(0),
            profile_dir,
        }
    }

    pub fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|err| err.into_inner())
    }

    pub fn history_error(&self) -> Option<&'static str> {
        self.history
            .lock()
            .unwrap_or_else(|err| err.into_inner())
            .error
    }

    pub fn status(&self) -> Status {
        let history_error = self.history_error();
        let inner = self.lock();
        Status {
            generation: inner.generation,
            view: inner.view,
            identity: inner.identity.clone(),
            search: inner.search.clone(),
            current: inner.current.clone(),
            parts: inner.parts.clone(),
            playback: inner.playback(),
            resume_blocked: inner.resume_blocked,
            error: inner.last_error,
            history_error,
        }
    }

    pub fn next_poll_epoch(&self) -> u64 {
        self.poll_epoch.fetch_add(1, Ordering::SeqCst) + 1
    }

    pub fn poll_epoch(&self) -> u64 {
        self.poll_epoch.load(Ordering::SeqCst)
    }

    pub fn apply_identity(&self, identity: Identity) -> bool {
        let mut inner = self.lock();
        inner.set_identity(identity)
    }

    pub fn save_current(&self, force: bool) {
        let (account, row) = {
            let inner = self.lock();
            if inner.identity.state == IdentityState::Unknown {
                return;
            }
            if inner.suppress_all {
                return;
            }
            let Some(current) = inner.current.as_ref() else {
                return;
            };
            let Some(last) = inner.last.as_ref() else {
                return;
            };
            if !inner.started || last.position <= 0.0 {
                return;
            }
            let part_key = match &current.cid {
                Some(cid) => format!("cid:{cid}"),
                None => format!("p:{}", current.part),
            };
            if inner
                .suppressed
                .contains(&(current.bvid.clone(), part_key.clone()))
            {
                return;
            }
            if !force {
                let same_part = inner.last_saved_key.as_deref() == Some(&part_key);
                let close_in_time = now_ms().saturating_sub(inner.last_saved_at_ms) < 5_000;
                if same_part && close_in_time {
                    return;
                }
            }
            let duration = (last.duration > 0.0).then(|| (last.duration * 1000.0).round() as i64);
            let part_title = inner
                .parts
                .iter()
                .find(|part| part.page == current.part)
                .map(|part| part.title.clone())
                .unwrap_or_default();
            (
                inner.account().to_owned(),
                Row {
                    bvid: current.bvid.clone(),
                    part_key,
                    cid: current.cid.clone(),
                    page_no: current.part,
                    title: if last.title.is_empty() {
                        current.title.clone()
                    } else {
                        last.title.clone()
                    },
                    part_title,
                    author: if last.author.is_empty() {
                        current.author.clone()
                    } else {
                        last.author.clone()
                    },
                    cover_url: current.cover.clone().or_else(|| last.cover.clone()),
                    position_ms: (last.position * 1000.0).round() as i64,
                    duration_ms: duration.or(current.duration_ms),
                    completed: current.completed || last.ended,
                    watched_at_ms: now_ms(),
                },
            )
        };
        let epoch = self.lock().history_epoch;
        if let Err(err) = self.upsert(&account, &row, epoch) {
            let mut inner = self.lock();
            inner.last_error = Some(err);
        }
    }

    fn upsert(&self, account: &str, row: &Row, epoch: u64) -> Result<(), &'static str> {
        let mut history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_mut() else {
            return Err("HISTORY_IO");
        };
        {
            let inner = self.lock();
            if inner.history_epoch != epoch
                || inner.suppress_all
                || inner
                    .suppressed
                    .contains(&(row.bvid.clone(), row.part_key.clone()))
            {
                return Ok(());
            }
        }
        store.upsert(account, row).map_err(|err| {
            tracing::warn!(error = %err, "could not save video history");
            history.error = Some("HISTORY_IO");
            "HISTORY_IO"
        })?;
        history.error = None;
        let mut inner = self.lock();
        inner.last_error = None;
        inner.last_saved_key = Some(row.part_key.clone());
        inner.last_saved_position = row.position_ms as f64 / 1000.0;
        inner.last_saved_at_ms = now_ms();
        Ok(())
    }

    /// Saves off the UI thread, used when the window hides. The command that
    /// hides may be on the event loop, so the database write is queued.
    pub fn save_async(&self, app: &AppHandle) {
        let app = app.clone();
        let spawned = std::thread::Builder::new()
            .name("starfolio-video-save".to_owned())
            .spawn(move || {
                if let Some(video) = app.try_state::<Video>() {
                    video.save_current(true);
                }
            });
        if let Err(err) = spawned {
            tracing::warn!(error = %err, "could not queue a video progress save");
        }
    }

    pub fn list(
        &self,
        limit: u32,
        unfinished: bool,
        cursor: Option<i64>,
    ) -> Result<Vec<Row>, VideoError> {
        let account = {
            let inner = self.lock();
            if inner.identity.state == IdentityState::Unknown {
                return Err(VideoError::new("IDENTITY_UNKNOWN"));
            }
            inner.account().to_owned()
        };
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store
            .list(&account, limit, unfinished, cursor)
            .map_err(|err| {
                tracing::warn!(error = %err, "could not read video history");
                VideoError::new("HISTORY_IO")
            })
    }

    pub fn remove(&self, bvid: &str, part_key: &str) -> Result<(), VideoError> {
        let account = {
            let mut inner = self.lock();
            if inner.identity.state == IdentityState::Unknown {
                return Err(VideoError::new("IDENTITY_UNKNOWN"));
            }
            inner
                .suppressed
                .insert((bvid.to_owned(), part_key.to_owned()));
            inner.history_epoch = inner.history_epoch.wrapping_add(1);
            inner.account().to_owned()
        };
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store.remove(&account, bvid, part_key).map_err(|err| {
            tracing::warn!(error = %err, "could not remove video history");
            VideoError::new("HISTORY_IO")
        })
    }

    pub fn clear(&self) -> Result<(), VideoError> {
        let account = {
            let mut inner = self.lock();
            if inner.identity.state == IdentityState::Unknown {
                return Err(VideoError::new("IDENTITY_UNKNOWN"));
            }
            inner.suppress_all = true;
            inner.suppressed.clear();
            inner.history_epoch = inner.history_epoch.wrapping_add(1);
            inner.account().to_owned()
        };
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store.clear(&account).map_err(|err| {
            tracing::warn!(error = %err, "could not clear video history");
            VideoError::new("HISTORY_IO")
        })
    }

    pub fn get(&self, bvid: &str, part_key: &str) -> Result<Option<Row>, VideoError> {
        let (account, known) = {
            let inner = self.lock();
            (
                inner.account().to_owned(),
                inner.identity.state != IdentityState::Unknown,
            )
        };
        if !known {
            return Err(VideoError::new("IDENTITY_UNKNOWN"));
        }
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store.get(&account, bvid, part_key).map_err(|err| {
            tracing::warn!(error = %err, "could not read video history");
            VideoError::new("HISTORY_IO")
        })
    }

    pub fn latest(&self, bvid: &str) -> Result<Option<Row>, VideoError> {
        let (account, known) = {
            let inner = self.lock();
            (
                inner.account().to_owned(),
                inner.identity.state != IdentityState::Unknown,
            )
        };
        if !known {
            return Err(VideoError::new("IDENTITY_UNKNOWN"));
        }
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store.latest_for_bvid(&account, bvid).map_err(|err| {
            tracing::warn!(error = %err, "could not read video history");
            VideoError::new("HISTORY_IO")
        })
    }

    pub fn for_page(&self, bvid: &str, page: u32) -> Result<Option<Row>, VideoError> {
        let (account, known) = {
            let inner = self.lock();
            (
                inner.account().to_owned(),
                inner.identity.state != IdentityState::Unknown,
            )
        };
        if !known {
            return Err(VideoError::new("IDENTITY_UNKNOWN"));
        }
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        let Some(store) = history.history.as_ref() else {
            return Err(VideoError::new("HISTORY_IO"));
        };
        store.for_page(&account, bvid, page).map_err(|err| {
            tracing::warn!(error = %err, "could not read video history");
            VideoError::new("HISTORY_IO")
        })
    }

    pub fn promote(&self, bvid: &str, page: u32, cid: &str) {
        let account = self.lock().account().to_owned();
        let history = self.history.lock().unwrap_or_else(|err| err.into_inner());
        if let Some(store) = history.history.as_ref()
            && let Err(err) = store.promote(&account, bvid, page, cid)
        {
            tracing::warn!(error = %err, "could not promote a video part");
        }
    }
}

/// The guide's own folder next to the app's local data folder, not inside it.
/// A game-data move moves the app folder; the Bilibili profile and local
/// history must stay put. In portable mode app-local data is redirected, so
/// this sibling stays inside the portable tree.
fn video_root(app: &AppHandle) -> Option<PathBuf> {
    let local = app.path().app_local_data_dir().ok()?;
    let parent = local.parent()?;
    Some(parent.join(format!("{}-video", app.config().identifier)))
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX)
        })
}

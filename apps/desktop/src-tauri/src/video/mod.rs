// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Bilibili guide viewer. Rust owns the child webview, navigation policy,
//! account scope, playback samples and local history; React owns the local
//! shell, search box, history lists and controls. The remote page owns the
//! credentials, video delivery and verification.
//!
//! The module is registered only on Windows. Tests compile it on other hosts
//! so the URL, history and adapter checks stay runnable without a Windows VM.

#![cfg_attr(not(windows), allow(dead_code))]

mod history;
mod host;
mod navigation;
mod player;
mod session;

use serde::Serialize;
use tauri::{AppHandle, Manager, State, Webview};

use crate::events;
pub use session::Video;
use session::{
    Current, HISTORY_EVENT, Identity, PendingResume, Rect, STATUS_EVENT, Search, Status, View,
};

pub use history::Row;

/// A stable error code; the Chinese wording lives in the frontend dictionary.
#[derive(Debug, Serialize)]
pub struct VideoError {
    kind: &'static str,
    message: &'static str,
}

impl VideoError {
    pub fn new(kind: &'static str) -> Self {
        Self {
            kind,
            message: kind,
        }
    }

    pub fn kind(&self) -> &'static str {
        self.kind
    }
}

impl std::fmt::Display for VideoError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(self.kind)
    }
}

impl std::error::Error for VideoError {}

/// Only the trusted main renderer may drive the viewer. The caller comes from
/// Tauri, never from the payload.
fn trusted(webview: &Webview) -> Result<(), VideoError> {
    if webview.label() != "main" || webview.window().label() != "main" {
        return Err(VideoError::new("UNTRUSTED_CALLER"));
    }
    let url = webview
        .url()
        .map_err(|_| VideoError::new("UNTRUSTED_CALLER"))?;
    let host = url.host_str().unwrap_or_default();
    let local = match url.scheme() {
        "tauri" => host == "localhost",
        "http" | "https" => {
            host == "tauri.localhost" || (cfg!(debug_assertions) && host == "localhost")
        }
        _ => false,
    };
    if !local {
        return Err(VideoError::new("UNTRUSTED_CALLER"));
    }
    Ok(())
}

fn emit_status(app: &AppHandle, video: &Video) {
    let _ = events::emit_main(app, STATUS_EVENT, video.status());
}

fn emit_history(app: &AppHandle) {
    let _ = events::emit_main(app, HISTORY_EVENT, ());
}

fn apply_layout(app: &AppHandle, video: &Video) -> Result<(), VideoError> {
    let (rect, visible) = {
        let inner = video.lock();
        (inner.layout.unwrap_or_default(), inner.visible)
    };
    host::apply(app, rect, visible)
}

#[tauri::command]
pub fn video_status(webview: Webview, video: State<'_, Video>) -> Result<Status, VideoError> {
    trusted(&webview)?;
    Ok(video.status())
}

#[tauri::command]
pub async fn video_search(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    keyword: String,
    page: Option<u32>,
) -> Result<Status, VideoError> {
    trusted(&webview)?;
    let page = page.unwrap_or(1).clamp(1, 50);
    let url = navigation::search_url(&keyword, page)?;
    let was_watch = video.lock().view == View::Watch;
    if was_watch {
        video.save_current(true);
    }
    {
        let mut inner = video.lock();
        inner.generation = inner.generation.wrapping_add(1);
        inner.view = View::Results;
        inner.search = Some(Search {
            query: keyword.trim().to_owned(),
            page,
        });
        inner.current = None;
        inner.parts.clear();
        inner.last = None;
        inner.pending_resume = None;
        inner.resume_blocked = None;
        inner.started = false;
        inner.active = true;
        inner.last_error = None;
        inner.login_return = None;
        inner.suppress_all = false;
        inner.suppressed.clear();
    }
    let child = host::ensure(&app, &video, url.clone(), false)?;
    if child.url().ok().as_ref() != Some(&url) {
        host::navigate(&app, url)?;
    }
    apply_layout(&app, &video)?;
    player::start(app.clone());
    emit_status(&app, &video);
    Ok(video.status())
}

#[tauri::command]
pub async fn video_open(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    bvid: String,
    part: Option<u32>,
) -> Result<Status, VideoError> {
    trusted(&webview)?;
    if !navigation::valid_bvid(&bvid) {
        return Err(VideoError::new("INVALID_INPUT"));
    }
    let was_watch = video.lock().view == View::Watch;
    if was_watch {
        video.save_current(true);
    }
    let latest = video.latest(&bvid).ok().flatten();
    let page = part
        .or_else(|| latest.as_ref().map(|row| row.page_no))
        .unwrap_or(1)
        .clamp(1, 2000);
    let resume_row = video
        .for_page(&bvid, page)
        .ok()
        .flatten()
        .or_else(|| video.get(&bvid, &format!("p:{page}")).ok().flatten())
        .or_else(|| latest.filter(|row| row.page_no == page));
    let resume = resume_row.as_ref().map(|row| {
        (
            row.cid.clone(),
            row.title.clone(),
            row.author.clone(),
            row.cover_url.clone(),
            row.duration_ms,
            row.completed,
            row.position_ms,
        )
    });
    let url = navigation::watch_url(&bvid, page)?;
    {
        let mut inner = video.lock();
        inner.generation = inner.generation.wrapping_add(1);
        inner.view = View::Watch;
        inner.current = Some(Current {
            bvid: bvid.clone(),
            part: page,
            cid: resume.as_ref().and_then(|row| row.0.clone()),
            title: resume.as_ref().map(|row| row.1.clone()).unwrap_or_default(),
            author: resume.as_ref().map(|row| row.2.clone()).unwrap_or_default(),
            cover: resume.as_ref().and_then(|row| row.3.clone()),
            duration_ms: resume.as_ref().and_then(|row| row.4),
            completed: false,
        });
        inner.parts.clear();
        inner.last = None;
        inner.started = false;
        inner.active = true;
        inner.resume_blocked = None;
        inner.login_return = None;
        inner.suppress_all = false;
        if let Some((cid, _, _, _, _, completed, position)) = resume {
            let target = if completed {
                0.0
            } else {
                position as f64 / 1000.0
            };
            inner.pending_resume = (target > 1.0).then(|| PendingResume {
                position: target,
                part: page,
                cid,
                attempts: 0,
                verified_after: None,
            });
        } else {
            inner.pending_resume = None;
        }
        inner.last_error = None;
        let part_key = format!("p:{page}");
        inner.suppressed.remove(&(bvid.clone(), part_key));
        if let Some(cid) = inner
            .current
            .as_ref()
            .and_then(|current| current.cid.clone())
        {
            inner
                .suppressed
                .remove(&(bvid.clone(), format!("cid:{cid}")));
        }
    }
    let child = host::ensure(&app, &video, url.clone(), true)?;
    if child.url().ok().as_ref() != Some(&url) {
        host::navigate(&app, url)?;
    }
    apply_layout(&app, &video)?;
    player::start(app.clone());
    emit_status(&app, &video);
    Ok(video.status())
}

#[tauri::command]
pub async fn video_login(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
) -> Result<Status, VideoError> {
    trusted(&webview)?;
    let (view, current, search) = {
        let inner = video.lock();
        (inner.view, inner.current.clone(), inner.search.clone())
    };
    let had_child = app.get_webview(session::VIDEO_LABEL).is_some();
    if view == View::Login && had_child {
        return Ok(video.status());
    }
    let retry = if view == View::Login {
        let inner = video.lock();
        inner
            .login_return
            .clone()
            .map(|return_to| (inner.login_view, return_to))
    } else {
        None
    };
    if view == View::Watch {
        video.save_current(true);
    }
    let return_to = if let Some(current) = current {
        navigation::watch_url(&current.bvid, current.part)
            .ok()
            .map(|url| url.to_string())
    } else if let Some(search) = search {
        navigation::search_url(&search.query, search.page)
            .ok()
            .map(|url| url.to_string())
    } else {
        None
    }
    .or_else(|| Some(navigation::HOME.to_owned()));
    {
        let mut inner = video.lock();
        if let Some((login_view, login_return)) = retry {
            inner.login_view = login_view;
            inner.login_return = Some(login_return);
        } else {
            inner.login_view = view;
            inner.login_return = return_to;
        }
        inner.login_had_child = false;
        inner.view = View::Login;
        inner.active = true;
        inner.last_error = None;
    }
    let url = tauri::Url::parse(navigation::LOGIN).map_err(|_| VideoError::new("INVALID_INPUT"))?;
    let child = host::ensure(&app, &video, url.clone(), true)?;
    if child.url().ok().as_ref() != Some(&url) {
        host::navigate(&app, url)?;
    }
    apply_layout(&app, &video)?;
    player::start(app.clone());
    emit_status(&app, &video);
    Ok(video.status())
}

#[tauri::command]
pub async fn video_logout(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
) -> Result<Status, VideoError> {
    trusted(&webview)?;
    video.save_current(true);
    host::close(&app);
    video.next_poll_epoch();
    if let Some(dir) = video.profile_dir.clone() {
        let mut removed = false;
        for _ in 0..3 {
            if std::fs::remove_dir_all(&dir).is_ok() {
                removed = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(300));
        }
        if !removed && dir.exists() {
            tracing::warn!("could not clear the video web profile");
            return Err(VideoError::new("LOGOUT_FAILED"));
        }
    }
    {
        let mut inner = video.lock();
        inner.generation = inner.generation.wrapping_add(1);
        inner.view = View::Home;
        inner.identity = Identity::guest();
        inner.account_key = "guest".to_owned();
        inner.current = None;
        inner.parts.clear();
        inner.last = None;
        inner.pending_resume = None;
        inner.resume_blocked = None;
        inner.started = false;
        inner.active = false;
        inner.visible = false;
        inner.login_return = None;
        inner.history_epoch = inner.history_epoch.wrapping_add(1);
        inner.suppress_all = false;
        inner.suppressed.clear();
        inner.last_error = None;
    }
    emit_history(&app);
    emit_status(&app, &video);
    Ok(video.status())
}

#[tauri::command]
pub fn video_layout(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    generation: u64,
    revision: u64,
    visible: bool,
    rect: Option<Rect>,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    {
        let mut inner = video.lock();
        if generation != inner.generation {
            return Ok(());
        }
        if revision <= inner.last_layout_revision {
            return Ok(());
        }
        inner.last_layout_revision = revision;
        inner.layout = rect;
        inner.visible = visible && rect.is_some();
        inner.active = inner.visible;
    }
    apply_layout(&app, &video)
}

#[tauri::command]
pub fn video_control(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    generation: u64,
    action: player::Action,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    let action = action.checked()?;
    {
        let inner = video.lock();
        if generation != inner.generation {
            return Err(VideoError::new("STALE_GENERATION"));
        }
    }
    {
        let mut inner = video.lock();
        inner.active = true;
        if matches!(&action, player::Action::Play) {
            inner.pending_resume = None;
            inner.resume_blocked = None;
            inner.suppress_all = false;
            let key = inner.current.as_ref().map(|current| {
                (
                    current.bvid.clone(),
                    match &current.cid {
                        Some(cid) => format!("cid:{cid}"),
                        None => format!("p:{}", current.part),
                    },
                )
            });
            if let Some(key) = key {
                inner.suppressed.remove(&key);
            }
        }
        if matches!(
            &action,
            player::Action::SeekBy { .. } | player::Action::SeekTo { .. }
        ) {
            inner.pending_resume = None;
            inner.resume_blocked = None;
        }
    }
    host::eval(&app, action.script())?;
    emit_status(&app, &video);
    Ok(())
}

#[tauri::command]
pub async fn video_leave(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    generation: u64,
    reason: String,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    {
        let inner = video.lock();
        if generation != inner.generation {
            return Ok(());
        }
    }
    let exit = reason == "exit";
    {
        let mut inner = video.lock();
        inner.active = false;
        inner.visible = false;
    }
    let _ = host::eval(&app, player::Action::Pause.script());
    video.save_current(true);
    emit_history(&app);
    host::hide(&app);
    if exit {
        host::close(&app);
        video.next_poll_epoch();
    }
    emit_status(&app, &video);
    Ok(())
}

#[tauri::command]
pub async fn video_back(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    generation: u64,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    {
        let inner = video.lock();
        if generation != inner.generation {
            return Err(VideoError::new("STALE_GENERATION"));
        }
    }
    video.save_current(true);
    let _ = host::eval(&app, player::Action::Pause.script());
    let (return_to, back) = {
        let mut inner = video.lock();
        let login = inner.login_return.take();
        inner.view = if login.is_some() {
            inner.login_view
        } else if inner.search.is_some() {
            View::Results
        } else {
            View::Home
        };
        let back = login.is_none() || inner.login_had_child;
        inner.active = true;
        inner.pending_resume = None;
        inner.resume_blocked = None;
        inner.login_had_child = false;
        (login, back)
    };
    if back {
        let _ = host::eval(&app, "history.back()".to_owned());
    } else if let Some(return_to) = return_to
        && let Ok(url) = tauri::Url::parse(&return_to)
    {
        let _ = host::replace(&app, url);
    }
    emit_history(&app);
    emit_status(&app, &video);
    Ok(())
}

#[tauri::command]
pub async fn video_history_list(
    webview: Webview,
    video: State<'_, Video>,
    cursor: Option<i64>,
    limit: Option<u32>,
    unfinished: Option<bool>,
) -> Result<Vec<Row>, VideoError> {
    trusted(&webview)?;
    video.list(
        limit.unwrap_or(50).clamp(1, 50),
        unfinished.unwrap_or(false),
        cursor,
    )
}

#[tauri::command]
pub async fn video_history_remove(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
    bvid: String,
    part_key: String,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    let valid_part = part_key
        .strip_prefix("cid:")
        .or_else(|| part_key.strip_prefix("p:"))
        .is_some_and(|value| {
            !value.is_empty()
                && value.len() <= 24
                && value.bytes().all(|byte| byte.is_ascii_digit())
        });
    if !navigation::valid_bvid(&bvid) || part_key.len() > 64 || !valid_part {
        return Err(VideoError::new("INVALID_INPUT"));
    }
    video.remove(&bvid, &part_key)?;
    emit_history(&app);
    emit_status(&app, &video);
    Ok(())
}

#[tauri::command]
pub async fn video_history_clear(
    app: AppHandle,
    webview: Webview,
    video: State<'_, Video>,
) -> Result<(), VideoError> {
    trusted(&webview)?;
    video.clear()?;
    emit_history(&app);
    emit_status(&app, &video);
    Ok(())
}

/// Called from the tray/minimize path; never from ordinary focus loss.
pub fn on_main_hidden(app: &AppHandle) {
    player::pause_for_hidden(app);
}

/// The window is visible again: put the still-paused child back at its slot.
pub fn on_main_shown(app: &AppHandle) {
    let Some(video) = app.try_state::<Video>() else {
        return;
    };
    let (rect, visible) = {
        let mut inner = video.lock();
        let visible = inner.visible;
        inner.active = visible;
        (inner.layout.unwrap_or_default(), visible)
    };
    if visible {
        let _ = host::apply(app, rect, true);
    }
}

/// Bounded flush on app exit, then the child goes away.
pub fn shutdown(app: &AppHandle) {
    let Some(video) = app.try_state::<Video>() else {
        return;
    };
    video.save_current(true);
    host::close(app);
    video.next_poll_epoch();
}

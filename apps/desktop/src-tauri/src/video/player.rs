// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The Bilibili page adapter and the one outstanding poll. All page reads are
//! fixed scripts; the host never accepts JavaScript, URLs or HTML from the
//! page. Results are bounded and checked before they reach the local UI.

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Webview};

use super::session::{
    Current, ESCAPE_EVENT, HISTORY_EVENT, Identity, PLAYBACK_EVENT, Part, STATUS_EVENT, Sample,
    VIDEO_LABEL, Video, View, now_ms,
};
use super::{VideoError, host, navigation};
use crate::events;

const STATE_SCRIPT: &str = include_str!("adapters/state.js");
const PRESENTATION_SCRIPT: &str = include_str!("adapters/presentation.js");
const CONTROL_SCRIPT: &str = include_str!("adapters/control.js");
const POLL: Duration = Duration::from_millis(1_000);
const CALLBACK_TIMEOUT: Duration = Duration::from_millis(1_500);
const RESUME_VERIFY_MS: u128 = 2_000;
const MAX_PARTS: usize = 500;
const MAX_EVENTS: usize = 50;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Action {
    Play,
    Pause,
    SeekBy { seconds: f64 },
    SeekTo { seconds: f64 },
    Rate { value: f64 },
    Volume { value: f64 },
}

impl Action {
    pub fn checked(self) -> Result<Self, VideoError> {
        match &self {
            Self::SeekBy { seconds } | Self::SeekTo { seconds } => {
                if !seconds.is_finite() || seconds.abs() > 86_400.0 {
                    return Err(VideoError::new("INVALID_INPUT"));
                }
            }
            Self::Rate { value } => {
                if !value.is_finite() || !(0.25..=4.0).contains(value) {
                    return Err(VideoError::new("INVALID_INPUT"));
                }
            }
            Self::Volume { value } => {
                if !value.is_finite() || !(0.0..=1.0).contains(value) {
                    return Err(VideoError::new("INVALID_INPUT"));
                }
            }
            Self::Play | Self::Pause => {}
        }
        Ok(self)
    }

    pub fn script(&self) -> String {
        let json =
            serde_json::to_string(self).unwrap_or_else(|_| "{\"type\":\"pause\"}".to_owned());
        CONTROL_SCRIPT.replace("__STARFOLIO_ACTION__", &json)
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    version: u32,
    kind: String,
    url: String,
    identity: IdentityPayload,
    search: Option<SearchPayload>,
    player: Option<PlayerPayload>,
    #[serde(default)]
    escape: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct IdentityPayload {
    mid: String,
    name: String,
    face: String,
    #[serde(default)]
    ready: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SearchPayload {
    ready: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlayerPayload {
    ready: bool,
    bvid: String,
    p: u32,
    cid: String,
    title: String,
    author: String,
    cover: String,
    position: f64,
    duration: f64,
    paused: bool,
    ended: bool,
    rate: f64,
    volume: f64,
    seekable: Option<[f64; 2]>,
    #[serde(default)]
    parts: Vec<PartPayload>,
    #[serde(default)]
    events: Vec<EventPayload>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PartPayload {
    cid: String,
    page: u32,
    title: String,
    duration: f64,
}

#[derive(Debug, Deserialize)]
struct EventPayload {
    #[serde(rename = "type")]
    kind: String,
    at: f64,
}

/// Starts the poll for a newly created child. A later child or a close bumps
/// the epoch and makes this loop exit.
pub fn start(app: AppHandle) {
    let epoch = app.state::<Video>().next_poll_epoch();
    let spawned = thread::Builder::new()
        .name("starfolio-video".to_owned())
        .spawn(move || run(app, epoch));
    if let Err(err) = spawned {
        tracing::warn!(error = %err, "could not start the video poll");
    }
}

fn run(app: AppHandle, epoch: u64) {
    let mut last_url = String::new();
    let mut search_waited = 0u8;
    let mut watch_waited = 0u8;
    let mut last_error: Option<&'static str> = None;
    loop {
        thread::sleep(POLL);
        let Some(video) = app.try_state::<Video>() else {
            break;
        };
        if video.poll_epoch() != epoch {
            break;
        }
        let active = video.lock().active;
        if !active {
            continue;
        }
        let Some(webview) = app.get_webview(VIDEO_LABEL) else {
            continue;
        };
        let Some(snapshot) = eval_snapshot(&webview) else {
            continue;
        };
        if video.poll_epoch() != epoch {
            break;
        }
        if snapshot.url != last_url {
            last_url = snapshot.url.clone();
            search_waited = 0;
            watch_waited = 0;
            let _ = host::eval(&app, PRESENTATION_SCRIPT.to_owned());
        }
        if snapshot.escape {
            let _ = events::emit_main(&app, ESCAPE_EVENT, ());
        }

        if snapshot.kind == "challenge" {
            // Verification must be completed by the official page; never
            // navigate away from it, even when a session is already present.
            continue;
        }

        if let Some(identity) = identity_from(&snapshot) {
            let changed = {
                let inner = video.lock();
                !inner.identity.same_account(&identity)
            };
            if changed {
                // Save the old account's last sample before the scope changes.
                video.save_current(true);
                video.apply_identity(identity);
                let _ = host::eval(&app, Action::Pause.script());
                let _ = events::emit_main(&app, HISTORY_EVENT, ());
                emit_status(&app, &video);
            }
        }

        let effective_identity = video.lock().identity.clone();
        let login_return = if effective_identity.state == super::session::IdentityState::SignedIn {
            let mut inner = video.lock();
            Some((inner.login_return.take(), inner.login_view))
        } else {
            None
        };
        if let Some((Some(return_to), view)) = login_return {
            if let Ok(url) = tauri::Url::parse(&return_to) {
                video.lock().view = view;
                let _ = host::replace(&app, url);
                emit_status(&app, &video);
                continue;
            }
        }
        if snapshot.kind == "login" {
            continue;
        }

        match snapshot.kind.as_str() {
            "search" => {
                let was_watch = {
                    let inner = video.lock();
                    inner.view == View::Watch
                };
                if was_watch {
                    video.save_current(true);
                    let _ = events::emit_main(&app, HISTORY_EVENT, ());
                }
                {
                    let mut inner = video.lock();
                    if inner.view != View::Login {
                        inner.view = View::Results;
                    }
                    inner.last_error = None;
                }
                if snapshot.search.as_ref().is_some_and(|search| !search.ready) {
                    search_waited = search_waited.saturating_add(1);
                    if search_waited == 10 {
                        let mut inner = video.lock();
                        if inner.last_error != Some("SEARCH_UNAVAILABLE") {
                            inner.last_error = Some("SEARCH_UNAVAILABLE");
                            drop(inner);
                            last_error = Some("SEARCH_UNAVAILABLE");
                            emit_status(&app, &video);
                        }
                    }
                } else {
                    search_waited = 0;
                }
                continue;
            }
            "watch" => {}
            _ => {
                let mut inner = video.lock();
                if inner.login_return.is_some() {
                    // The official login page may briefly redirect elsewhere
                    // while it checks the new session; wait for the identity.
                    continue;
                }
                if inner.last_error != Some("NAVIGATION_BLOCKED") {
                    inner.last_error = Some("NAVIGATION_BLOCKED");
                    drop(inner);
                    last_error = Some("NAVIGATION_BLOCKED");
                    emit_status(&app, &video);
                }
                continue;
            }
        }

        let Some(player) = snapshot.player.as_ref() else {
            watch_waited = watch_waited.saturating_add(1);
            if watch_waited == 10 {
                let mut inner = video.lock();
                if inner.last_error != Some("MEDIA_UNAVAILABLE") {
                    inner.last_error = Some("MEDIA_UNAVAILABLE");
                    drop(inner);
                    last_error = Some("MEDIA_UNAVAILABLE");
                    emit_status(&app, &video);
                }
            }
            continue;
        };
        watch_waited = 0;
        if let Err(err) = check_player(player) {
            let mut inner = video.lock();
            if inner.last_error != Some(err.kind()) {
                inner.last_error = Some(err.kind());
                drop(inner);
                last_error = Some(err.kind());
                emit_status(&app, &video);
            }
            continue;
        }
        let error = apply_watch(&app, &video, player);
        if error != last_error {
            last_error = error;
            emit_status(&app, &video);
        }
    }
}

fn eval_snapshot(webview: &Webview) -> Option<Snapshot> {
    let (tx, rx) = mpsc::channel();
    webview
        .eval_with_callback(STATE_SCRIPT.to_owned(), move |value| {
            let _ = tx.send(value);
        })
        .ok()?;
    let text = rx.recv_timeout(CALLBACK_TIMEOUT).ok()?;
    // Tauri serializes the script's string result as a JSON string.
    let text = serde_json::from_str::<String>(&text).unwrap_or(text);
    parse_snapshot(&text).ok()
}

fn parse_snapshot(text: &str) -> Result<Snapshot, VideoError> {
    let snapshot: Snapshot =
        serde_json::from_str(text).map_err(|_| VideoError::new("PROGRESS_UNAVAILABLE"))?;
    if snapshot.version != 1 || snapshot.url.len() > 4096 {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if !snapshot.identity.mid.is_empty()
        && (snapshot.identity.mid.len() > 32
            || !snapshot
                .identity
                .mid
                .bytes()
                .all(|byte| byte.is_ascii_digit()))
    {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if snapshot.identity.name.len() > 120 || snapshot.identity.face.len() > 2048 {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if let Some(player) = &snapshot.player {
        check_player(player)?;
    }
    Ok(snapshot)
}

fn check_player(player: &PlayerPayload) -> Result<(), VideoError> {
    if !navigation::valid_bvid(&player.bvid) || !(1..=2000).contains(&player.p) {
        return Err(VideoError::new("MEDIA_UNAVAILABLE"));
    }
    if !player.cid.is_empty()
        && (player.cid.len() > 24 || !player.cid.bytes().all(|byte| byte.is_ascii_digit()))
    {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if player.title.len() > 300 || player.author.len() > 120 || player.cover.len() > 2048 {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if !finite_nonnegative(player.position)
        || !finite_nonnegative(player.duration)
        || !player.rate.is_finite()
        || !(0.25..=4.0).contains(&player.rate)
        || !player.volume.is_finite()
        || !(0.0..=1.0).contains(&player.volume)
    {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if let Some([start, end]) = player.seekable
        && (!start.is_finite() || !end.is_finite() || start < 0.0 || end < start)
    {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    if player.parts.len() > MAX_PARTS || player.events.len() > MAX_EVENTS {
        return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
    }
    for part in &player.parts {
        if !(1..=2000).contains(&part.page)
            || part.title.len() > 300
            || !finite_nonnegative(part.duration)
            || (!part.cid.is_empty()
                && (part.cid.len() > 24 || !part.cid.bytes().all(|byte| byte.is_ascii_digit())))
        {
            return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
        }
    }
    for event in &player.events {
        if !matches!(
            event.kind.as_str(),
            "play"
                | "playing"
                | "pause"
                | "seeked"
                | "ended"
                | "ratechange"
                | "volumechange"
                | "loadedmetadata"
        ) || !event.at.is_finite()
            || event.at < 0.0
        {
            return Err(VideoError::new("PROGRESS_UNAVAILABLE"));
        }
    }
    Ok(())
}

fn finite_nonnegative(value: f64) -> bool {
    value.is_finite() && value >= 0.0
}

fn identity_from(snapshot: &Snapshot) -> Option<Identity> {
    // Login and verification pages are not identity surfaces: keep the
    // previous scope until an official content page reports a stable session.
    if matches!(snapshot.kind.as_str(), "login" | "challenge") || !snapshot.identity.ready {
        return None;
    }
    if !snapshot.identity.mid.is_empty() {
        Some(Identity::signed_in(
            snapshot.identity.mid.clone(),
            (!snapshot.identity.name.is_empty()).then(|| snapshot.identity.name.clone()),
            (!snapshot.identity.face.is_empty()).then(|| snapshot.identity.face.clone()),
        ))
    } else {
        Some(Identity::guest())
    }
}

fn apply_watch(app: &AppHandle, video: &Video, player: &PlayerPayload) -> Option<&'static str> {
    let bvid = player.bvid.clone();
    let page = player.p;
    let cid = (!player.cid.is_empty()).then(|| player.cid.clone());
    let parts: Vec<Part> = player
        .parts
        .iter()
        .map(|part| Part {
            cid: (!part.cid.is_empty()).then(|| part.cid.clone()),
            page: part.page,
            title: part.title.clone(),
            duration_ms: (part.duration * 1000.0).round() as i64,
        })
        .collect();
    let events: Vec<String> = player
        .events
        .iter()
        .map(|event| event.kind.clone())
        .collect();
    let sample = Sample {
        position: player.position,
        duration: player.duration,
        paused: player.paused,
        ended: player.ended,
        rate: player.rate,
        volume: player.volume,
        cid: cid.clone(),
        page,
        parts: parts.clone(),
        title: player.title.clone(),
        author: player.author.clone(),
        cover: (!player.cover.is_empty()).then(|| player.cover.clone()),
        ready: player.ready,
        events: events.clone(),
    };

    let new_video = {
        let inner = video.lock();
        inner
            .current
            .as_ref()
            .is_none_or(|current| current.bvid != bvid || current.part != page)
    };
    if new_video {
        video.save_current(true);
    }

    let (status_changed, resume) = {
        let mut inner = video.lock();
        if new_video {
            inner.generation = inner.generation.wrapping_add(1);
            inner.started = false;
            inner.pending_resume = None;
            inner.resume_blocked = None;
        }
        if new_video {
            inner.current = Some(Current {
                bvid: bvid.clone(),
                part: page,
                cid: cid.clone(),
                title: player.title.clone(),
                author: player.author.clone(),
                cover: (!player.cover.is_empty()).then(|| player.cover.clone()),
                duration_ms: (player.duration > 0.0).then(|| (player.duration * 1000.0) as i64),
                completed: player.ended,
            });
        } else if let Some(current) = inner.current.as_mut() {
            current.part = page;
            current.cid = cid.clone();
            current.title = player.title.clone();
            current.author = player.author.clone();
            current.cover = (!player.cover.is_empty()).then(|| player.cover.clone());
            current.duration_ms =
                (player.duration > 0.0).then(|| (player.duration * 1000.0) as i64);
            if player.ended {
                current.completed = true;
            }
        }
        inner.parts = parts;
        inner.last = Some(sample.clone());
        let view_changed = inner.view != View::Watch;
        inner.view = View::Watch;
        inner.last_error = None;
        let resume = inner
            .pending_resume
            .as_ref()
            .filter(|resume| {
                resume.part == page
                    && player.ready
                    && resume
                        .cid
                        .as_ref()
                        .is_none_or(|wanted| cid.as_ref() == Some(wanted))
                    && player.seekable.is_none_or(|[start, end]| {
                        resume.position >= start && resume.position <= end
                    })
            })
            .map(|resume| (resume.position, resume.attempts, resume.verified_after));
        (new_video || view_changed, resume)
    };

    if status_changed {
        emit_status(app, video);
    }

    let pending = {
        let inner = video.lock();
        inner.pending_resume.is_some()
    };
    if let Some((target, attempts, verified_after)) = resume {
        let now = now_ms() as u128;
        if attempts == 0 {
            let mut inner = video.lock();
            if let Some(pending) = inner.pending_resume.as_mut() {
                pending.attempts = 1;
                pending.verified_after = Some(now + RESUME_VERIFY_MS);
            }
            drop(inner);
            let _ = host::eval(app, Action::SeekTo { seconds: target }.script());
        } else if verified_after.is_some_and(|after| now < after) {
            // Give the site's own restore a moment to yield.
        } else if (player.position - target).abs() <= 2.0 {
            let mut inner = video.lock();
            inner.pending_resume = None;
            inner.resume_blocked = None;
            drop(inner);
            emit_status(app, video);
        } else if attempts < 2 {
            let mut inner = video.lock();
            if let Some(pending) = inner.pending_resume.as_mut() {
                pending.attempts = 2;
                pending.verified_after = Some(now + RESUME_VERIFY_MS);
            }
            drop(inner);
            let _ = host::eval(app, Action::SeekTo { seconds: target }.script());
        } else {
            let mut inner = video.lock();
            inner.resume_blocked = Some(target);
            inner.pending_resume = None;
            drop(inner);
            emit_status(app, video);
        }
    } else if !pending {
        let mut inner = video.lock();
        if !inner.started
            && player.position > 0.5
            && (!player.paused
                || events
                    .iter()
                    .any(|kind| kind == "play" || kind == "playing"))
        {
            inner.started = true;
        }
        if events.iter().any(|kind| kind == "ended") {
            if let Some(current) = inner.current.as_mut() {
                current.completed = true;
            }
        }
        if events
            .iter()
            .any(|kind| kind == "play" || kind == "playing")
            && player.position + 5.0 < player.duration
        {
            if let Some(current) = inner.current.as_mut() {
                current.completed = false;
            }
        }
    } else if let Some(mismatch) = {
        let inner = video.lock();
        inner.pending_resume.as_ref().and_then(|pending| {
            let wrong_part = pending.part != page;
            let wrong_cid = pending
                .cid
                .as_ref()
                .is_some_and(|wanted| cid.as_ref() != Some(wanted));
            (wrong_part || wrong_cid).then_some(pending.position)
        })
    } {
        let mut inner = video.lock();
        inner.pending_resume = None;
        inner.resume_blocked = Some(mismatch);
        drop(inner);
        emit_status(app, video);
    }

    if cid.is_some() {
        let key = (bvid.clone(), page, player.cid.clone());
        let should_promote = {
            let inner = video.lock();
            inner.last_promoted.as_ref() != Some(&key)
        };
        if should_promote {
            video.promote(&bvid, page, &player.cid);
            video.lock().last_promoted = Some(key);
        }
    }

    // While a resume is being verified, the site's own restore may still
    // move the media; do not write that transient position over the row.
    if !pending {
        let force = events
            .iter()
            .any(|kind| matches!(kind.as_str(), "pause" | "seeked" | "ended"));
        if force || player.ended {
            video.save_current(true);
            let _ = events::emit_main(app, HISTORY_EVENT, ());
        } else {
            video.save_current(false);
        }
    }

    if let Some(playback) = video.status().playback {
        let _ = events::emit_main(app, PLAYBACK_EVENT, playback);
    }
    video.lock().last_error
}

fn emit_status(app: &AppHandle, video: &Video) {
    let _ = events::emit_main(app, STATUS_EVENT, video.status());
}

/// Pauses and saves when the main window is hidden. Focus loss alone never
/// reaches this path.
pub fn pause_for_hidden(app: &AppHandle) {
    let Some(video) = app.try_state::<Video>() else {
        return;
    };
    {
        let mut inner = video.lock();
        inner.active = false;
    }
    let _ = host::eval(app, Action::Pause.script());
    video.save_async(app);
    host::hide(app);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn actions_are_bounded() {
        assert!(Action::SeekBy { seconds: 10.0 }.checked().is_ok());
        assert!(Action::SeekBy { seconds: f64::NAN }.checked().is_err());
        assert!(Action::SeekBy { seconds: 90_000.0 }.checked().is_err());
        assert!(Action::Rate { value: 1.5 }.checked().is_ok());
        assert!(Action::Rate { value: 0.0 }.checked().is_err());
        assert!(Action::Volume { value: 0.5 }.checked().is_ok());
        assert!(Action::Volume { value: 2.0 }.checked().is_err());
    }

    #[test]
    fn a_control_script_contains_only_the_fixed_action() {
        let script = Action::SeekBy { seconds: -10.0 }.script();
        assert!(script.contains("{\"type\":\"seekBy\",\"seconds\":-10.0}"));
        assert!(!script.contains("__STARFOLIO_ACTION__"));
    }

    #[test]
    fn a_bad_snapshot_is_rejected() {
        let good = r#"{
          "version":1,
          "kind":"watch","url":"https://www.bilibili.com/video/BV1vjkXzhEKC/",
          "identity":{"mid":"","name":"","face":""},
          "search":null,
          "player":{"ready":true,"bvid":"BV1vjkXzhEKC","p":1,"cid":"123",
            "title":"t","author":"a","cover":"","position":10.0,"duration":100.0,
            "paused":false,"ended":false,"rate":1.0,"volume":1.0,
            "seekable":[0.0,100.0],"parts":[],"events":[]},
          "escape":false
        }"#;
        assert!(parse_snapshot(good).is_ok());
        assert!(parse_snapshot(&good.replace("BV1vjkXzhEKC", "BVbad")).is_err());
        assert!(parse_snapshot(&good.replace("\"p\":1", "\"p\":0")).is_err());
        assert!(parse_snapshot(&good.replace("\"position\":10.0", "\"position\":-1.0")).is_err());
        assert!(parse_snapshot(&good.replace("\"rate\":1.0", "\"rate\":99.0")).is_err());
        assert!(
            parse_snapshot(&good.replace(
                "\"events\":[]",
                "\"events\":[{\"type\":\"evil\",\"at\":1.0}]"
            ))
            .is_err()
        );
    }

    #[test]
    fn identity_waits_for_a_content_page() {
        let mut snapshot = Snapshot {
            version: 1,
            kind: "search".to_owned(),
            url: "https://search.bilibili.com/video?keyword=x".to_owned(),
            identity: IdentityPayload {
                mid: String::new(),
                name: String::new(),
                face: String::new(),
                ready: true,
            },
            search: None,
            player: None,
            escape: false,
        };
        assert_eq!(identity_from(&snapshot), Some(Identity::guest()));
        snapshot.identity.ready = false;
        assert_eq!(identity_from(&snapshot), None);
        snapshot.kind = "login".to_owned();
        snapshot.identity.ready = true;
        assert_eq!(identity_from(&snapshot), None);
        snapshot.kind = "challenge".to_owned();
        assert_eq!(identity_from(&snapshot), None);
        snapshot.kind = "watch".to_owned();
        snapshot.identity.mid = "42".to_owned();
        assert_eq!(
            identity_from(&snapshot),
            Some(Identity::signed_in("42".to_owned(), None, None))
        );
    }

    #[test]
    fn part_metadata_is_bounded() {
        let player = PlayerPayload {
            ready: true,
            bvid: "BV1vjkXzhEKC".to_owned(),
            p: 1,
            cid: "123".to_owned(),
            title: "t".to_owned(),
            author: "a".to_owned(),
            cover: String::new(),
            position: 0.0,
            duration: 0.0,
            paused: true,
            ended: false,
            rate: 1.0,
            volume: 1.0,
            seekable: None,
            parts: vec![PartPayload {
                cid: "456".to_owned(),
                page: 2,
                title: "p".to_owned(),
                duration: 10.0,
            }],
            events: vec![],
        };
        assert!(check_player(&player).is_ok());
        let mut bad = player;
        bad.parts[0].page = 0;
        assert!(check_player(&bad).is_err());
    }
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! The main renderer owns the guide UI. The isolated site view can never invoke guide commands.
#![cfg_attr(not(windows), allow(dead_code))]

mod history;

use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    time::Duration,
};
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Rect, Url, Webview, WebviewBuilder,
    WebviewUrl, webview::NewWindowResponse,
};

const CHILD: &str = "guide-site";
const SITE: &str = "https://www.bilibili.com/";
const PAUSE: &str = "document.querySelectorAll('video,audio').forEach(v=>v.pause())";
type Reply = Result<Value, &'static str>;

#[derive(Default)]
pub struct Guides {
    gate: tokio::sync::Mutex<()>,
    minimized: AtomicBool,
}
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
pub enum Request {
    Profile,
    Login,
    Logout,
    Search {
        keyword: String,
        page: u32,
    },
    Watch {
        bvid: String,
        page: u32,
        start: u32,
    },
    Sample,
    Bounds {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
    },
    Hide,
    Stop,
    Full {
        enabled: bool,
    },
    Control {
        action: String,
        value: f64,
    },
    List {
        offset: u32,
    },
    Save {
        owner: String,
        entry: history::Entry,
    },
    Remove {
        owner: String,
        entry: Option<history::Entry>,
    },
}
fn bv(s: &str) -> bool {
    s.len() == 12 && s.starts_with("BV") && s.bytes().all(|b| b.is_ascii_alphanumeric())
}
fn video_id(u: &Url) -> Option<&str> {
    let id = u.path().strip_prefix("/video/")?.trim_end_matches('/');
    (u.host_str() == Some("www.bilibili.com") && bv(id)).then_some(id)
}
fn allowed(u: &Url) -> bool {
    if u.scheme() != "https"
        || u.port().is_some()
        || u.password().is_some()
        || !u.username().is_empty()
    {
        return false;
    }
    let p = u.path().trim_end_matches('/');
    match u.host_str() {
        Some("www.bilibili.com") => {
            p.is_empty() || video_id(u).is_some() || p.starts_with("/blackboard/")
        }
        Some("passport.bilibili.com") => {
            p == "/login"
                || p.starts_with("/login/")
                || p.starts_with("/account/")
                || p.starts_with("/web/")
        }
        Some("search.bilibili.com") => p == "/video",
        Some("security.bilibili.com") => p.starts_with("/verify/"),
        _ => false,
    }
}
fn search_url(keyword: &str, page: u32) -> Result<Url, &'static str> {
    let term = keyword.trim();
    if term.is_empty() || term.chars().count() > 200 || !(1..=50).contains(&page) {
        return Err("input");
    }
    Url::parse_with_params(
        "https://search.bilibili.com/video",
        [("keyword", term), ("page", &page.to_string())],
    )
    .map_err(|_| "input")
}
fn root(app: &AppHandle) -> Result<PathBuf, &'static str> {
    let path = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "storage")?
        .with_file_name(format!("{}-video", app.config().identifier));
    std::fs::create_dir_all(&path).map_err(|_| "storage")?;
    Ok(path)
}

fn site(app: &AppHandle) -> Result<Webview, &'static str> {
    if let Some(child) = app.get_webview(CHILD) {
        return Ok(child);
    }
    let win = app.get_window("main").ok_or("host")?;
    let handle = app.clone();
    let builder = WebviewBuilder::new(
        CHILD,
        WebviewUrl::External(Url::parse("about:blank").expect("about:blank is a valid URL")),
    )
    .data_directory(root(app)?.join("webview"))
    .focused(false)
    .initialization_script(include_str!("site.js"))
    .on_navigation(|url| url.as_str() == "about:blank" || allowed(url))
    .on_download(|_, _| false)
    .on_new_window(move |url, _| {
        if allowed(&url)
            && let Some(id) = video_id(&url)
        {
            let _ = crate::events::emit_main(&handle, "guide-open", id.to_owned());
        }
        NewWindowResponse::Deny
    });
    let child = win
        .add_child(
            builder,
            LogicalPosition::new(0., 0.),
            LogicalSize::new(1., 1.),
        )
        .map_err(|_| "host")?;
    child.hide().map_err(|_| "host")?;
    Ok(child)
}

// Only the public account number crosses the WebView boundary. No cookies go to React or logs.
fn identity(view: &Webview) -> Result<String, &'static str> {
    let cookies = view
        .cookies_for_url(Url::parse(SITE).expect("the Bilibili URL is valid"))
        .map_err(|_| "profile")?;
    Ok(cookies
        .iter()
        .find(|c| {
            c.name() == "DedeUserID"
                && !c.value().is_empty()
                && c.value().len() <= 24
                && c.value().bytes().all(|b| b.is_ascii_digit())
        })
        .map_or_else(|| "guest".to_owned(), |c| format!("mid:{}", c.value())))
}
fn navigate(view: &Webview, url: Url) -> Reply {
    view.hide().map_err(|_| "host")?;
    let _ = view.eval(PAUSE);
    view.navigate(url).map_err(|_| "host")?;
    Ok(Value::Null)
}
fn evaluate(view: &Webview) -> Reply {
    let u = view.url().map_err(|_| "host")?;
    if !allowed(&u) {
        return Ok(Value::Null);
    }
    if u.host_str() == Some("passport.bilibili.com") {
        return Ok(json!({"kind":"login"}));
    }
    let (send, recv) = mpsc::sync_channel(1);
    view.eval_with_callback("window.__guideRead?.() ?? null".to_owned(), move |result| {
        let _ = send.try_send(result);
    })
    .map_err(|_| "host")?;
    let raw = recv
        .recv_timeout(Duration::from_millis(1800))
        .map_err(|_| "busy")?;
    if raw.len() > 1_500_000 {
        return Err("input");
    }
    let value: Value = serde_json::from_str(&raw).map_err(|_| "busy")?;
    if value["kind"] == "watch"
        && (video_id(&u).is_none() || value["bvid"].as_str() != video_id(&u))
    {
        return Ok(Value::Null);
    }
    Ok(value)
}
fn execute(app: &AppHandle, request: Request) -> Reply {
    let view = site(app)?;
    let done = Ok(Value::Null);
    match request {
        Request::Profile => Ok(json!(identity(&view)?)),
        Request::Login => navigate(
            &view,
            Url::parse("https://passport.bilibili.com/login").expect("the login URL is valid"),
        ),
        Request::Logout => {
            navigate(
                &view,
                Url::parse("about:blank").expect("about:blank is a valid URL"),
            )?;
            view.clear_all_browsing_data().map_err(|_| "profile")?;
            done
        }
        Request::Search { keyword, page } => navigate(&view, search_url(&keyword, page)?),
        Request::Watch { bvid, page, start } => {
            if !bv(&bvid) || !(1..=10000).contains(&page) || start > 604800 {
                return Err("input");
            }
            navigate(
                &view,
                Url::parse(&format!("{SITE}video/{bvid}/?p={page}&t={start}"))
                    .map_err(|_| "input")?,
            )
        }
        Request::Sample => evaluate(&view),
        Request::Bounds { x, y, w, h } => {
            if app.state::<Guides>().minimized.load(Ordering::Relaxed) {
                return done;
            }
            let win = view.window();
            let size = win
                .inner_size()
                .map_err(|_| "host")?
                .to_logical::<f64>(win.scale_factor().map_err(|_| "host")?);
            if ![x, y, w, h].iter().all(|v| v.is_finite())
                || x < 0.
                || y < 0.
                || w < 1.
                || h < 1.
                || x >= size.width
                || y >= size.height
            {
                return Err("input");
            }
            view.set_bounds(Rect {
                position: LogicalPosition::new(x, y).into(),
                size: LogicalSize::new(w.min(size.width - x), h.min(size.height - y)).into(),
            })
            .map_err(|_| "host")?;
            view.show().map_err(|_| "host")?;
            done
        }
        Request::Hide => {
            view.hide().map_err(|_| "host")?;
            done
        }
        Request::Stop => navigate(
            &view,
            Url::parse("about:blank").expect("about:blank is a valid URL"),
        ),
        Request::Full { enabled } => {
            view.window().set_fullscreen(enabled).map_err(|_| "host")?;
            done
        }
        Request::Control { action, value } => {
            if !matches!(
                action.as_str(),
                "play" | "skip" | "speed" | "seek" | "pause" | "resume" | "suspend" | "restore"
            ) || !value.is_finite()
            {
                return Err("input");
            }
            view.eval(format!("window.__guideControl?.('{}',{})", action, value))
                .map_err(|_| "host")?;
            done
        }
        Request::List { offset } => {
            let account = identity(&view)?;
            let db = history::open(&root(app)?).map_err(|_| "storage")?;
            let items = history::recent(&db, &account, offset).map_err(|_| "storage")?;
            Ok(json!({"owner":account,"items":items}))
        }
        Request::Save { owner, entry } => {
            if identity(&view)? != owner {
                return Err("profile");
            }
            let mut db = history::open(&root(app)?).map_err(|_| "storage")?;
            history::save(&mut db, &owner, &entry).map_err(|_| "storage")?;
            done
        }
        Request::Remove { owner, entry } => {
            if identity(&view)? != owner {
                return Err("profile");
            }
            let db = history::open(&root(app)?).map_err(|_| "storage")?;
            history::remove(&db, &owner, entry.as_ref()).map_err(|_| "storage")?;
            done
        }
    }
}

#[tauri::command]
pub async fn guide(webview: Webview, request: Request) -> Result<Value, &'static str> {
    if webview.label() != "main" || webview.window().label() != "main" {
        return Err("denied");
    }
    let source = webview.url().map_err(|_| "denied")?;
    if !matches!(
        source.origin().ascii_serialization().as_str(),
        "http://tauri.localhost" | "https://tauri.localhost"
    ) && !(cfg!(debug_assertions)
        && source.origin().ascii_serialization() == "http://localhost:5173")
    {
        return Err("denied");
    }
    let app = webview.app_handle().clone();
    let state = app.state::<Guides>();
    let _serial = state.gate.lock().await;
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || execute(&handle, request))
        .await
        .map_err(|_| "host")?
}

pub fn on_main_hidden(app: &AppHandle) {
    app.state::<Guides>()
        .minimized
        .store(true, Ordering::Relaxed);
    if let Some(v) = app.get_webview(CHILD) {
        let _ = v.eval(PAUSE);
        let _ = v.hide();
    }
}
pub fn on_main_shown(app: &AppHandle) {
    app.state::<Guides>()
        .minimized
        .store(false, Ordering::Relaxed);
    let _ = crate::events::emit_main(app, "guide-reflow", ());
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restrict_destinations() {
        for bad in [
            "https://www.bilibili.com.evil.org/video/BV1234567890",
            "http://www.bilibili.com/",
            "https://search.bilibili.com/all",
            "https://live.bilibili.com/123",
            "https://www.bilibili.com:444/",
            "file:///tmp/test",
            "https://x@passport.bilibili.com/login",
        ] {
            assert!(!allowed(&Url::parse(bad).unwrap()));
        }
        assert!(allowed(
            &Url::parse("https://www.bilibili.com/video/BV1234567890/?p=3").unwrap()
        ));
    }
    #[test]
    fn scoped_search() {
        let u = search_url("a&b=#12", 2).unwrap();
        assert!(allowed(&u));
        assert_eq!(u.query_pairs().next().unwrap().1, "a&b=#12");
        assert!(search_url("", 1).is_err());
        assert!(search_url("a", 51).is_err());
    }
}

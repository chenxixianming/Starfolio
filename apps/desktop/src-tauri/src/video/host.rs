// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The native child webview that shows Bilibili. It is one sibling of the
//! trusted main webview inside the same window; its bounds come from the
//! measured React slot. Creation is reached only from async commands because
//! Windows deadlocks when a WebView is created in a synchronous command.

use std::thread;

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Position, Rect as TauriRect, Size, Webview,
    WebviewBuilder, WebviewUrl,
};

use super::session::{Rect, VIDEO_LABEL, Video};
use super::{VideoError, navigation};
use crate::events;

/// Returns the existing child or creates it hidden at the last measured slot.
pub fn ensure(
    app: &AppHandle,
    video: &Video,
    initial: tauri::Url,
    focus: bool,
) -> Result<Webview, VideoError> {
    if let Some(webview) = app.get_webview(VIDEO_LABEL) {
        if focus {
            let _ = webview.set_focus();
        }
        return Ok(webview);
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| VideoError::new("HOST_UNSUPPORTED"))?;
    let (rect, visible) = {
        let inner = video.lock();
        (inner.layout.unwrap_or_default(), inner.visible)
    };
    let rect = clamp(app, rect)?;

    let mut builder = WebviewBuilder::new(VIDEO_LABEL, WebviewUrl::External(initial))
        .focused(false)
        .devtools(cfg!(debug_assertions));
    let Some(dir) = &video.profile_dir else {
        return Err(VideoError::new("HOST_UNSUPPORTED"));
    };
    std::fs::create_dir_all(dir).map_err(|err| {
        tracing::warn!(error = %err, "could not create the video web profile");
        VideoError::new("HOST_UNSUPPORTED")
    })?;
    builder = builder.data_directory(dir.clone());
    let navigation_app = app.clone();
    builder = builder.on_navigation(move |url| {
        if navigation::allowed(url) {
            true
        } else {
            let _ = events::emit_main(
                &navigation_app,
                super::session::ERROR_EVENT,
                VideoError::new("NAVIGATION_BLOCKED"),
            );
            false
        }
    });
    builder = builder.on_download(|_webview, event| {
        // The guide viewer never downloads site files.
        !matches!(event, DownloadEvent::Requested { .. })
    });
    let new_window_app = app.clone();
    builder = builder.on_new_window(move |url, _features| {
        if navigation::allowed(&url) {
            let app = new_window_app.clone();
            // A Bilibili popup becomes the same child, so Back and history
            // stay in one place. The navigation itself is queued: this
            // callback runs while WebView2 is handling the request.
            thread::spawn(move || {
                if let Some(webview) = app.get_webview(VIDEO_LABEL) {
                    let _ = webview.navigate(url);
                }
            });
        } else {
            let _ = events::emit_main(
                &new_window_app,
                super::session::ERROR_EVENT,
                VideoError::new("NAVIGATION_BLOCKED"),
            );
        }
        NewWindowResponse::Deny
    });

    let webview = window
        .add_child(
            builder,
            LogicalPosition::new(rect.x, rect.y),
            LogicalSize::new(rect.width, rect.height),
        )
        .map_err(|err| {
            tracing::warn!(error = %err, "could not create the video webview");
            VideoError::new("HOST_UNSUPPORTED")
        })?;
    if visible {
        let _ = webview.show();
    } else {
        let _ = webview.hide();
    }
    if focus {
        let _ = webview.set_focus();
    }
    Ok(webview)
}

/// Moves or hides the child. A missing child is fine: the next `ensure` uses
/// the stored rectangle.
pub fn apply(app: &AppHandle, rect: Rect, visible: bool) -> Result<(), VideoError> {
    let Some(webview) = app.get_webview(VIDEO_LABEL) else {
        return Ok(());
    };
    let rect = clamp(app, rect)?;
    if visible && rect.width >= 1.0 && rect.height >= 1.0 {
        webview
            .set_bounds(TauriRect {
                position: Position::Logical(LogicalPosition::new(rect.x, rect.y)),
                size: Size::Logical(LogicalSize::new(rect.width, rect.height)),
            })
            .map_err(|err| {
                tracing::warn!(error = %err, "could not place the video webview");
                VideoError::new("HOST_UNSUPPORTED")
            })?;
        webview.show().map_err(|err| {
            tracing::warn!(error = %err, "could not show the video webview");
            VideoError::new("HOST_UNSUPPORTED")
        })
    } else {
        webview.hide().map_err(|err| {
            tracing::warn!(error = %err, "could not hide the video webview");
            VideoError::new("HOST_UNSUPPORTED")
        })
    }
}

pub fn navigate(app: &AppHandle, url: tauri::Url) -> Result<(), VideoError> {
    let Some(webview) = app.get_webview(VIDEO_LABEL) else {
        return Err(VideoError::new("HOST_UNSUPPORTED"));
    };
    webview.navigate(url).map_err(|err| {
        tracing::warn!(error = %err, "could not navigate the video webview");
        VideoError::new("HOST_UNSUPPORTED")
    })
}

/// Replaces the current child history entry with a trusted address, used when
/// returning from login so Back still reaches the pre-login search or video.
pub fn replace(app: &AppHandle, url: tauri::Url) -> Result<(), VideoError> {
    let address =
        serde_json::to_string(url.as_str()).map_err(|_| VideoError::new("INVALID_INPUT"))?;
    eval(app, format!("location.replace({address})"))
}

pub fn eval(app: &AppHandle, script: String) -> Result<(), VideoError> {
    let Some(webview) = app.get_webview(VIDEO_LABEL) else {
        return Err(VideoError::new("HOST_UNSUPPORTED"));
    };
    webview.eval(script).map_err(|err| {
        tracing::warn!(error = %err, "could not run a video page script");
        VideoError::new("HOST_UNSUPPORTED")
    })
}

pub fn hide(app: &AppHandle) {
    if let Some(webview) = app.get_webview(VIDEO_LABEL) {
        let _ = webview.hide();
    }
}

pub fn focus(app: &AppHandle) {
    if let Some(webview) = app.get_webview(VIDEO_LABEL) {
        let _ = webview.set_focus();
    }
}

pub fn close(app: &AppHandle) {
    if let Some(webview) = app.get_webview(VIDEO_LABEL) {
        let _ = webview.close();
    }
}

/// Clamps a CSS-pixel rectangle to the window's logical client area. CSS
/// pixels and Tauri logical units agree at the page's normal zoom.
fn clamp(app: &AppHandle, rect: Rect) -> Result<Rect, VideoError> {
    if !rect.x.is_finite()
        || !rect.y.is_finite()
        || !rect.width.is_finite()
        || !rect.height.is_finite()
    {
        return Err(VideoError::new("INVALID_INPUT"));
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| VideoError::new("HOST_UNSUPPORTED"))?;
    let scale = window.scale_factor().unwrap_or(1.0);
    let size = window
        .inner_size()
        .map_err(|_| VideoError::new("HOST_UNSUPPORTED"))?
        .to_logical::<f64>(scale);
    let x = rect.x.max(0.0).min(size.width);
    let y = rect.y.max(0.0).min(size.height);
    let width = rect.width.max(0.0).min((size.width - x).max(0.0));
    let height = rect.height.max(0.0).min((size.height - y).max(0.0));
    Ok(Rect {
        x,
        y,
        width,
        height,
    })
}

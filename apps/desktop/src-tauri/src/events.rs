// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Events for the trusted page. A window may hold more than one webview (the
//! guide child), and `emit` would reach every one of them; these go to the
//! main webview only.

use serde::Serialize;
use tauri::{AppHandle, Emitter, EventTarget, Runtime};

/// Emits `event` to the main webview and nowhere else.
pub fn emit_main<R: Runtime, S: Serialize>(
    app: &AppHandle<R>,
    event: &str,
    payload: S,
) -> tauri::Result<()> {
    let payload = serde_json::to_value(payload).map_err(|err| tauri::Error::Anyhow(err.into()))?;
    app.emit_to(EventTarget::webview("main"), event, payload)
}

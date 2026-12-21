// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Linux uses native decorations. Never launch or expose Windows capture commands.
use crate::{
    friendship, gear, icons, logging, notices, planner, sharing, snapshots, tasks, text, wishes,
};
use serde_json::{Value, json};
use snapshots::{SnapshotError, Storage};
use tauri::{Manager, State};

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> Value {
    json!({"version": app.package_info().version.to_string(), "portable":false,
        "updatesEnabled":false, "updatesInPlace":false, "testBuild":false})
}

#[tauri::command]
fn set_language(english: bool) {
    text::set_english(english);
}

#[tauri::command]
async fn challenge_history(
    storage: State<'_, Storage>,
    uid: u64,
    kind: String,
) -> Result<Vec<Value>, SnapshotError> {
    storage.with_db(|db| db.challenge_history(uid, &kind))
}

/// The game tables last received from Windows, if any. The page falls back
/// to its bundled tables when this is missing or unreadable.
#[tauri::command]
fn game_data_pack(storage: State<'_, Storage>) -> Result<Option<String>, String> {
    sharing::stored_pack(&storage).map_err(|err| format!("{err:#}"))
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(icons::Icons::new().expect("icon client"))
        .manage(notices::Notices::new().expect("notice client"))
        .register_asynchronous_uri_scheme_protocol(icons::SCHEME, icons::protocol)
        .register_asynchronous_uri_scheme_protocol(notices::SCHEME, notices::protocol)
        .setup(|app| {
            app.manage(logging::init(&app.path().app_log_dir()?)?);
            use std::os::unix::fs::PermissionsExt;
            let directory = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            std::fs::set_permissions(&directory, std::fs::Permissions::from_mode(0o700))?;
            app.manage(Storage::open(directory));
            sharing::init(app.handle());
            app.get_webview_window("main")
                .expect("main window")
                .show()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            set_language,
            challenge_history,
            game_data_pack,
            sharing::link_status,
            sharing::start_link,
            sharing::stop_link,
            snapshots::import_snapshot,
            snapshots::keep_snapshot,
            snapshots::delete_snapshot,
            snapshots::delete_account,
            snapshots::list_snapshots,
            snapshots::snapshot_export,
            snapshots::session_timeline,
            snapshots::open_data_dir,
            snapshots::open_log_dir,
            snapshots::open_homepage,
            snapshots::open_video_search,
            snapshots::open_travelers_tales,
            snapshots::open_arcana_exchange,
            snapshots::collection_notes,
            snapshots::save_collection_note,
            planner::planner_data,
            planner::save_planner_data,
            planner::read_plan_file,
            planner::export_plan_file,
            gear::gear_data,
            gear::save_gear_data,
            friendship::friendship_history,
            wishes::mark_radiance,
            wishes::waiting_wishes,
            wishes::save_share_image,
            tasks::tasks_data,
            tasks::save_tasks_data,
            wishes::wish_records,
            wishes::wish_uids,
            wishes::refile_wishes,
            wishes::read_wish_file,
            wishes::import_wish_file,
            wishes::export_wish_file,
            wishes::reveal_file,
            wishes::open_uigf,
            icons::prefetch_icons,
            icons::stop_icon_prefetch,
            notices::cached_notices,
            notices::fetch_notices,
        ])
        .run(tauri::generate_context!())
        .expect("Starfolio receiver");
}

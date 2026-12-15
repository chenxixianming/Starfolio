// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! The receiver can only consume typed account data. No game messages, database
//! pages, arbitrary settings, filesystem paths or Tauri commands cross the wire.
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

use account::{Export, delta};
use anyhow::{Result, anyhow, ensure};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use storage::{Session, Wish};
use tauri::{AppHandle, Manager};

use super::{Connection, data, wire::Channel};
use crate::snapshots::{self, Storage};

#[derive(Serialize, Deserialize)]
enum Frame {
    Full {
        value: Value,
        hash: [u8; 32],
    },
    Patch {
        base: [u8; 32],
        changes: Vec<delta::Change>,
        at: Option<i64>,
        hash: [u8; 32],
        preview: bool,
    },
    Wishes(Vec<Wish>),
    Documents {
        plan: Option<String>,
        tasks: Option<String>,
    },
    /// The generated game tables, gzipped and base64 encoded.
    GameData {
        schema: u32,
        hash: String,
        payload: String,
    },
}

// Imported GOOD files can contain arbitrary extension keys. Mirror only the
// fields used by the receiver's account parser, never the whole import.
fn shared_export(raw: &str, uid: u64) -> Result<Export> {
    let mut value: Value = serde_json::from_str(raw)?;
    let object = value
        .as_object_mut()
        .ok_or_else(|| anyhow!("invalid export"))?;
    object.retain(|key, _| {
        matches!(
            key.as_str(),
            "format"
                | "version"
                | "timestamp"
                | "source"
                | "characters"
                | "weapons"
                | "artifacts"
                | "materials"
                | "gi_player"
                | "gi_achievements"
                | "gi_achievement_times"
                | "gi_achievement_progress"
                | "gi_achievement_counts"
                | "gi_anecdotes"
                | "gi_characters"
                | "gi_collections"
                | "gi_endgame"
                | "gi_events"
                | "gi_exploration"
                | "gi_tasks"
                | "gi_teapot"
                | "gi_wardrobe"
                | "mg_traveler"
                | "mg_furnishings"
        )
    });
    let export = account::from_value(value).map_err(|_| anyhow!("invalid export"))?;
    ensure!(export.uid() == Some(uid));
    Ok(export)
}

fn encode(previous: Option<&Export>, next: &Export, preview: bool) -> Frame {
    if let Some(last) = previous {
        Frame::Patch {
            base: last.content_hash,
            changes: delta::diff(&last.value, &next.value),
            at: next.taken_at(),
            hash: next.content_hash,
            preview,
        }
    } else {
        Frame::Full {
            value: next.value.clone(),
            hash: next.content_hash,
        }
    }
}

fn decode(frame: Frame, previous: Option<Export>, uid: u64) -> Result<(Export, bool)> {
    let (value, hash, preview) = match frame {
        Frame::Full { value, hash } => (value, hash, false),
        Frame::Patch {
            base,
            changes,
            at,
            hash,
            preview,
        } => {
            let mut last = previous.ok_or_else(|| anyhow!("missing base"))?;
            ensure!(base == last.content_hash);
            delta::apply(&mut last.value, &changes).map_err(|_| anyhow!("bad patch"))?;
            if let Some(time) = at {
                last.value["timestamp"] = Value::from(time);
            } else if let Some(object) = last.value.as_object_mut() {
                object.remove("timestamp");
            }
            (last.value, hash, preview)
        }
        _ => anyhow::bail!("wrong frame"),
    };
    let next = account::from_value(value).map_err(|_| anyhow!("invalid export"))?;
    ensure!(next.content_hash == hash && next.uid() == Some(uid));
    Ok((next, preview))
}

pub(super) fn publish(
    app: &AppHandle,
    link: &Connection,
    uid: u64,
    channel: &mut Channel,
) -> Result<()> {
    let store = app.state::<Storage>();
    // Before the account: a receiver that has never seen a pack can use the
    // new tables from its next start, and one already up to date ignores it.
    #[cfg(windows)]
    if let Some((schema, hash, payload)) = data::encode() {
        channel.send(serde_json::to_vec(&Frame::GameData {
            schema,
            hash: hash.clone(),
            payload,
        })?)?;
        link.updated();
        tracing::info!(schema, hash, "game data pack sent");
    }
    let mut previous = None;
    let mut revision = None;
    let mut last_id = None;
    let mut docs = None;
    let mut wish_state = None;
    let mut check = Instant::now();
    let mut heartbeat = check;
    while link.active() {
        let current = store.revision.load(Ordering::Acquire);
        if revision != Some(current) {
            let row = snapshots::rows(&store)
                .map_err(|_| anyhow!("database"))?
                .into_iter()
                .find(|row| row.uid == Some(uid) && row.has_raw)
                .ok_or_else(|| anyhow!("account absent"))?;
            if last_id != Some(row.id) {
                let raw = snapshots::export_text(&store, row.id)
                    .map_err(|_| anyhow!("database"))?
                    .ok_or_else(|| anyhow!("export absent"))?;
                let next = shared_export(&raw, uid)?;
                let message = encode(previous.as_ref(), &next, row.id <= snapshots::PREVIEW_LIMIT);
                channel.send(serde_json::to_vec(&message)?)?;
                previous = Some(next);
                last_id = Some(row.id);
                link.updated();
            }
            revision = Some(current);
        }
        if Instant::now() >= check {
            check = Instant::now() + Duration::from_secs(2);
            let documents = (
                store.setting(&crate::planner::key(uid)),
                store.setting(&crate::tasks::key(uid)),
            );
            if docs.as_ref() != Some(&documents) {
                let (plan, tasks) = documents.clone();
                channel.send(serde_json::to_vec(&Frame::Documents { plan, tasks })?)?;
                docs = Some(documents);
            }
            let state = store
                .with_db(|db| Ok((db.wish_count(uid)?, db.wish_revision())))
                .map_err(|_| anyhow!("wish count"))?;
            if wish_state != Some(state) {
                let rows = store
                    .with_db(|db| db.wishes(uid))
                    .map_err(|_| anyhow!("wishes"))?;
                let mut rest = rows.as_slice();
                while !rest.is_empty() {
                    let (chunk, tail) = rest.split_at(wish_chunk_len(rest));
                    channel.send(serde_json::to_vec(&Frame::Wishes(chunk.to_vec()))?)?;
                    rest = tail;
                }
                wish_state = Some(state);
            }
        }
        if Instant::now() >= heartbeat {
            channel.send(Vec::new())?;
            heartbeat = Instant::now() + Duration::from_secs(5);
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Ok(())
}

// Keep a private Debian edit once it differs from the last mirrored document.
fn mirror(store: &Storage, key: String, value: Option<String>) -> Result<bool> {
    let Some(value) = value else { return Ok(false) };
    let marker = format!("devices.last.{key}");
    store
        .with_db(|db| {
            let local = db.setting(&key)?;
            if local.as_ref() == Some(&value)
                || (local.is_some() && local != db.setting(&marker)?)
            {
                return Ok(false);
            }
            db.set_setting(&key, &value)?;
            db.set_setting(&marker, &value)?;
            Ok(true)
        })
        .map_err(|_| anyhow!("settings"))
}

#[derive(Default)]
struct History {
    baseline: Option<(i64, Value, i64)>,
}

impl History {
    fn apply(
        &mut self,
        store: &Storage,
        next: &Export,
        preview: bool,
    ) -> Result<Option<storage::Snapshot>> {
        let json = serde_json::to_string(&next.value)?;
        let at = next.taken_at().unwrap_or_else(crate::wishes::now_ms);
        if let Some((session, previous, start)) = &mut self.baseline {
            if preview {
                return Ok(store.preview(*session, next, json));
            }
            store.clear_preview();
            // One connection is one session, as one game login is on the
            // sender: nothing but a newer export splits it.
            if at > *start && next.taken_at().is_some() {
                let changes = delta::diff(previous, &next.value);
                if changes.is_empty() {
                    return Ok(None);
                }
                if let Some(batch) = store
                    .append_batch(*session, at, next, &changes, None)
                    .map_err(|_| anyhow!("batch"))?
                {
                    *previous = next.value.clone();
                    return Ok(store.set_live(batch, json));
                }
            }
        }
        let saved = snapshots::import_capture(store, next, &json, Some(Session::New))
            .ok_or_else(|| anyhow!("save"))?;
        let session = saved.session.ok_or_else(|| anyhow!("session"))?;
        store.clear_live();
        self.baseline = Some((session, next.value.clone(), at));
        Ok(None)
    }
}

pub(super) fn receive(
    app: &AppHandle,
    link: &Connection,
    uid: u64,
    channel: &mut Channel,
) -> Result<()> {
    let store = app.state::<Storage>();
    let mut previous = None;
    let mut history = History::default();
    while link.active() {
        let bytes = channel.receive()?;
        if !link.active() {
            break;
        }
        if bytes.is_empty() {
            continue;
        }
        match serde_json::from_slice::<Frame>(&bytes)? {
            Frame::GameData {
                schema,
                hash,
                payload,
            } => match data::accept(&store, schema, &hash, &payload) {
                Ok(true) => {
                    crate::events::emit_main(app, "game-data-changed", hash)?;
                }
                Ok(false) => {}
                Err(err) => {
                    tracing::warn!(error = %format!("{err:#}"), "game data pack refused")
                }
            },
            Frame::Wishes(rows) => {
                ensure!(previous.is_some() && rows.len() <= 1000);
                let changed = store
                    .with_db(|db| {
                        let before = db.wish_revision();
                        db.add_read_wishes(uid, &rows)?;
                        Ok(before != db.wish_revision())
                    })
                    .map_err(|_| anyhow!("wishes"))?;
                if changed {
                    crate::events::emit_main(app, "remote-wishes", uid)?;
                }
            }
            Frame::Documents { plan, tasks } => {
                ensure!(previous.is_some());
                let plan = mirror(&store, crate::planner::key(uid), plan)?;
                let tasks = mirror(&store, crate::tasks::key(uid), tasks)?;
                if plan || tasks {
                    crate::events::emit_main(app, "remote-documents", (uid, plan, tasks))?;
                }
            }
            frame => {
                let (next, preview) = decode(frame, previous.take(), uid)?;
                let first = history.baseline.is_none();
                if let Some(row) = history.apply(&store, &next, preview)? {
                    crate::events::emit_main(app, "snapshot-head", row)?;
                } else {
                    crate::events::emit_main(app, "snapshots-changed", ())?;
                }
                if first {
                    crate::events::emit_main(app, "remote-account", uid)?;
                }
                previous = Some(next);
                link.updated();
            }
        }
    }
    Ok(())
}

// Keep a ten-pull together so its identical drops are distinct during reconciliation.
// Rows arrive in time order. Preserve the wire limit for malformed imports too.
fn wish_chunk_len(rows: &[Wish]) -> usize {
    if rows.len() <= 1000 {
        return rows.len();
    }
    (1..=1000)
        .rev()
        .find(|&i| rows[i - 1].time != rows[i].time)
        .unwrap_or(1000)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample(at: i64, n: i64) -> Export {
        account::from_value(serde_json::json!({
            "format":"GOOD", "version":3, "timestamp":at,
            "gi_player":{"uid":123}, "materials":{"Mora":n}
        }))
        .expect("fixture")
    }

    #[test]
    fn a_ten_pull_crossing_the_frame_limit_stays_together() {
        let rows = (0_u64..1005)
            .map(|id| Wish {
                id,
                item_id: 11_301,
                gacha_type: 301,
                name: String::new(),
                item_type: String::new(),
                time: if id < 995 { 1000 } else { 2000 },
            })
            .collect::<Vec<_>>();
        assert_eq!(wish_chunk_len(&rows), 995);
        assert_eq!(wish_chunk_len(&rows[995..]), 10);
    }

    #[test]
    fn unknown_extensions_are_not_shared() -> Result<()> {
        let mut value = sample(123, 40).value;
        value["private_extension"] = Value::from("local");
        value["gi_achievement_counts"] = serde_json::json!({"1": 4});
        let shared = shared_export(&value.to_string(), 123)?;
        assert_eq!(
            shared.value["gi_achievement_counts"],
            value["gi_achievement_counts"]
        );
        let text = value.to_string();
        assert!(
            shared_export(&text, 123)?
                .value
                .get("private_extension")
                .is_none()
        );
        assert!(shared_export(&text, 456).is_err());
        Ok(())
    }

    #[test]
    fn updates_round_trip_and_reject_wrong_base_or_uid() -> Result<()> {
        let a = sample(100, 20);
        let b = sample(101, 30);
        let (first, _) = decode(encode(None, &a, false), None, 123)?;
        let patch = serde_json::to_vec(&encode(Some(&a), &b, true))?;
        let (second, preview) = decode(serde_json::from_slice(&patch)?, Some(first), 123)?;
        assert!(preview);
        assert_eq!(second.value, b.value);
        assert!(decode(serde_json::from_slice(&patch)?, Some(second), 123).is_err());
        assert!(decode(encode(None, &a, false), None, 321).is_err());
        Ok(())
    }

    #[test]
    fn a_long_connection_keeps_one_session() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let store = Storage::open(dir.path().to_owned());
        let mut history = History::default();
        history.apply(&store, &sample(100, 10), false)?;
        for step in 1..=5 {
            history.apply(&store, &sample(100 + step * 660_000, 10 + step), false)?;
        }
        let rows = store.with_db(|db| db.list()).expect("rows");
        let sessions: std::collections::HashSet<_> =
            rows.iter().filter_map(|row| row.session).collect();
        assert_eq!(sessions.len(), 1);
        Ok(())
    }

    #[test]
    fn local_edit_wins_and_previews_do_not_write_history() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let store = Storage::open(dir.path().to_owned());
        let key = crate::planner::key(123);
        assert!(mirror(&store, key.clone(), Some("first".into()))?);
        store.set_setting(&key, "local").expect("edit");
        assert!(!mirror(&store, key.clone(), Some("remote".into()))?);
        assert_eq!(store.setting(&key).as_deref(), Some("local"));
        let mut history = History::default();
        history.apply(&store, &sample(100, 10), false)?;
        history.apply(&store, &sample(101, 20), true)?;
        assert_eq!(store.with_db(|db| db.list()).expect("rows").len(), 1);
        history.apply(&store, &sample(102, 30), false)?;
        drop(store);
        let store = Storage::open(dir.path().to_owned());
        let row = snapshots::rows(&store).expect("rows").remove(0);
        let raw = snapshots::export_text(&store, row.id)
            .expect("read")
            .expect("cached");
        assert_eq!(
            account::parse(raw.as_bytes()).expect("GOOD").content_hash,
            sample(102, 30).content_hash
        );
        Ok(())
    }
}

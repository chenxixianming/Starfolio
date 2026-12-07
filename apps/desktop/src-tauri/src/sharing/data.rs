// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! The generated game tables, carried from Windows to Debian so a receiver
//! can show new characters and materials without a new Debian build.
//!
//! The pack is data only: the receiver never runs it. It is gzipped, sent as
//! base64 inside the encrypted game connection, and kept beside the database.
//! The bundled tables remain the fallback when the pack is missing or from a
//! newer schema.

use std::collections::BTreeMap;
use std::io::Read;
#[cfg(any(windows, test))]
use std::io::Write;
use std::path::Path;
#[cfg(any(windows, test))]
use std::sync::OnceLock;

use anyhow::{Context, Result, ensure};
use base64::Engine as _;
use base64::engine::general_purpose::STANDARD as B64;
#[cfg(any(windows, test))]
use flate2::Compression;
use flate2::read::GzDecoder;
#[cfg(any(windows, test))]
use flate2::write::GzEncoder;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::snapshots::Storage;

/// Bump when the files or their meaning change.
pub const SCHEMA: u32 = 1;
const PACK: &str = "game-data.json.gz";
const HASH: &str = "game-data.hash";
/// A gzip bomb must not exhaust the receiver's memory.
const MAX_UNPACKED: u64 = 16 << 20;
#[cfg(any(windows, test))]
const EXPECTED_FILES: usize = 12;

#[derive(Serialize, Deserialize)]
struct Pack {
    schema: u32,
    files: BTreeMap<String, String>,
}

/// The build script writes this list from the generated tables. Empty in a
/// build made before `cargo xtask gen-data`, which then has no pack to send.
#[cfg(any(windows, test))]
mod source {
    include!(concat!(env!("OUT_DIR"), "/game_data_files.rs"));
}

/// A hash over the files alone, so the sender and receiver agree regardless
/// of the envelope around them.
fn digest(files: &BTreeMap<String, String>) -> String {
    let bytes = serde_json::to_vec(files).expect("a string map serialises");
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[cfg(any(windows, test))]
fn compressed(pack: &Pack) -> Result<Vec<u8>> {
    let bytes = serde_json::to_vec(pack)?;
    let mut encoder = GzEncoder::new(Vec::new(), Compression::best());
    encoder.write_all(&bytes)?;
    Ok(encoder.finish()?)
}

fn decoded(bytes: &[u8]) -> Result<Pack> {
    let mut decoder = GzDecoder::new(bytes).take(MAX_UNPACKED + 1);
    let mut json = Vec::new();
    decoder.read_to_end(&mut json).context("gunzip")?;
    ensure!(
        json.len() as u64 <= MAX_UNPACKED,
        "game data pack too large"
    );
    let pack: Pack = serde_json::from_slice(&json).context("game data json")?;
    ensure!(
        pack.schema == SCHEMA,
        "unsupported game data schema {}",
        pack.schema
    );
    Ok(pack)
}

/// The pack Windows sends, once per connection. `None` when the build has no
/// generated tables.
#[cfg(any(windows, test))]
pub fn encode() -> Option<(u32, String, String)> {
    static ENCODED: OnceLock<Option<(u32, String, String)>> = OnceLock::new();
    ENCODED
        .get_or_init(|| {
            if source::FILES.len() != EXPECTED_FILES {
                tracing::warn!(
                    files = source::FILES.len(),
                    "game data pack incomplete; not sharing game tables"
                );
                return None;
            }
            let mut files = BTreeMap::new();
            for (key, bytes) in source::FILES {
                let text = std::str::from_utf8(bytes).ok()?;
                files.insert((*key).to_owned(), text.to_owned());
            }
            let hash = digest(&files);
            let bytes = compressed(&Pack {
                schema: SCHEMA,
                files,
            })
            .ok()?;
            Some((SCHEMA, hash, B64.encode(bytes)))
        })
        .clone()
}

/// Saves a received pack, returning whether it differed from the saved one.
/// Invalid, corrupt or newer-schema packs are refused; the old one stays.
pub fn accept(storage: &Storage, schema: u32, hash: &str, payload: &str) -> Result<bool> {
    ensure!(schema == SCHEMA, "unsupported game data schema {schema}");
    let bytes = B64.decode(payload).context("base64")?;
    let pack = decoded(&bytes)?;
    ensure!(digest(&pack.files) == hash, "game data hash mismatch");

    let dir = storage.dir();
    std::fs::create_dir_all(dir)?;
    let pack_file = dir.join(PACK);
    let hash_file = dir.join(HASH);
    // The sidecar alone can outlive a deleted or damaged pack.
    let same = std::fs::read_to_string(&hash_file)
        .ok()
        .is_some_and(|saved| saved.trim() == hash)
        && std::fs::read(&pack_file)
            .ok()
            .and_then(|saved| decoded(&saved).ok())
            .is_some_and(|saved| digest(&saved.files) == hash);
    if same {
        return Ok(false);
    }
    write_atomic(&pack_file, &bytes)?;
    write_atomic(&hash_file, hash.as_bytes())?;
    tracing::info!(
        files = pack.files.len(),
        bytes = bytes.len(),
        "game data pack saved"
    );
    Ok(true)
}

/// The saved pack, as JSON, for the page to read at startup.
#[cfg(any(target_os = "linux", test))]
pub fn read(storage: &Storage) -> Result<Option<String>> {
    let dir = storage.dir();
    let file = dir.join(PACK);
    let Ok(bytes) = std::fs::read(&file) else {
        return Ok(None);
    };
    let pack = decoded(&bytes)?;
    if let Ok(saved) = std::fs::read_to_string(dir.join(HASH))
        && digest(&pack.files) != saved.trim()
    {
        // A crash between writing the pack and its sidecar must not hide a
        // valid pack; the next connection repairs the sidecar.
        tracing::warn!("game data hash sidecar is stale");
    }
    Ok(Some(serde_json::to_string(&pack)?))
}

/// Writes through a temporary file, so a crash cannot leave a half pack that
/// the next start would trust.
fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let temporary = path.with_extension("tmp");
    std::fs::write(&temporary, bytes)?;
    if path.exists() {
        std::fs::remove_file(path)?;
    }
    std::fs::rename(&temporary, path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pack(files: &[(&str, &str)]) -> BTreeMap<String, String> {
        files
            .iter()
            .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
            .collect()
    }

    fn payload(files: &BTreeMap<String, String>) -> (String, String) {
        let hash = digest(files);
        let bytes = compressed(&Pack {
            schema: SCHEMA,
            files: files.clone(),
        })
        .expect("pack");
        (hash, B64.encode(bytes))
    }

    #[test]
    fn a_pack_round_trips_and_a_repeat_is_not_new() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let store = Storage::open(dir.path().to_owned());
        let files = pack(&[("names", "{\"characters\":{}}"), ("planner", "{}")]);
        let (hash, payload) = payload(&files);

        assert!(accept(&store, SCHEMA, &hash, &payload)?);
        let saved = read(&store)?.expect("saved pack");
        let saved: Pack = serde_json::from_str(&saved)?;
        assert_eq!(saved.files, files);
        assert!(!accept(&store, SCHEMA, &hash, &payload)?);

        // A deleted pack with its hash sidecar left behind is restored.
        std::fs::remove_file(dir.path().join(PACK))?;
        assert!(accept(&store, SCHEMA, &hash, &payload)?);
        Ok(())
    }

    #[test]
    fn a_generated_build_has_a_complete_pack() -> Result<()> {
        if source::FILES.is_empty() {
            return Ok(());
        }
        assert_eq!(source::FILES.len(), EXPECTED_FILES);
        let (schema, hash, payload) = encode().expect("pack");
        assert_eq!(schema, SCHEMA);
        assert_eq!(hash.len(), 64);
        let bytes = B64.decode(payload)?;
        let pack = decoded(&bytes)?;
        assert_eq!(digest(&pack.files), hash);
        Ok(())
    }

    #[test]
    fn a_wrong_hash_or_schema_keeps_the_old_pack() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let store = Storage::open(dir.path().to_owned());
        let files = pack(&[("names", "{}")]);
        let (hash, payload) = payload(&files);
        assert!(accept(&store, SCHEMA, &hash, &payload)?);

        assert!(accept(&store, SCHEMA, "wrong", &payload).is_err());
        assert!(accept(&store, SCHEMA + 1, &hash, &payload).is_err());
        assert!(read(&store)?.is_some());
        Ok(())
    }
}

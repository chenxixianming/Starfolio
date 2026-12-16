// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Optional local recordings of exactly what auto sync delivers to the decoder.
//! Never write from the elevated helper, include these in logs or send them to peers.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, SyncSender, TrySendError};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

use chrono::DateTime;
use serde::Serialize;
use tauri::State;
use teyvatme_core::pcapng::PcapngWriter;

use crate::snapshots::{SnapshotError, Storage};

const SETTING: &str = "sync.recordFrames";
const LIMIT: u64 = 2 * 1024 * 1024 * 1024;
const FILE: &str = "login.pcapng";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Off,
    Waiting,
    Recording,
    Full,
    Failed,
    Overloaded,
}

impl Status {
    fn ready(self) -> bool {
        matches!(self, Self::Waiting | Self::Recording)
    }
}

#[derive(Clone)]
pub struct Recorder {
    dir: PathBuf,
    inner: Arc<Mutex<Control>>,
}

struct Control {
    status: Arc<Mutex<Status>>,
    worker: Option<Worker>,
}

struct Worker {
    tx: Option<SyncSender<(u64, Vec<u8>)>>,
    handle: JoinHandle<()>,
}

impl Recorder {
    pub fn load(storage: &Storage) -> Self {
        Self::new(
            storage.dir().join("recordings"),
            storage.setting(SETTING).as_deref() == Some("true"),
        )
    }

    fn new(dir: PathBuf, on: bool) -> Self {
        Self {
            dir,
            inner: Arc::new(Mutex::new(Control::new(on))),
        }
    }

    fn status(&self) -> Status {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        *inner.status.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// No file or thread until the first frame. A slow disk must never
    /// back up the pipe during the login burst. Report a gap and stop.
    pub fn frame(&self, at_ms: u64, frame: &[u8]) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let Control { status, worker } = &mut *inner;
        let mut phase = status.lock().unwrap_or_else(|e| e.into_inner());
        if !phase.ready() {
            return;
        }
        if worker.is_none() {
            match Worker::start(self.dir.clone(), status.clone()) {
                Ok(new) => *worker = Some(new),
                Err(_) => {
                    *phase = Status::Failed;
                    tracing::warn!("could not start the recording writer");
                    return;
                }
            }
        }
        if let Some(worker) = worker
            && let Some(tx) = &worker.tx
            && let Err(err) = tx.try_send((at_ms, frame.to_vec()))
        {
            // Close the file after the queued prefix, even if the user
            // leaves the switch on for the rest of the session.
            worker.tx = None;
            *phase = match err {
                TrySendError::Full(_) => Status::Overloaded,
                TrySendError::Disconnected(_) => Status::Failed,
            };
            tracing::warn!("recording stopped: the writer could not take a frame");
        }
    }

    /// Drain frames already accepted, including when auto sync exits.
    /// A new game gets its own file. Keep failures visible until toggled off.
    pub fn finish(&self) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.finish();
    }

    fn set(&self, on: bool) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let mut old = std::mem::replace(&mut *inner, Control::new(on));
        // Frames arriving during a switch-off go straight to the decoder.
        drop(inner);
        old.finish();
    }

    fn configure(&self, storage: &Storage, on: bool) -> Result<Status, SnapshotError> {
        // A database error must not prevent stopping a running recording.
        if !on {
            self.set(false);
        }
        storage.set_setting(SETTING, &on.to_string())?;
        if on {
            self.set(true);
        }
        Ok(self.status())
    }
}

impl Control {
    fn new(on: bool) -> Self {
        Self {
            status: Arc::new(Mutex::new(if on { Status::Waiting } else { Status::Off })),
            worker: None,
        }
    }

    fn finish(&mut self) {
        if let Some(Worker { tx, handle }) = self.worker.take() {
            drop(tx);
            let failed = handle.join().is_err();
            let mut phase = self.status.lock().unwrap_or_else(|e| e.into_inner());
            if failed {
                *phase = Status::Failed;
            } else if *phase == Status::Recording {
                *phase = Status::Waiting;
            }
        }
    }
}

impl Worker {
    fn start(dir: PathBuf, status: Arc<Mutex<Status>>) -> io::Result<Self> {
        let (tx, rx) = mpsc::sync_channel(8192);
        let handle = thread::Builder::new()
            .name("starfolio-recording".to_owned())
            .spawn(move || {
                let result = write_frames(&dir, rx, &status, LIMIT);
                if let Err(reason) = result {
                    *status.lock().unwrap_or_else(|e| e.into_inner()) = reason;
                    tracing::warn!(?reason, "local recording stopped");
                }
            })?;
        Ok(Self {
            tx: Some(tx),
            handle,
        })
    }
}

fn remaining(dir: &Path, limit: u64) -> io::Result<u64> {
    fs::create_dir_all(dir)?;
    let mut left = limit;
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            match entry.path().join(FILE).metadata() {
                Ok(meta) => left = left.saturating_sub(meta.len()),
                Err(err) if err.kind() == io::ErrorKind::NotFound => {}
                Err(err) => return Err(err),
            }
        }
    }
    Ok(left)
}

fn create(dir: &Path, at_ms: u64) -> io::Result<PcapngWriter> {
    let name = i64::try_from(at_ms)
        .ok()
        .and_then(DateTime::from_timestamp_millis)
        .map(|t| t.format("%Y-%m-%d_%H-%M-%S%.3fZ").to_string())
        .unwrap_or_else(|| at_ms.to_string());
    // Create an exclusive directory, even after a clock adjustment. The
    // replay tests expect one login.pcapng per directory.
    let folder = tempfile::Builder::new()
        .prefix(&format!("{name}-"))
        .tempdir_in(dir)?;
    let writer = PcapngWriter::new(folder.path().join(FILE))?;
    let _ = folder.keep();
    Ok(writer)
}

fn write_frames(
    dir: &Path,
    rx: Receiver<(u64, Vec<u8>)>,
    status: &Mutex<Status>,
    limit: u64,
) -> Result<(), Status> {
    let mut left = remaining(dir, limit).map_err(|_| Status::Failed)?;
    let mut file = None;
    for (at_ms, frame) in rx {
        // PcapngWriter: 64 bytes of headers, then a 36-byte enhanced
        // packet block plus its 32-bit aligned payload. Never split a frame.
        let size =
            36 + (frame.len() as u64).next_multiple_of(4) + if file.is_none() { 64 } else { 0 };
        left = left.checked_sub(size).ok_or(Status::Full)?;
        let first = file.is_none();
        let writer = match &mut file {
            Some(writer) => writer,
            None => file.insert(create(dir, at_ms).map_err(|_| Status::Failed)?),
        };
        writer
            .write_packet(at_ms.saturating_mul(1_000_000), &frame)
            .map_err(|_| Status::Failed)?;
        if first {
            let mut phase = status.lock().unwrap_or_else(|e| e.into_inner());
            if *phase == Status::Waiting {
                *phase = Status::Recording;
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn recording_status(recorder: State<'_, Recorder>) -> Status {
    recorder.status()
}

#[tauri::command]
pub async fn set_capture_recording(
    recorder: State<'_, Recorder>,
    storage: State<'_, Storage>,
    on: bool,
) -> Result<Status, SnapshotError> {
    recorder.configure(&storage, on)
}

#[tauri::command]
pub fn open_recording_dir(recorder: State<'_, Recorder>) -> Result<(), SnapshotError> {
    fs::create_dir_all(&recorder.dir).map_err(|err| SnapshotError::OpenFolder(err.to_string()))?;
    tauri_plugin_opener::open_path(&recorder.dir, None::<&str>)
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

#[cfg(test)]
mod tests {
    use teyvatme_core::recording::Recording;

    use super::*;

    fn files(dir: &Path) -> Vec<PathBuf> {
        fs::read_dir(dir)
            .unwrap()
            .map(|entry| entry.unwrap().path().join(FILE))
            .collect()
    }

    #[test]
    fn off_by_default_and_persistent_only_after_opt_in() {
        let root = tempfile::tempdir().unwrap();
        let storage = Storage::open(root.path().to_path_buf());
        let recorder = Recorder::load(&storage);
        assert_eq!(recorder.status(), Status::Off);
        recorder.frame(10, b"before");
        assert!(!recorder.dir.exists());
        assert_eq!(recorder.configure(&storage, true).unwrap(), Status::Waiting);
        let recorder = Recorder::load(&storage);
        assert_eq!(recorder.status(), Status::Waiting);
        assert!(!recorder.dir.exists());
        let link = recorder.clone();
        link.frame(20, b"login");
        link.frame(21, b"unrecognised");
        assert_eq!(recorder.configure(&storage, false).unwrap(), Status::Off);
        assert_eq!(Recorder::load(&storage).status(), Status::Off);
        link.frame(22, b"after");
        assert_eq!(recorder.status(), Status::Off);
        let paths = files(&recorder.dir);
        assert_eq!(paths.len(), 1);
        let mut reader = Recording::open(&paths[0]).unwrap();
        let first = reader.next_frame().unwrap().unwrap();
        assert_eq!(first.timestamp_ns, Some(20_000_000));
        assert_eq!(first.link_type, 1);
        assert_eq!(first.data, b"login");
        assert_eq!(reader.next_frame().unwrap().unwrap().data, b"unrecognised");
        assert!(reader.next_frame().unwrap().is_none());
        assert!(!reader.truncated());
    }

    #[test]
    fn separate_runs_never_overwrite_even_at_the_same_timestamp() {
        let dir = tempfile::tempdir().unwrap();
        let recorder = Recorder::new(dir.path().to_path_buf(), false);
        recorder.set(true);
        for _ in 0..2 {
            for n in 0_u32..3000 {
                recorder.frame(123456, &n.to_le_bytes());
            }
            recorder.finish();
            assert_eq!(recorder.status(), Status::Waiting);
        }
        let paths = files(dir.path());
        assert_eq!(paths.len(), 2);
        for path in paths {
            let mut reader = Recording::open(&path).unwrap();
            for n in 0_u32..3000 {
                assert_eq!(reader.next_frame().unwrap().unwrap().data, n.to_le_bytes());
            }
            assert!(reader.next_frame().unwrap().is_none());
            assert!(!reader.truncated());
        }
    }

    #[test]
    fn quota_counts_headers_padding_and_previous_runs_without_deleting_any() {
        let dir = tempfile::tempdir().unwrap();
        let status = Mutex::new(Status::Waiting);
        for _ in 0..2 {
            let (tx, rx) = mpsc::channel();
            tx.send((1, vec![1, 2, 3])).unwrap();
            tx.send((2, vec![4])).unwrap();
            drop(tx);
            assert_eq!(
                write_frames(dir.path(), rx, &status, 104),
                Err(Status::Full)
            );
            let paths = files(dir.path());
            assert_eq!(paths.len(), 1);
            assert_eq!(paths[0].metadata().unwrap().len(), 104);
        }
    }

    #[test]
    fn a_full_queue_closes_the_recording_instead_of_silently_skipping_frames() {
        let dir = tempfile::tempdir().unwrap();
        let recorder = Recorder::new(dir.path().to_path_buf(), true);
        let (tx, rx) = mpsc::sync_channel(1);
        recorder.inner.lock().unwrap().worker = Some(Worker {
            tx: Some(tx),
            handle: thread::spawn(|| {}),
        });
        recorder.frame(1, b"first");
        recorder.frame(2, b"overflow");
        assert_eq!(recorder.status(), Status::Overloaded);
        assert_eq!(rx.try_recv().unwrap(), (1, b"first".to_vec()));
        recorder.frame(3, b"after");
        assert_eq!(rx.try_recv(), Err(mpsc::TryRecvError::Disconnected));
        recorder.finish();
        assert_eq!(recorder.status(), Status::Overloaded);
    }

    #[test]
    fn inaccessible_destination_stops_only_the_recording() {
        let file = tempfile::NamedTempFile::new().unwrap();
        let recorder = Recorder::new(file.path().to_path_buf(), true);
        recorder.frame(10, b"data");
        recorder.finish();
        assert_eq!(recorder.status(), Status::Failed);
        recorder.set(false);
        assert_eq!(recorder.status(), Status::Off);
    }
}

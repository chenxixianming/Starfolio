// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! A single, explicitly selected account. No command forwarding or database sharing.
mod address;
#[cfg_attr(not(windows), allow(dead_code, reason = "the decoder is Windows only"))]
pub mod cadence;
mod data;
mod replica;
mod wire;

use std::net::{Shutdown, TcpListener, TcpStream, UdpSocket};
use std::sync::{
    Arc, Mutex, MutexGuard,
    atomic::{AtomicBool, AtomicU64, Ordering},
};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
#[cfg(windows)]
use tauri::State;
use tauri::{AppHandle, Manager};

use crate::snapshots::{self, Storage};

const LINK: &str = "devices.link.v1";
const RATE: &str = "sync.refreshSeconds";
static SECONDS: AtomicU64 = AtomicU64::new(15);

#[cfg(windows)]
pub fn refresh() -> Duration {
    Duration::from_secs(SECONDS.load(Ordering::Relaxed))
}

#[cfg(windows)]
#[tauri::command]
pub fn set_refresh(storage: State<'_, Storage>, seconds: u64) -> Result<(), String> {
    if !matches!(seconds, 1 | 5 | 15) {
        return Err("interval".into());
    }
    storage
        .set_setting(RATE, &seconds.to_string())
        .map_err(|_| "storage")?;
    SECONDS.store(seconds, Ordering::Relaxed);
    Ok(())
}

#[derive(Clone, Serialize, Deserialize)]
struct Config {
    address: String,
    secret: String,
    uid: u64,
}

#[derive(Default)]
struct Connection {
    stopped: AtomicBool,
    socket: Mutex<Option<TcpStream>>,
    status: Mutex<(&'static str, Option<i64>)>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Connection {
    fn active(&self) -> bool {
        !self.stopped.load(Ordering::Acquire)
    }

    fn stop(&self) {
        self.stopped.store(true, Ordering::Release);
        if let Some(stream) = lock(&self.socket).take() {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }

    fn phase(&self, phase: &'static str) {
        lock(&self.status).0 = phase;
    }
    fn updated(&self) {
        lock(&self.status).1 = Some(crate::wishes::now_ms());
    }
}

#[derive(Default)]
struct Active(Mutex<Option<(Config, Arc<Connection>)>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    address: String,
    uid: Option<u64>,
    phase: &'static str,
    updated: Option<i64>,
    seconds: u64,
}

fn suggested() -> String {
    // UDP connect only selects a route, it sends no packet.
    (|| {
        let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
        socket.connect("192.168.1.1:24880").ok()?;
        let address = format!("{}:24880", socket.local_addr().ok()?.ip());
        address::lan(&address).map(|a| a.to_string())
    })()
    .unwrap_or_default()
}

#[tauri::command]
pub fn link_status(app: AppHandle) -> Status {
    let state = app.state::<Active>();
    let slot = lock(&state.0);
    let seconds = SECONDS.load(Ordering::Relaxed);
    if let Some((config, link)) = slot.as_ref() {
        let (phase, updated) = *lock(&link.status);
        Status {
            address: config.address.clone(),
            uid: Some(config.uid),
            phase,
            updated,
            seconds,
        }
    } else {
        Status {
            address: if cfg!(windows) {
                suggested()
            } else {
                String::new()
            },
            uid: None,
            phase: "off",
            updated: None,
            seconds,
        }
    }
}

#[tauri::command]
pub fn stop_link(app: AppHandle) -> Result<(), String> {
    let state = app.state::<Active>();
    let mut slot = lock(&state.0);
    if let Some((_, link)) = slot.take() {
        link.stop();
    }
    if cfg!(target_os = "linux") && app.state::<Storage>().clear_live() {
        use tauri::Emitter;
        let _ = app.emit("snapshots-changed", ());
    }
    app.state::<Storage>()
        .set_setting(LINK, "null")
        .map_err(|_| "storage".into())
}

#[tauri::command]
pub fn start_link(
    app: AppHandle,
    address: String,
    uid: u64,
    secret: String,
) -> Result<String, String> {
    let storage = app.state::<Storage>();
    if uid == 0 || uid > u64::from(u32::MAX) {
        return Err("uid".into());
    }
    if cfg!(windows)
        && !snapshots::rows(&storage)
            .map_err(|_| "storage")?
            .iter()
            .any(|row| row.uid == Some(uid) && row.has_raw)
    {
        return Err("uid".into());
    }
    let secret = if cfg!(windows) {
        wire::invite().map_err(|_| "random")?
    } else {
        secret
    };
    let config = Config {
        address,
        secret,
        uid,
    };
    let result = if cfg!(windows) {
        format!("{}#{}#{}", config.address, uid, config.secret)
    } else {
        String::new()
    };
    launch(&app, config, true)?;
    Ok(result)
}

/// The game data pack last received from Windows, as JSON, for the page.
#[cfg(target_os = "linux")]
pub fn stored_pack(storage: &Storage) -> anyhow::Result<Option<String>> {
    data::read(storage)
}

pub fn init(app: &AppHandle) {
    app.manage(Active::default());
    let storage = app.state::<Storage>();
    if let Some(rate @ (1 | 5 | 15)) = storage.setting(RATE).and_then(|v| v.parse().ok()) {
        SECONDS.store(rate, Ordering::Relaxed);
    }
    if let Some(config) = storage
        .setting(LINK)
        .and_then(|s| serde_json::from_str::<Config>(&s).ok())
        && launch(app, config.clone(), false).is_err()
    {
        let failed = Arc::new(Connection::default());
        failed.phase("unavailable");
        *lock(&app.state::<Active>().0) = Some((config, failed));
    }
}

fn launch(app: &AppHandle, config: Config, save: bool) -> Result<(), String> {
    let address = address::lan(&config.address).ok_or("address")?;
    wire::decode(&config.secret).map_err(|_| "key")?;
    let state = app.state::<Active>();
    let mut slot = lock(&state.0);
    if slot.is_some() {
        return Err("active".into());
    }
    let listener = if cfg!(windows) {
        let socket = TcpListener::bind(address).map_err(|_| "bind")?;
        socket.set_nonblocking(true).map_err(|_| "bind")?;
        Some(socket)
    } else {
        None
    };
    if save {
        app.state::<Storage>()
            .set_setting(
                LINK,
                &serde_json::to_string(&config).map_err(|_| "storage")?,
            )
            .map_err(|_| "storage")?;
    }
    let link = Arc::new(Connection::default());
    link.phase(if cfg!(windows) {
        "waiting"
    } else {
        "connecting"
    });
    *slot = Some((config.clone(), link.clone()));
    let app = app.clone();
    thread::spawn(move || {
        while link.active() {
            let stream = if let Some(listener) = &listener {
                match listener.accept() {
                    Ok((stream, peer)) if address::lan(&peer.to_string()).is_some() => stream,
                    _ => {
                        thread::sleep(Duration::from_millis(150));
                        continue;
                    }
                }
            } else {
                match TcpStream::connect_timeout(&address.into(), Duration::from_secs(4)) {
                    Ok(stream) => stream,
                    Err(_) => {
                        link.phase("retry");
                        thread::sleep(Duration::from_secs(3));
                        continue;
                    }
                }
            };
            {
                let mut socket = lock(&link.socket);
                if !link.active() {
                    break;
                }
                let Ok(clone) = stream.try_clone() else {
                    continue;
                };
                *socket = Some(clone);
            }
            match wire::Channel::open(stream, &config.secret, listener.is_some()) {
                Ok(mut channel) => {
                    link.phase("online");
                    if listener.is_some() {
                        let _ = replica::publish(&app, &link, config.uid, &mut channel);
                    } else {
                        let _ = replica::receive(&app, &link, config.uid, &mut channel);
                        if link.active() && app.state::<Storage>().clear_live() {
                            use tauri::Emitter;
                            let _ = app.emit("snapshots-changed", ());
                        }
                    }
                    link.phase(if listener.is_some() {
                        "waiting"
                    } else {
                        "retry"
                    });
                }
                Err(err) => {
                    let kind = err
                        .downcast_ref::<std::io::Error>()
                        .map(std::io::Error::kind);
                    let phase = if kind == Some(std::io::ErrorKind::PermissionDenied) {
                        "auth"
                    } else if listener.is_some() {
                        "waiting"
                    } else {
                        "retry"
                    };
                    if link.active() {
                        tracing::warn!(
                            ?kind,
                            server = listener.is_some(),
                            "device handshake failed"
                        );
                        link.phase(phase);
                    }
                }
            }
            lock(&link.socket).take();
            thread::sleep(Duration::from_millis(if listener.is_some() {
                100
            } else {
                3000
            }));
        }
    });
    Ok(())
}

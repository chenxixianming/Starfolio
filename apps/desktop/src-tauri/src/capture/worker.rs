// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The decoding thread. It owns the decoder (upstream's `PlayerData` may not
//! be shared between threads) and tells the supervisor what happened. A panic
//! in here stops decoding only: the panic hook in main.rs lets this thread
//! go, and the supervisor sees the thread gone.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};

use storage::LiveWish;
use teyvatme_core::decode::KeyReport;
use teyvatme_core::delta::{self, Keyed};
use teyvatme_core::wish::hub::WishEvent;

use super::decoder::{Decoder, Exported, GameEvent};
use super::now_ms;
use super::settle::Settle;
use crate::sharing::{cadence::Cadence, refresh};

pub const THREAD_NAME: &str = "starfolio-decoder";

/// How long the thread sleeps when nothing is due.
const IDLE: Duration = Duration::from_secs(1);

/// Session traffic this recent means the game is being read.
pub(super) const READING_TTL: u64 = 10_000;

/// Server frames are counted per window this long (ms): a login sends
/// thousands within seconds, a game idling at its title screen a few, however
/// long it idles.
const BURST_WINDOW_MS: u64 = 15_000;

pub enum Input {
    Frame(Vec<u8>, u64),
    /// When the game process started.
    GameStarted(Option<u64>),
    /// An export for a snapshot now, answered on `reply`; with
    /// `only_if_changed`, none when nothing upstream's diff covers changed
    /// since the last export handed out.
    Export {
        only_if_changed: bool,
        reply: Sender<Option<Exported>>,
    },
}

pub enum Output {
    /// The sniffer's key situation changed.
    Key(KeyReport),
    /// A login is under way (a new connection, or a handshake).
    Connection,
    /// A new login's data replaced the account held so far.
    NewLogin,
    ChineseClient(bool),
    /// The capture delivers only this PC's sends.
    OneWay,
    /// The login's data has settled: its first snapshot.
    Settled(Exported),
    /// The connection a settled login was read from ended: its export, kept
    /// (when something changed) before a new login (another account, maybe)
    /// replaces it.
    Ended(Exported),
    /// An export of a settled login while data keeps coming, at most every
    /// 15 s: the supervisor stores what changed since the one before.
    Batch(Exported),
    Preview(Exported),
    /// An export failed (serialising it, which should not happen).
    ExportFailed,
    /// Wish history messages, with the login's UID when known.
    Wish(Vec<WishEvent>, Option<u32>),
    /// Wishes made, with the login's UID when known.
    LiveWishes(Vec<LiveWish>, Option<u32>),
    /// Gear changes the game confirmed.
    Game(Vec<GameEvent>),
}

/// Shared with the supervisor: when commands under the session key last
/// arrived (unix ms), and the most frames the server sent within one burst
/// window since the sniffer last started over.
#[derive(Default)]
pub struct Clocks {
    pub session_traffic: AtomicU64,
    pub busiest_window: AtomicU64,
}

impl Clocks {
    /// A disconnect may only be noticed at the next login, hours later.
    /// Date the export itself at the last read in that case: exporting the
    /// old account at the new time can manufacture a daily reset.
    fn export_at(&self, now: u64) -> u64 {
        let last = self.session_traffic.load(Ordering::Relaxed);
        if last != 0 && now.saturating_sub(last) > READING_TTL {
            last
        } else {
            now
        }
    }
}

/// The busiest burst window since the sniffer last started over. Not since
/// the last `Output::Connection`: a handshake goes by every 11 s or so while
/// playing, which would cut a login into pieces (seen in the recordings).
#[derive(Default)]
pub(super) struct Burst {
    start_ms: u64,
    last: u64,
    base: u64,
    most: u64,
}

impl Burst {
    #[cfg(test)]
    pub(super) fn most(&self) -> u64 {
        self.most
    }

    /// `received`: the server's frames since the sniffer last started over,
    /// at `at_ms`.
    pub(super) fn on_frame(&mut self, at_ms: u64, received: u64) -> u64 {
        // The counter went back: a new session, so a new count.
        if received < self.last {
            *self = Self {
                start_ms: at_ms,
                last: 0,
                base: 0,
                most: 0,
            };
        }
        if at_ms.saturating_sub(self.start_ms) >= BURST_WINDOW_MS {
            self.start_ms = at_ms;
            self.base = received;
        }
        self.last = received;
        self.most = self.most.max(received - self.base);
        self.most
    }
}

pub fn run(
    mut decoder: Decoder,
    input: &Receiver<Input>,
    clocks: &Arc<Clocks>,
    out: impl Fn(Output),
) {
    let mut settle = Settle::default();
    let mut key = decoder.key();
    // Whether this login has settled: batches come only after.
    let mut settled = false;
    // A stop can request the final export before the supervisor handles
    // Ended. Keep its time even if traffic for the next login has begun.
    let mut ended_at = None;
    // The last export a save took. Settled and Ended do not count: the
    // supervisor drops them when a stop was queued before them.
    let mut handed_out: Option<Keyed> = None;
    let mut cadence = Cadence::default();
    let mut burst = Burst::default();

    loop {
        let now = Instant::now();
        let wait = [
            settle.remaining(now, decoder.login_parts()),
            cadence.wait(now, refresh()),
        ]
        .into_iter()
        .flatten()
        .fold(IDLE, Duration::min);
        match input.recv_timeout(wait) {
            Ok(Input::Frame(frame, at_ms)) => {
                let mut fed = decoder.feed(frame, at_ms);
                if fed.new_login {
                    settle = Settle::default();
                    settled = false;
                    ended_at = None;
                    handed_out = None;
                    cadence = Cadence::default();
                    out(Output::NewLogin);
                }
                if fed.connection {
                    out(Output::Connection);
                }
                if fed.reset && settled {
                    let at = clocks.export_at(now_ms());
                    if let Ok(Some(mut exported)) = decoder.export(at) {
                        ended_at = Some(at);
                        settled = false;
                        cadence = Cadence::default();
                        exported.causes = decoder.take_causes();
                        out(Output::Ended(exported));
                    }
                }
                if let Some(chinese) = fed.chinese_client {
                    out(Output::ChineseClient(chinese));
                }
                if !fed.wish.is_empty() {
                    out(Output::Wish(std::mem::take(&mut fed.wish), decoder.uid()));
                }
                if !fed.live.is_empty() {
                    out(Output::LiveWishes(
                        std::mem::take(&mut fed.live),
                        decoder.uid(),
                    ));
                }
                if !fed.game.is_empty() {
                    out(Output::Game(std::mem::take(&mut fed.game)));
                }
                if fed.one_way {
                    out(Output::OneWay);
                }
                let report = decoder.key();
                if report != key {
                    key = report;
                    out(Output::Key(report));
                }
                if fed.session_traffic {
                    clocks.session_traffic.store(at_ms, Ordering::Relaxed);
                }
                let busiest = burst.on_frame(at_ms, decoder.received_since_reset());
                clocks.busiest_window.store(busiest, Ordering::Relaxed);
                if fed.data {
                    settle.on_data(Instant::now(), decoder.login_parts());
                }
                if fed.applied && settled {
                    cadence.changed();
                }
            }
            Ok(Input::GameStarted(started_ms)) => decoder.set_game_started(started_ms),
            Ok(Input::Export {
                only_if_changed,
                reply,
            }) => {
                let at = ended_at.unwrap_or_else(|| clocks.export_at(now_ms()));
                let mut exported = decoder.export_keyed(at).unwrap_or_else(|_| {
                    out(Output::ExportFailed);
                    None
                });
                let unchanged = only_if_changed
                    && exported
                        .as_ref()
                        .and_then(|exported| exported.keyed.as_ref())
                        .zip(handed_out.as_ref())
                        .is_some_and(|(keyed, handed_out)| {
                            delta::diff(handed_out, keyed).is_empty()
                        });
                if unchanged {
                    let _ = reply.send(None);
                    continue;
                }
                if let Some(exported) = &mut exported {
                    exported.causes = decoder.take_causes();
                }
                // Only an export that reached the supervisor counts as handed
                // out: one it gave up waiting for was never stored.
                let keyed = exported
                    .as_ref()
                    .and_then(|exported| exported.keyed.clone());
                if reply.send(exported).is_ok() && keyed.is_some() {
                    handed_out = keyed;
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }

        let now = Instant::now();
        if settle.poll(now, decoder.login_parts()) {
            match decoder.export(clocks.export_at(now_ms())) {
                Ok(Some(exported)) => {
                    settled = true;
                    decoder.keep_causes(true);
                    out(Output::Settled(exported));
                }
                // The account went (a new login replaced it) in between.
                Ok(None) => {}
                Err(_) => out(Output::ExportFailed),
            }
        }
        if let Some(durable) = cadence.poll(now, refresh())
            && settled
            && let Ok(Some(mut exported)) = decoder.export(clocks.export_at(now_ms()))
        {
            if durable {
                exported.causes = decoder.take_causes();
                out(Output::Batch(exported));
            } else {
                out(Output::Preview(exported));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reconnect_hours_later_cannot_reset_the_previous_logins_commissions() {
        use crate::capture::commissions::Progress;
        use teyvatme_protocol::CommissionProgress;

        let reset = 20 * 3_600_000; // 04:00 UTC+8
        let last = reset - 63 * 60_000;
        let reconnect = reset + 690 * 60_000;
        let clocks = Clocks::default();
        clocks.session_traffic.store(last, Ordering::Relaxed);
        let mut progress = Progress::new(vec![[56, 60, 2012]]);
        let done = CommissionProgress {
            reward_id: 2012,
            counts: vec![4, 1],
        };
        assert!(progress.notify(26810, &done, last, || Some(60)));
        assert_eq!(progress.at(reconnect).unwrap().finished, 0);
        let at = clocks.export_at(reconnect);
        assert_eq!(at, last);
        assert_eq!(progress.at(at).unwrap().finished, 4);
    }

    #[test]
    fn active_saves_use_the_current_time_and_stale_saves_stop_at_the_last_read() {
        let clocks = Clocks::default();
        let at = 1_000_000;
        assert_eq!(clocks.export_at(at), at);
        clocks.session_traffic.store(at, Ordering::Relaxed);
        let limit = at + READING_TTL;
        assert_eq!(clocks.export_at(limit), limit);
        assert_eq!(clocks.export_at(limit + 1), at);
        clocks.session_traffic.store(limit + 2, Ordering::Relaxed);
        assert_eq!(clocks.export_at(limit + 3), limit + 3);
    }

    #[test]
    fn a_long_idle_never_adds_up_to_a_burst() {
        let mut burst = Burst::default();
        // Two frames a second for an hour at the title screen.
        let mut most = 0;
        for second in 0..3600 {
            most = burst.on_frame(second * 1000, second * 2);
        }
        assert!(most <= 2 * BURST_WINDOW_MS / 1000 + 2, "{most}");
    }

    #[test]
    fn a_login_is_a_burst_whenever_it_comes() {
        // After ten idle minutes, a login of 2,000 frames within three
        // seconds, starting at each second around a window's edge.
        for start in 595..605 {
            let mut burst = Burst::default();
            let mut received = 0;
            for second in 0..start {
                received += 1;
                burst.on_frame(second * 1000, received);
            }
            for frame in 0..2000 {
                received += 1;
                burst.on_frame(start * 1000 + frame * 3 / 2, received);
            }
            // Split by a window's edge, one half still holds 1,000.
            assert!(burst.most >= 999, "start {start}: {}", burst.most);
        }
    }

    #[test]
    fn a_new_session_counts_afresh() {
        let mut burst = Burst::default();
        burst.on_frame(0, 0);
        assert_eq!(burst.on_frame(1000, 500), 500);
        assert_eq!(burst.on_frame(2000, 3), 3);
        assert_eq!(burst.on_frame(20_000, 10), 3);
    }
}

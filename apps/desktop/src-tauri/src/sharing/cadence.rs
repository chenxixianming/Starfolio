// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Changes wake the UI clock. Only history consumes the decoder's pending causes.
use std::time::{Duration, Instant};

pub const HISTORY: Duration = Duration::from_secs(15);

#[derive(Default)]
pub struct Cadence {
    history: Option<Instant>,
    displayed: Option<Instant>,
    pending: bool,
    dirty: bool,
}

impl Cadence {
    pub fn changed(&mut self) {
        self.pending = true;
        self.dirty = true;
    }

    pub fn wait(&self, now: Instant, refresh: Duration) -> Option<Duration> {
        if !self.pending {
            return None;
        }
        let history = self.history.map_or(now, |last| last + HISTORY);
        let next = if self.dirty {
            history.min(self.displayed.map_or(now, |last| last + refresh))
        } else {
            history
        };
        Some(next.saturating_duration_since(now))
    }

    /// None if still waiting, true for a durable batch, false for a preview.
    pub fn poll(&mut self, now: Instant, refresh: Duration) -> Option<bool> {
        if self.wait(now, refresh) != Some(Duration::ZERO) {
            return None;
        }
        let durable = self.history.is_none_or(|last| now >= last + HISTORY);
        if durable {
            self.history = Some(now);
            self.pending = false;
        }
        self.displayed = Some(now);
        self.dirty = false;
        Some(durable)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn previews_never_postpone_history() {
        let start = Instant::now();
        for interval in [1, 5, 15] {
            let mut clock = Cadence::default();
            let refresh = Duration::from_secs(interval);
            for second in 0..=30 {
                let now = start + Duration::from_secs(second);
                clock.changed();
                assert_eq!(
                    clock.poll(now, refresh),
                    (second % interval == 0).then_some(second % 15 == 0)
                );
            }
        }
    }

    #[test]
    fn switch_live_and_flush_after_last_preview() {
        let mut clock = Cadence::default();
        let t = Instant::now();
        let at = |n| t + Duration::from_secs(n);
        clock.changed();
        assert_eq!(clock.poll(t, HISTORY), Some(true));
        clock.changed();
        assert_eq!(clock.poll(at(2), HISTORY), None);
        assert_eq!(clock.poll(at(2), Duration::from_secs(1)), Some(false));
        assert_eq!(
            clock.wait(at(3), Duration::from_secs(1)),
            Some(Duration::from_secs(12))
        );
        assert_eq!(clock.poll(at(15), HISTORY), Some(true));
        assert_eq!(clock.wait(at(32), HISTORY), None);
        clock.changed();
        assert_eq!(clock.poll(at(32), HISTORY), Some(true));
    }
}

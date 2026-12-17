// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Older clients could flush a closed login on the *next* connection. The
//! resulting export belongs in history, but its save time is not play time.

use std::collections::BTreeMap;

use account::delta::Change;
use anyhow::Result;

use super::{Db, Snapshot, decompress};

/// Be conservative with old records. A quiet stretch by itself proves nothing.
/// Only consider isolated saves across the 04:00 UTC+8 reset, after at least
/// an hour without a snapshot or a batch.
fn isolated(previous: i64, end: i64) -> bool {
    let day = |ms: i64| (ms.div_euclid(1000) + 4 * 3600).div_euclid(86400);
    end.saturating_sub(previous) >= 3_600_000 && day(end) > day(previous)
}

/// The export clock alone can reset these two fields, even with the game closed.
fn only_commission_reset(bytes: &[u8]) -> bool {
    let Ok(changes) =
        decompress(bytes).and_then(|json| Ok(serde_json::from_slice::<Vec<Change>>(&json)?))
    else {
        return false;
    };
    !changes.is_empty()
        && changes.iter().all(|change| {
            let Some(after) = &change.after else {
                return false;
            };
            (change.path == ["gi_tasks", "commissions", "finished"] && after == 0)
                || (change.path == ["gi_tasks", "commissions", "claimed"] && after == false)
        })
}

impl Db {
    /// The list includes only the newest batch, and only if newer than the
    /// final snapshot. Consult the indexed tail of suspect sessions so that
    /// a long login with regular changes still counts in full.
    pub(super) fn adjust_playtime(&self, list: &mut [Snapshot]) -> Result<()> {
        let mut tail = self.conn.prepare(
            "SELECT at, causes IS NULL, changes FROM batches
             WHERE session = ?1 ORDER BY id DESC LIMIT 2",
        )?;
        let mut previous = BTreeMap::new();
        for row in list.iter_mut().rev() {
            let Some(session) = row.session else { continue };
            let Some((id, saved)) = previous.insert(session, (row.id, row.taken_at)) else {
                continue;
            };
            if !isolated(saved, row.taken_at) {
                continue;
            }
            let mut batches = tail.query([session])?;
            let Some(last) = batches.next()? else {
                continue;
            };
            let at: i64 = last.get(0)?;
            if at == row.taken_at && last.get::<_, bool>(1)? {
                let changes: Vec<u8> = last.get(2)?;
                let prior = match batches.next()? {
                    Some(batch) => saved.max(batch.get(0)?),
                    None => saved,
                };
                if isolated(prior, at) && only_commission_reset(&changes) {
                    row.played_until = Some(prior);
                }
            } else if id != session
                && (1..=15_000).contains(&at.saturating_sub(saved))
                && isolated(at, row.taken_at)
            {
                // A final batch was still queued at logout (15 s cadence).
                // The later snapshot just flushed it, with no new changes.
                row.played_until = Some(at);
            }
        }
        Ok(())
    }
}

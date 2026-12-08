// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Local viewing history for the guide viewer. One SQLite database under the
//! app-local `video` directory; it is never part of game snapshots, exports or
//! device-link payloads.

use std::path::Path;
use std::sync::Mutex;

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;

const SCHEMA_VERSION: i64 = 1;
const MAX_TITLE: usize = 300;
const MAX_AUTHOR: usize = 120;
const MAX_URL: usize = 2048;

/// A row of the local history. Times are milliseconds; `watched_at_ms` is
/// host UTC, independent of anything the site reports.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub bvid: String,
    pub part_key: String,
    pub cid: Option<String>,
    pub page_no: u32,
    pub title: String,
    pub part_title: String,
    pub author: String,
    pub cover_url: Option<String>,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub completed: bool,
    pub watched_at_ms: i64,
}

pub struct History {
    conn: Mutex<Connection>,
}

impl History {
    /// Opens or creates the database. The parent directory must exist.
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let conn = Connection::open(path)?;
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        Self::migrate(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    fn migrate(conn: &Connection) -> rusqlite::Result<()> {
        let version: i64 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if version > SCHEMA_VERSION {
            // Keep the file: a newer build may still read it.
            return Ok(());
        }
        if version < 1 {
            conn.execute_batch(
                "BEGIN;
                 CREATE TABLE IF NOT EXISTS video_history (
                   account_key TEXT NOT NULL,
                   bvid TEXT NOT NULL,
                   part_key TEXT NOT NULL,
                   cid TEXT,
                   page_no INTEGER NOT NULL,
                   title TEXT NOT NULL,
                   part_title TEXT NOT NULL,
                   author TEXT NOT NULL,
                   cover_url TEXT,
                   position_ms INTEGER NOT NULL,
                   duration_ms INTEGER,
                   completed INTEGER NOT NULL DEFAULT 0,
                   watched_at_ms INTEGER NOT NULL,
                   PRIMARY KEY (account_key, bvid, part_key)
                 );
                 CREATE INDEX IF NOT EXISTS video_history_recent
                   ON video_history(account_key, watched_at_ms DESC, bvid, part_key);
                 PRAGMA user_version = 1;
                 COMMIT;",
            )?;
        }
        Ok(())
    }

    pub fn list(
        &self,
        account: &str,
        limit: u32,
        unfinished: bool,
        cursor: Option<i64>,
    ) -> rusqlite::Result<Vec<Row>> {
        let limit = i64::from(limit.clamp(1, 100));
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        let mut statement = conn.prepare(
            "SELECT bvid, part_key, cid, page_no, title, part_title, author,
                    cover_url, position_ms, duration_ms, completed, watched_at_ms
             FROM video_history
             WHERE account_key = ?1
               AND (?2 IS NULL OR watched_at_ms < ?2)
               AND (?3 = 0 OR completed = 0)
             ORDER BY watched_at_ms DESC, bvid, part_key
             LIMIT ?4",
        )?;
        let rows = statement.query_map(
            params![account, cursor, i64::from(unfinished), limit],
            |row| {
                Ok(Row {
                    bvid: row.get(0)?,
                    part_key: row.get(1)?,
                    cid: row.get(2)?,
                    page_no: row.get(3)?,
                    title: row.get(4)?,
                    part_title: row.get(5)?,
                    author: row.get(6)?,
                    cover_url: row.get(7)?,
                    position_ms: row.get(8)?,
                    duration_ms: row.get(9)?,
                    completed: row.get::<_, i64>(10)? != 0,
                    watched_at_ms: row.get(11)?,
                })
            },
        )?;
        rows.collect()
    }

    pub fn get(&self, account: &str, bvid: &str, part_key: &str) -> rusqlite::Result<Option<Row>> {
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.query_row(
            "SELECT bvid, part_key, cid, page_no, title, part_title, author,
                    cover_url, position_ms, duration_ms, completed, watched_at_ms
             FROM video_history
             WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
            params![account, bvid, part_key],
            |row| {
                Ok(Row {
                    bvid: row.get(0)?,
                    part_key: row.get(1)?,
                    cid: row.get(2)?,
                    page_no: row.get(3)?,
                    title: row.get(4)?,
                    part_title: row.get(5)?,
                    author: row.get(6)?,
                    cover_url: row.get(7)?,
                    position_ms: row.get(8)?,
                    duration_ms: row.get(9)?,
                    completed: row.get::<_, i64>(10)? != 0,
                    watched_at_ms: row.get(11)?,
                })
            },
        )
        .optional()
    }

    pub fn latest_for_bvid(&self, account: &str, bvid: &str) -> rusqlite::Result<Option<Row>> {
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.query_row(
            "SELECT bvid, part_key, cid, page_no, title, part_title, author,
                    cover_url, position_ms, duration_ms, completed, watched_at_ms
             FROM video_history
             WHERE account_key = ?1 AND bvid = ?2
             ORDER BY watched_at_ms DESC
             LIMIT 1",
            params![account, bvid],
            |row| {
                Ok(Row {
                    bvid: row.get(0)?,
                    part_key: row.get(1)?,
                    cid: row.get(2)?,
                    page_no: row.get(3)?,
                    title: row.get(4)?,
                    part_title: row.get(5)?,
                    author: row.get(6)?,
                    cover_url: row.get(7)?,
                    position_ms: row.get(8)?,
                    duration_ms: row.get(9)?,
                    completed: row.get::<_, i64>(10)? != 0,
                    watched_at_ms: row.get(11)?,
                })
            },
        )
        .optional()
    }

    /// The newest row for a page, whether its key is verified or provisional.
    pub fn for_page(&self, account: &str, bvid: &str, page: u32) -> rusqlite::Result<Option<Row>> {
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.query_row(
            "SELECT bvid, part_key, cid, page_no, title, part_title, author,
                    cover_url, position_ms, duration_ms, completed, watched_at_ms
             FROM video_history
             WHERE account_key = ?1 AND bvid = ?2 AND page_no = ?3
             ORDER BY watched_at_ms DESC
             LIMIT 1",
            params![account, bvid, page],
            |row| {
                Ok(Row {
                    bvid: row.get(0)?,
                    part_key: row.get(1)?,
                    cid: row.get(2)?,
                    page_no: row.get(3)?,
                    title: row.get(4)?,
                    part_title: row.get(5)?,
                    author: row.get(6)?,
                    cover_url: row.get(7)?,
                    position_ms: row.get(8)?,
                    duration_ms: row.get(9)?,
                    completed: row.get::<_, i64>(10)? != 0,
                    watched_at_ms: row.get(11)?,
                })
            },
        )
        .optional()
    }

    pub fn upsert(&self, account: &str, row: &Row) -> rusqlite::Result<()> {
        let row = clipped(row);
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.execute(
            "INSERT INTO video_history
               (account_key, bvid, part_key, cid, page_no, title, part_title,
                author, cover_url, position_ms, duration_ms, completed, watched_at_ms)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
             ON CONFLICT(account_key, bvid, part_key) DO UPDATE SET
               cid = excluded.cid,
               page_no = excluded.page_no,
               title = excluded.title,
               part_title = excluded.part_title,
               author = excluded.author,
               cover_url = excluded.cover_url,
               position_ms = excluded.position_ms,
               duration_ms = excluded.duration_ms,
               completed = excluded.completed,
               watched_at_ms = excluded.watched_at_ms",
            params![
                account,
                row.bvid,
                row.part_key,
                row.cid,
                row.page_no,
                row.title,
                row.part_title,
                row.author,
                row.cover_url,
                row.position_ms,
                row.duration_ms,
                i64::from(row.completed),
                row.watched_at_ms,
            ],
        )?;
        Ok(())
    }

    pub fn remove(&self, account: &str, bvid: &str, part_key: &str) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.execute(
            "DELETE FROM video_history WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
            params![account, bvid, part_key],
        )?;
        Ok(())
    }

    pub fn clear(&self, account: &str) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        conn.execute(
            "DELETE FROM video_history WHERE account_key = ?1",
            params![account],
        )?;
        Ok(())
    }

    /// Replaces the provisional `p:<page>` key with the verified `cid:<id>`
    /// once the site tells us the real part identity. If both rows exist, the
    /// newer sample wins.
    pub fn promote(
        &self,
        account: &str,
        bvid: &str,
        page_no: u32,
        cid: &str,
    ) -> rusqlite::Result<()> {
        let provisional = format!("p:{page_no}");
        let verified = format!("cid:{cid}");
        if provisional == verified {
            return Ok(());
        }
        let mut conn = self.conn.lock().unwrap_or_else(|err| err.into_inner());
        let tx = conn.transaction()?;
        let old = tx
            .query_row(
                "SELECT position_ms, duration_ms, completed, watched_at_ms
                 FROM video_history
                 WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
                params![account, bvid, provisional],
                |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, Option<i64>>(1)?,
                        row.get::<_, i64>(2)? != 0,
                        row.get::<_, i64>(3)?,
                    ))
                },
            )
            .optional()?;
        let Some((position, duration, completed, watched_at)) = old else {
            tx.commit()?;
            return Ok(());
        };
        let existing = tx
            .query_row(
                "SELECT watched_at_ms FROM video_history
                 WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
                params![account, bvid, verified],
                |row| row.get::<_, i64>(0),
            )
            .optional()?;
        match existing {
            Some(existing_at) if existing_at >= watched_at => {
                tx.execute(
                    "DELETE FROM video_history
                     WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
                    params![account, bvid, provisional],
                )?;
            }
            Some(_) => {
                tx.execute(
                    "DELETE FROM video_history
                     WHERE account_key = ?1 AND bvid = ?2 AND part_key = ?3",
                    params![account, bvid, verified],
                )?;
                tx.execute(
                    "UPDATE video_history
                     SET part_key = ?1, cid = ?2, position_ms = ?3,
                         duration_ms = ?4, completed = ?5
                     WHERE account_key = ?6 AND bvid = ?7 AND part_key = ?8",
                    params![
                        verified,
                        cid,
                        position,
                        duration,
                        i64::from(completed),
                        account,
                        bvid,
                        provisional,
                    ],
                )?;
            }
            None => {
                tx.execute(
                    "UPDATE video_history
                     SET part_key = ?1, cid = ?2
                     WHERE account_key = ?3 AND bvid = ?4 AND part_key = ?5",
                    params![verified, cid, account, bvid, provisional],
                )?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}

fn clipped(row: &Row) -> Row {
    let mut row = row.clone();
    row.title = clip(&row.title, MAX_TITLE);
    row.part_title = clip(&row.part_title, MAX_TITLE);
    row.author = clip(&row.author, MAX_AUTHOR);
    row.cover_url = row.cover_url.as_deref().and_then(|url| {
        let url = clip(url, MAX_URL);
        (url.starts_with("https://") || url.starts_with("http://")).then_some(url)
    });
    row.position_ms = row.position_ms.max(0);
    row.duration_ms = row.duration_ms.filter(|duration| *duration > 0);
    if let Some(duration) = row.duration_ms {
        row.position_ms = row.position_ms.min(duration);
    }
    row
}

fn clip(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn row(bvid: &str, part_key: &str, page: u32, at: i64) -> Row {
        Row {
            bvid: bvid.to_owned(),
            part_key: part_key.to_owned(),
            cid: part_key.strip_prefix("cid:").map(str::to_owned),
            page_no: page,
            title: "title".to_owned(),
            part_title: "part".to_owned(),
            author: "author".to_owned(),
            cover_url: None,
            position_ms: 10_000,
            duration_ms: Some(100_000),
            completed: false,
            watched_at_ms: at,
        }
    }

    fn open() -> (tempfile::TempDir, History) {
        let dir = tempdir().expect("temp dir");
        let history = History::open(&dir.path().join("video_history.db")).expect("open");
        (dir, history)
    }

    #[test]
    fn rows_are_per_account_and_newest_first() {
        let (_dir, history) = open();
        history
            .upsert("guest", &row("BV1", "p:1", 1, 10))
            .expect("guest");
        history
            .upsert("mid:1", &row("BV1", "p:1", 1, 20))
            .expect("user");
        history
            .upsert("guest", &row("BV2", "p:1", 1, 30))
            .expect("guest 2");

        let guest = history.list("guest", 10, false, None).expect("guest list");
        assert_eq!(guest.len(), 2);
        assert_eq!(guest[0].bvid, "BV2");
        let user = history.list("mid:1", 10, false, None).expect("user list");
        assert_eq!(user.len(), 1);
        assert_eq!(user[0].bvid, "BV1");
    }

    #[test]
    fn a_row_is_updated_in_place_and_can_be_removed() {
        let (_dir, history) = open();
        let mut saved = row("BV1", "p:2", 2, 10);
        history.upsert("guest", &saved).expect("insert");
        saved.position_ms = 90_000;
        saved.completed = true;
        history.upsert("guest", &saved).expect("update");
        let got = history
            .get("guest", "BV1", "p:2")
            .expect("get")
            .expect("row");
        assert_eq!(got.position_ms, 90_000);
        assert!(got.completed);
        history.remove("guest", "BV1", "p:2").expect("remove");
        assert!(history.get("guest", "BV1", "p:2").expect("get").is_none());
    }

    #[test]
    fn unfinished_and_cursor_filters_work() {
        let (_dir, history) = open();
        history
            .upsert("guest", &row("BV1", "p:1", 1, 10))
            .expect("one");
        let mut done = row("BV2", "p:1", 1, 20);
        done.completed = true;
        history.upsert("guest", &done).expect("two");
        history
            .upsert("guest", &row("BV3", "p:1", 1, 30))
            .expect("three");

        let unfinished = history.list("guest", 10, true, None).expect("unfinished");
        assert_eq!(unfinished.len(), 2);
        assert!(unfinished.iter().all(|row| !row.completed));
        let older = history.list("guest", 10, false, Some(30)).expect("older");
        assert_eq!(older.len(), 2);
        assert!(older.iter().all(|row| row.watched_at_ms < 30));
    }

    #[test]
    fn a_provisional_part_is_promoted_to_its_cid() {
        let (_dir, history) = open();
        history
            .upsert("guest", &row("BV1", "p:2", 2, 10))
            .expect("insert");
        history.promote("guest", "BV1", 2, "123").expect("promote");
        assert!(history.get("guest", "BV1", "p:2").expect("old").is_none());
        let got = history
            .get("guest", "BV1", "cid:123")
            .expect("new")
            .expect("row");
        assert_eq!(got.cid.as_deref(), Some("123"));
        assert_eq!(got.position_ms, 10_000);
    }

    #[test]
    fn promotion_keeps_the_newer_row_on_a_collision() {
        let (_dir, history) = open();
        let mut provisional = row("BV1", "p:2", 2, 10);
        provisional.position_ms = 20_000;
        let mut verified = row("BV1", "cid:123", 2, 20);
        verified.position_ms = 90_000;
        history.upsert("guest", &provisional).expect("provisional");
        history.upsert("guest", &verified).expect("verified");
        history.promote("guest", "BV1", 2, "123").expect("promote");
        assert!(history.get("guest", "BV1", "p:2").expect("old").is_none());
        let got = history
            .get("guest", "BV1", "cid:123")
            .expect("new")
            .expect("row");
        assert_eq!(got.position_ms, 90_000);
    }

    #[test]
    fn clearing_one_account_leaves_the_other() {
        let (_dir, history) = open();
        history
            .upsert("guest", &row("BV1", "p:1", 1, 10))
            .expect("guest");
        history
            .upsert("mid:1", &row("BV2", "p:1", 1, 20))
            .expect("user");
        history.clear("guest").expect("clear");
        assert!(
            history
                .list("guest", 10, false, None)
                .expect("guest")
                .is_empty()
        );
        assert_eq!(
            history.list("mid:1", 10, false, None).expect("user").len(),
            1
        );
    }

    #[test]
    fn a_broken_file_is_an_error_not_a_reset() {
        let dir = tempdir().expect("temp dir");
        let path = dir.path().join("video_history.db");
        std::fs::write(&path, b"not sqlite").expect("write");
        assert!(History::open(&path).is_err());
        assert_eq!(std::fs::read(&path).expect("kept"), b"not sqlite");
    }

    #[test]
    fn metadata_is_bounded_and_urls_are_restricted() {
        let (_dir, history) = open();
        let mut saved = row("BV1", "p:1", 1, 10);
        saved.title = "x".repeat(MAX_TITLE + 50);
        saved.cover_url = Some("javascript:alert(1)".to_owned());
        history.upsert("guest", &saved).expect("insert");
        let got = history
            .get("guest", "BV1", "p:1")
            .expect("get")
            .expect("row");
        assert_eq!(got.title.chars().count(), MAX_TITLE);
        assert!(got.cover_url.is_none());
    }
}

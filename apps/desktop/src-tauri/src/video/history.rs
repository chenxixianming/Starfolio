// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub bvid: String,
    pub page: u32,
    pub cid: String,
    pub title: String,
    pub part: String,
    pub author: String,
    pub cover: String,
    pub position: f64,
    pub duration: f64,
    pub ended: bool,
}

pub(super) fn open(root: &Path) -> rusqlite::Result<Connection> {
    let mut db = Connection::open(root.join("video_history.db"))?;
    db.busy_timeout(std::time::Duration::from_secs(2))?;
    let schema: i64 = db.pragma_query_value(None, "user_version", |r| r.get(0))?;
    if schema > 1 {
        return Err(rusqlite::Error::InvalidQuery);
    }
    db.execute_batch("CREATE TABLE IF NOT EXISTS video_history(
        account_key TEXT NOT NULL, bvid TEXT NOT NULL, part_key TEXT NOT NULL, cid TEXT,
        page_no INTEGER NOT NULL, title TEXT NOT NULL, part_title TEXT NOT NULL,
        author TEXT NOT NULL, cover_url TEXT, position_ms INTEGER NOT NULL,
        duration_ms INTEGER, completed INTEGER NOT NULL, watched_at_ms INTEGER NOT NULL,
        PRIMARY KEY(account_key,bvid,part_key));
        CREATE INDEX IF NOT EXISTS video_history_recent ON video_history(account_key,watched_at_ms DESC,bvid,part_key);
        PRAGMA user_version=1;")?;
    // Keep schema v1 readable by the stable build. Consolidate old per-part rows
    // once, before enforcing the new key, including when timestamps tie.
    let migrated:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='video_history_series')",[],|r|r.get(0))?;
    if !migrated {
        let tx = db.transaction()?;
        tx.execute_batch("DELETE FROM video_history WHERE rowid IN (
          SELECT id FROM (SELECT rowid AS id, ROW_NUMBER() OVER (
            PARTITION BY account_key,bvid ORDER BY watched_at_ms DESC,rowid DESC
          ) AS ordinal FROM video_history) WHERE ordinal>1);
          CREATE UNIQUE INDEX IF NOT EXISTS video_history_series ON video_history(account_key,bvid);")?;
        tx.commit()?;
    }
    Ok(db)
}

pub(super) fn recent(db: &Connection, owner: &str, offset: u32) -> rusqlite::Result<Vec<Entry>> {
    let mut query=db.prepare("SELECT bvid,page_no,COALESCE(cid,''),title,part_title,author,COALESCE(cover_url,''),position_ms,COALESCE(duration_ms,0),completed
        FROM video_history WHERE account_key=? ORDER BY watched_at_ms DESC,bvid,part_key LIMIT 60 OFFSET ?")?;
    query
        .query_map(params![owner, offset], |row| {
            Ok(Entry {
                bvid: row.get(0)?,
                page: row.get(1)?,
                cid: row.get(2)?,
                title: row.get(3)?,
                part: row.get(4)?,
                author: row.get(5)?,
                cover: row.get(6)?,
                position: row.get::<_, f64>(7)? / 1000.,
                duration: row.get::<_, f64>(8)? / 1000.,
                ended: row.get(9)?,
            })
        })?
        .collect()
}
fn key(page: u32, cid: &str) -> String {
    if cid.is_empty() {
        format!("p:{page}")
    } else {
        format!("cid:{cid}")
    }
}

pub(super) fn save(db: &mut Connection, owner: &str, row: &Entry) -> rusqlite::Result<()> {
    if !super::bv(&row.bvid)
        || !(1..=10000).contains(&row.page)
        || row.cid.len() > 24
        || !row.cid.bytes().all(|b| b.is_ascii_digit())
        || !(0.01..=604800.).contains(&row.duration)
        || !(0.0..=row.duration + 1.).contains(&row.position)
        || row.title.len() + row.part.len() + row.author.len() + row.cover.len() > 8192
    {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let tx = db.transaction()?;
    tx.execute("INSERT OR REPLACE INTO video_history
        (account_key,bvid,part_key,cid,page_no,title,part_title,author,cover_url,position_ms,duration_ms,completed,watched_at_ms)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CAST(unixepoch('subsec')*1000 AS INTEGER))",
        params![owner,row.bvid,key(row.page,&row.cid),row.cid,row.page,row.title,row.part,row.author,row.cover,
        (row.position*1000.).round() as i64,(row.duration*1000.).round() as i64,row.ended])?;
    tx.commit()
}
pub(super) fn remove(db: &Connection, owner: &str, item: Option<&Entry>) -> rusqlite::Result<()> {
    if let Some(row) = item {
        db.execute(
            "DELETE FROM video_history WHERE account_key=? AND bvid=?",
            params![owner, row.bvid],
        )?;
    } else {
        db.execute("DELETE FROM video_history WHERE account_key=?", [owner])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn upgrade_uses_last_watch_even_when_returning_to_an_earlier_part() {
        let tmp = tempfile::tempdir().unwrap();
        let db = open(tmp.path()).unwrap();
        db.execute_batch(
            "DROP INDEX video_history_series;
          INSERT INTO video_history VALUES
          ('guest','BV1234567890','p:8',NULL,8,'Title','','',NULL,32000,90000,0,100),
          ('guest','BV1234567890','p:2',NULL,2,'Title','','',NULL,12500,90000,0,200),
          ('mid:1','BV1234567890','p:8',NULL,8,'Title','','',NULL,56000,90000,0,300);",
        )
        .unwrap();
        drop(db);
        let db = open(tmp.path()).unwrap();
        let rows = recent(&db, "guest", 0).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0].page, rows[0].position), (2, 12.5));
        assert_eq!(recent(&db, "mid:1", 0).unwrap()[0].page, 8);
    }
    #[test]
    fn local_history_is_scoped_and_persistent() {
        let tmp = tempfile::tempdir().unwrap();
        let mut db = open(tmp.path()).unwrap();
        let mut e = Entry {
            bvid: "BV1234567890".into(),
            page: 1,
            cid: String::new(),
            title: "Guide".into(),
            part: String::new(),
            author: String::new(),
            cover: String::new(),
            position: 42.5,
            duration: 70.,
            ended: false,
        };
        save(&mut db, "guest", &e).unwrap();
        save(&mut db, "mid:2", &e).unwrap();
        e.cid = "99".into();
        e.position = 15.;
        save(&mut db, "guest", &e).unwrap();
        assert_eq!(recent(&db, "guest", 0).unwrap()[0].position, 15.);
        e.page = 2;
        e.cid = "100".into();
        e.ended = true;
        save(&mut db, "guest", &e).unwrap();
        drop(db);
        let db = open(tmp.path()).unwrap();
        let rows = recent(&db, "guest", 0).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0].page, rows[0].position), (2, 15.));
        remove(&db, "guest", Some(&e)).unwrap();
        assert!(recent(&db, "guest", 0).unwrap().is_empty());
        remove(&db, "guest", None).unwrap();
        assert!(recent(&db, "guest", 0).unwrap().is_empty());
        assert_eq!(recent(&db, "mid:2", 0).unwrap()[0].position, 42.5);
    }
}

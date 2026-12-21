// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Each account's wish history, kept for good: the game's history only goes
//! back about six months. Records come from UIGF files and from the game's
//! wish history API, and are told apart by their id, which the game gives.
//! Imported synthetic ids can be reconciled one-to-one by banner, item and time.

use std::collections::HashSet;

use anyhow::Result;
use rusqlite::{Transaction, params};

use super::Db;

pub(super) fn create_wishes(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        CREATE TABLE wishes (
            uid INTEGER NOT NULL,
            id INTEGER NOT NULL,
            -- The game's banner type: 100, 200, 301, 302, 400 or 500.
            gacha_type INTEGER NOT NULL,
            -- 0 when the source gave none.
            item_id INTEGER NOT NULL,
            -- As the source wrote them, in its language.
            name TEXT NOT NULL,
            item_type TEXT NOT NULL,
            rank INTEGER NOT NULL,
            -- Unix milliseconds.
            time INTEGER NOT NULL,
            PRIMARY KEY (uid, id)
        ) WITHOUT ROWID;
        ",
    )?;
    Ok(())
}

/// Keeps only what UIGF requires of a record and what the game data cannot
/// give: the item's rank, and its name and type when it has an id, are
/// looked up by the item id where shown. A record without an id keeps its
/// name and type to find the id by later, with newer game data.
pub(super) fn drop_wish_details(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        ALTER TABLE wishes DROP COLUMN rank;
        UPDATE wishes SET name = '', item_type = '' WHERE item_id != 0;
        ",
    )?;
    Ok(())
}

/// One wish.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Wish {
    pub id: u64,
    pub gacha_type: u32,
    /// 0 when the source gave none.
    pub item_id: u32,
    /// Kept only without an item id.
    pub name: String,
    pub item_type: String,
    pub time: i64,
}

impl Db {
    /// The account's wishes, oldest first.
    pub fn wishes(&self, uid: u64) -> Result<Vec<Wish>> {
        let mut statement = self.conn.prepare(
            "SELECT id, gacha_type, item_id, name, item_type, time
             FROM wishes WHERE uid = ?1 ORDER BY time, id",
        )?;
        let rows = statement.query_map([uid], |row| {
            Ok(Wish {
                id: row.get(0)?,
                gacha_type: row.get(1)?,
                item_id: row.get(2)?,
                name: row.get(3)?,
                item_type: row.get(4)?,
                time: row.get(5)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Adds the wishes not stored yet, in one transaction; how many were new.
    /// The name and type of those with an item id are not kept.
    pub fn add_wishes(&mut self, uid: u64, wishes: &[Wish]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let added = insert_wishes(&tx, uid, wishes, false)?;
        tx.commit()?;
        Ok(added)
    }

    /// As `add_wishes`, for records read from the game: a stored record they
    /// match by banner, item and time takes their id and banner type.
    pub fn add_read_wishes(&mut self, uid: u64, wishes: &[Wish]) -> Result<usize> {
        let before = self.conn.total_changes();
        let tx = self.conn.transaction()?;
        let added = insert_wishes(&tx, uid, wishes, true)?;
        tx.commit()?;
        if self.conn.total_changes() != before {
            self.wish_revision = self.wish_revision.wrapping_add(1);
        }
        Ok(added)
    }

    /// Pair with the row count to also detect replacements of imported ids.
    pub fn wish_revision(&self) -> u64 {
        self.wish_revision
    }

    /// Accounts with wish records, including accounts without a game snapshot.
    pub fn wish_uids(&self) -> Result<Vec<u64>> {
        let mut statement = self
            .conn
            .prepare("SELECT DISTINCT uid FROM wishes ORDER BY uid")?;
        Ok(statement
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?)
    }

    /// Whether the account has the wish `id` already.
    pub fn has_wish(&self, uid: u64, id: u64) -> Result<bool> {
        Ok(self.conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM wishes WHERE uid = ?1 AND id = ?2)",
            params![uid, id],
            |row| row.get(0),
        )?)
    }

    /// How many wishes the account has.
    pub fn wish_count(&self, uid: u64) -> Result<usize> {
        Ok(self
            .conn
            .query_row("SELECT COUNT(*) FROM wishes WHERE uid = ?1", [uid], |row| {
                row.get(0)
            })?)
    }

    /// Fills in the item id of the account's wishes stored without one,
    /// where `id_of(item_type, name)` knows the item, and drops their name
    /// and type, in one transaction; how many it filled.
    pub fn fill_item_ids(
        &mut self,
        uid: u64,
        id_of: impl Fn(&str, &str) -> Option<u32>,
    ) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let mut filled = 0;
        {
            let without: Vec<(u64, String, String)> = tx
                .prepare("SELECT id, item_type, name FROM wishes WHERE uid = ?1 AND item_id = 0")?
                .query_map([uid], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
                .collect::<rusqlite::Result<_>>()?;
            let mut update =
                tx.prepare(
                "UPDATE wishes SET item_id = ?3, name = '', item_type = '' WHERE uid = ?1 AND id = ?2",
            )?;
            for (id, item_type, name) in without {
                if let Some(item_id) = id_of(&item_type, &name) {
                    filled += update.execute(params![uid, id, item_id])?;
                }
            }
        }
        tx.commit()?;
        if filled > 0 {
            self.wish_revision = self.wish_revision.wrapping_add(1);
        }
        Ok(filled)
    }

    /// Moves the account's wishes `ids` stored on the character event's first
    /// banner (301) to its second (400), in one transaction; how many moved.
    pub fn move_to_second_banner(&mut self, uid: u64, ids: &[u64]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let mut moved = 0;
        {
            let mut update = tx.prepare(
                "UPDATE wishes SET gacha_type = 400 WHERE uid = ?1 AND id = ?2 AND gacha_type = 301",
            )?;
            for id in ids {
                moved += update.execute(params![uid, id])?;
            }
        }
        tx.commit()?;
        if moved > 0 {
            self.wish_revision = self.wish_revision.wrapping_add(1);
        }
        Ok(moved)
    }
}

/// Adds `wishes` whose id is not stored. One whose id is new but whose banner
/// (the character event's two counted as one), item and time match a stored
/// record with an id not in `wishes` is taken as that record, one for one;
/// with `adopt`, the stored record takes its id and banner type.
pub(super) fn insert_wishes(
    tx: &Transaction<'_>,
    uid: u64,
    wishes: &[Wish],
    adopt: bool,
) -> Result<usize> {
    let mut insert = tx.prepare(
        "INSERT INTO wishes (uid, id, gacha_type, item_id, name, item_type, time)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (uid, id) DO NOTHING",
    )?;
    let mut stored =
        tx.prepare("SELECT EXISTS (SELECT 1 FROM wishes WHERE uid = ?1 AND id = ?2)")?;
    let mut twins = tx.prepare(
        "SELECT id FROM wishes
         WHERE uid = ?1 AND item_id = ?2 AND time = ?3
           AND (gacha_type = ?4 OR (?4 IN (301, 400) AND gacha_type IN (301, 400)))
         ORDER BY id",
    )?;
    let mut take_over =
        tx.prepare("UPDATE wishes SET id = ?3, gacha_type = ?4 WHERE uid = ?1 AND id = ?2")?;
    let incoming: HashSet<u64> = wishes.iter().map(|wish| wish.id).collect();
    let mut matched = HashSet::new();
    let mut added = 0;
    for wish in wishes {
        if stored.query_row(params![uid, wish.id], |row| row.get::<_, bool>(0))? {
            continue;
        }
        if wish.item_id != 0 {
            let twin = twins
                .query_map(
                    params![uid, wish.item_id, wish.time, wish.gacha_type],
                    |row| row.get::<_, u64>(0),
                )?
                .collect::<rusqlite::Result<Vec<_>>>()?
                .into_iter()
                .find(|id| !incoming.contains(id) && !matched.contains(id));
            if let Some(twin) = twin {
                if adopt {
                    take_over.execute(params![uid, twin, wish.id, wish.gacha_type])?;
                    matched.insert(wish.id);
                } else {
                    matched.insert(twin);
                }
                continue;
            }
        }
        let named = wish.item_id == 0;
        added += insert.execute(params![
            uid,
            wish.id,
            wish.gacha_type,
            wish.item_id,
            if named { wish.name.as_str() } else { "" },
            if named { wish.item_type.as_str() } else { "" },
            wish.time
        ])?;
    }
    super::live_wishes::drop_recorded(tx, uid)?;
    Ok(added)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wish(id: u64, gacha_type: u32) -> Wish {
        Wish {
            id,
            gacha_type,
            item_id: 11_301,
            name: String::new(),
            item_type: String::new(),
            time: 1_000 + i64::try_from(id).unwrap_or(0),
        }
    }

    #[test]
    fn wishes_are_added_once_and_read_back_oldest_first() {
        let mut db = Db::open_in_memory().unwrap();
        assert_eq!(db.add_wishes(1, &[wish(3, 301), wish(1, 200)]).unwrap(), 2);
        assert_eq!(db.add_wishes(1, &[wish(1, 200), wish(2, 302)]).unwrap(), 1);
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [1, 2, 3]);
        assert_eq!(db.wishes(1).unwrap()[0], wish(1, 200));
        assert!(db.has_wish(1, 2).unwrap());
        assert!(!db.has_wish(2, 2).unwrap());
        assert_eq!(db.wish_count(1).unwrap(), 3);
    }

    fn pulled(id: u64, gacha_type: u32, item_id: u32, time: i64) -> Wish {
        Wish {
            id,
            gacha_type,
            item_id,
            name: String::new(),
            item_type: String::new(),
            time,
        }
    }

    #[test]
    fn a_read_record_takes_over_an_imported_one_with_a_made_up_id() {
        let mut db = Db::open_in_memory().unwrap();
        // A file with made-up ids, the character event's second banner written as the first.
        let file = [
            pulled(900_001, 301, 10_000_089, 5_000),
            pulled(900_002, 200, 11_301, 6_000),
            pulled(900_003, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_wishes(1, &file).unwrap(), 3);
        let read = [
            pulled(17, 400, 10_000_089, 5_000),
            pulled(18, 200, 11_301, 6_000),
            pulled(19, 200, 11_301, 6_000),
            pulled(20, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 1);
        assert_eq!(db.wishes(1).unwrap(), read);
        // Read again, or the file imported again: nothing new.
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 0);
        assert_eq!(db.add_wishes(1, &file).unwrap(), 0);
        assert_eq!(db.wish_count(1).unwrap(), 4);
    }

    #[test]
    fn replacing_an_id_is_visible_to_a_linked_device_even_if_the_count_is_unchanged() {
        let mut db = Db::open_in_memory().unwrap();
        let file = [
            pulled(15, 301, 11_301, 6_000),
            pulled(901, 301, 11_301, 6_000),
        ];
        db.add_wishes(1, &file).unwrap();
        let read = [
            pulled(15, 301, 11_301, 6_000),
            pulled(16, 400, 11_301, 6_000),
        ];
        let before = db.wish_revision();
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 0);
        let after = db.wish_revision();
        assert_ne!(before, after);
        assert_eq!(db.wishes(1).unwrap(), read);
        db.add_read_wishes(1, &read).unwrap();
        assert_eq!(after, db.wish_revision());
    }

    #[test]
    fn an_imported_record_matching_a_read_one_is_not_added() {
        let mut db = Db::open_in_memory().unwrap();
        let read = [
            pulled(17, 400, 10_000_089, 5_000),
            pulled(18, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 2);
        let file = [
            pulled(900_001, 301, 10_000_089, 5_000),
            pulled(900_002, 200, 11_301, 6_000),
            pulled(900_003, 200, 11_301, 6_000),
            pulled(900_004, 302, 11_301, 6_000),
        ];
        assert_eq!(db.add_wishes(1, &file).unwrap(), 2);
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [17, 18, 900_003, 900_004]);
    }

    #[test]
    fn wishes_are_read_back_by_time_then_id() {
        let mut db = Db::open_in_memory().unwrap();
        let wishes = [
            pulled(5, 200, 11_301, 2_000),
            pulled(900_000, 200, 11_302, 1_000),
        ];
        db.add_wishes(1, &wishes).unwrap();
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [900_000, 5]);
    }

    #[test]
    fn the_same_id_is_kept_per_account() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(7, 301)]).unwrap();
        assert_eq!(db.add_wishes(2, &[wish(7, 301)]).unwrap(), 1);
        assert_eq!(db.wish_count(2).unwrap(), 1);
    }

    #[test]
    fn item_ids_are_filled_in_where_known() {
        let mut db = Db::open_in_memory().unwrap();
        let without = |id, name: &str| Wish {
            item_id: 0,
            name: name.to_owned(),
            item_type: "Weapon".to_owned(),
            ..wish(id, 301)
        };
        db.add_wishes(
            1,
            &[without(1, "Known"), without(2, "Unknown"), wish(3, 301)],
        )
        .unwrap();
        db.add_wishes(2, &[without(1, "Known")]).unwrap();
        let id_of = |item_type: &str, name: &str| {
            (item_type == "Weapon" && name == "Known").then_some(11_302)
        };
        assert_eq!(db.fill_item_ids(1, id_of).unwrap(), 1);
        let ids: Vec<u32> = db.wishes(1).unwrap().iter().map(|w| w.item_id).collect();
        assert_eq!(ids, [11_302, 0, 11_301]);
        let names: Vec<String> = db.wishes(1).unwrap().into_iter().map(|w| w.name).collect();
        assert_eq!(names, ["", "Unknown", ""]);
        // Another account's are left alone, and filling again finds nothing.
        assert_eq!(db.wishes(2).unwrap()[0].item_id, 0);
        assert_eq!(db.fill_item_ids(1, id_of).unwrap(), 0);
    }

    #[test]
    fn only_wishes_on_the_first_character_banner_move_to_the_second() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(1, 301), wish(2, 301), wish(3, 302)])
            .unwrap();
        db.add_wishes(2, &[wish(1, 301)]).unwrap();
        assert_eq!(db.move_to_second_banner(1, &[1, 3, 4]).unwrap(), 1);
        let types: Vec<u32> = db.wishes(1).unwrap().iter().map(|w| w.gacha_type).collect();
        assert_eq!(types, [400, 301, 302]);
        assert_eq!(db.wishes(2).unwrap()[0].gacha_type, 301);
        assert_eq!(db.move_to_second_banner(1, &[1]).unwrap(), 0);
    }

    #[test]
    fn only_wishes_without_an_item_id_keep_their_name() {
        let mut db = Db::open_in_memory().unwrap();
        let named = Wish {
            name: "Test Sword".to_owned(),
            item_type: "Weapon".to_owned(),
            ..wish(1, 301)
        };
        let without = Wish {
            id: 2,
            item_id: 0,
            ..named.clone()
        };
        db.add_wishes(1, &[named, without.clone()]).unwrap();
        let stored = db.wishes(1).unwrap();
        assert_eq!(stored, [wish(1, 301), without]);
    }

    #[test]
    fn the_migration_drops_the_rank_and_the_names_of_known_items() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        let tx = conn.unchecked_transaction().unwrap();
        create_wishes(&tx).unwrap();
        tx.execute_batch(
            "INSERT INTO wishes VALUES (1, 1, 301, 11301, 'Test Sword', 'Weapon', 3, 5),
                                       (1, 2, 200, 0, 'Old Name', 'Weapon', 4, 6);",
        )
        .unwrap();
        drop_wish_details(&tx).unwrap();
        let columns: Vec<String> = tx
            .prepare("SELECT name FROM pragma_table_info('wishes')")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        assert_eq!(
            columns,
            [
                "uid",
                "id",
                "gacha_type",
                "item_id",
                "name",
                "item_type",
                "time"
            ]
        );
        let rows: Vec<(u64, u32, String, String, i64)> = tx
            .prepare("SELECT id, item_id, name, item_type, time FROM wishes ORDER BY id")
            .unwrap()
            .query_map([], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        assert_eq!(
            rows,
            [
                (1, 11_301, String::new(), String::new(), 5),
                (2, 0, "Old Name".to_owned(), "Weapon".to_owned(), 6),
            ]
        );
    }

    #[test]
    fn a_record_id_beyond_i32_round_trips() {
        let mut db = Db::open_in_memory().unwrap();
        let id = 1_764_000_000_000_000_123;
        db.add_wishes(1, &[wish(id, 301)]).unwrap();
        assert_eq!(db.wishes(1).unwrap()[0].id, id);
    }
}

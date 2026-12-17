// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Today's commission list when upstream left it unread. Beside the list the
//! game sends how many are finished and the city the player fixed their
//! commissions to (7.2: `{8: count, 3: city}`), and leaves out a 0 and an
//! unfixed city. Upstream tells the two apart by size alone, so it leaves a
//! list uncounted when both could be the count (a lone number no larger than
//! the list, or two unequal ones), and does not know a list with neither as
//! one at all. With it go the progress notifies, which upstream believes only
//! once one agrees with the list's count.
//!
//! A fixed city is the city of the list's commissions (by the capture pack's
//! table of their cities), so a number that is not that city is the count,
//! and of two the other one is. With no number none are finished and no city
//! is fixed. A lone number that is the list's city could be either, and stays
//! unread until [`Progress`] receives a verified progress notify.

use std::collections::HashMap;

use teyvatme_core::good::GiCommissions;
use teyvatme_protocol::{CommandMatch, CommissionProgress, DailyCommissions, GameCommand};

use super::anecdotes::{Field, Value, parse};

/// A day's commissions. A list with no number beside it is taken only when
/// whole: one commission's progress notify has its shape (7.2: one entry).
const DAILY_COMMISSIONS: usize = 4;

/// Counts the lists upstream could not, where the numbers beside them tell
/// it, and takes a whole list with no number for one with none finished.
/// `cities` is the city of each commission by id.
pub fn fill_in(
    classified: &mut [(u16, CommandMatch)],
    commands: &[GameCommand],
    cities: &HashMap<u32, u32>,
) {
    for (id, found) in classified {
        let Some(command) = commands.iter().find(|c| !c.sent && c.command_id == *id) else {
            continue;
        };
        match found {
            CommandMatch::Commissions(list) => {
                if list.finished.is_none() {
                    list.finished = count(&command.proto_data, cities)
                        .filter(|&finished| finished <= list.total);
                }
            }
            _ => {
                if bare_list(&command.proto_data, cities) {
                    *found = CommandMatch::Commissions(DailyCommissions {
                        total: DAILY_COMMISSIONS as u32,
                        finished: Some(0),
                    });
                }
            }
        }
    }
}

fn count(payload: &[u8], cities: &HashMap<u32, u32>) -> Option<u32> {
    let fields = parse(payload)?;
    let city = list_city(&fields, cities)?;
    let numbers: Vec<u64> = fields
        .iter()
        .filter_map(|field| varint(field.value))
        .collect();
    let finished = match *numbers.as_slice() {
        [only] if only != city => only,
        [a, b] if a == city && b != city => b,
        [a, b] if b == city && a != city => a,
        _ => return None,
    };
    u32::try_from(finished).ok()
}

/// Whether `payload` is nothing but a day's commissions, each of one city.
fn bare_list(payload: &[u8], cities: &HashMap<u32, u32>) -> bool {
    let Some(fields) = parse(payload) else {
        return false;
    };
    if fields.len() != DAILY_COMMISSIONS
        || fields.iter().any(|field| field.number != fields[0].number)
    {
        return false;
    }
    let mut ids = Vec::new();
    for field in &fields {
        let Value::Bytes(entry) = field.value else {
            return false;
        };
        let Some(entry) = parse(entry) else {
            return false;
        };
        let Some(values) = entry
            .iter()
            .map(|field| varint(field.value))
            .collect::<Option<Vec<_>>>()
        else {
            return false;
        };
        let known: Vec<u64> = values
            .into_iter()
            .filter(|&value| u32::try_from(value).is_ok_and(|id| cities.contains_key(&id)))
            .collect();
        let [id] = known[..] else {
            return false;
        };
        if ids.contains(&id) {
            return false;
        }
        ids.push(id);
    }
    list_city(&fields, cities).is_some()
}

/// The city every known commission in the list belongs to; None when none
/// is known or they disagree. Only the commission ids are keys of `cities`:
/// the entries' other numbers (the reward, the counters) are far smaller.
fn list_city(fields: &[Field<'_>], cities: &HashMap<u32, u32>) -> Option<u64> {
    let mut city = None;
    for field in fields {
        let Value::Bytes(entry) = field.value else {
            continue;
        };
        for value in parse(entry)?.iter().filter_map(|field| varint(field.value)) {
            let Some(&found) = u32::try_from(value).ok().and_then(|id| cities.get(&id)) else {
                continue;
            };
            if city.is_some_and(|city| city != found) {
                return None;
            }
            city = Some(found);
        }
    }
    city.map(u64::from)
}

fn varint(value: Value<'_>) -> Option<u64> {
    match value {
        Value::Varint(value) => Some(value),
        _ => None,
    }
}

/// Only accept the reply paired with the verified progress notify. The shape
/// matcher also sees unrelated messages and the reply itself as progress.
#[derive(Clone, Copy)]
struct RewardReply {
    command: u16,
    field: u64,
    reward_id: u32,
}

impl RewardReply {
    fn for_progress(id: u16, reward_id: u32) -> Option<Self> {
        let (command, field) = match id {
            26315 => (26619, 12), // 7.2
            26810 => (6993, 14),  // 7.3
            _ => return None,
        };
        Some(Self {
            command,
            field,
            reward_id,
        })
    }

    fn matches(self, command: &GameCommand) -> bool {
        !command.sent
            && command.command_id == self.command
            && command.proto_data.len() == 3
            && matches!(parse(&command.proto_data).as_deref(),
                Some([Field { number, value: Value::Varint(value) }])
                if *number == self.field && *value == u64::from(self.reward_id))
    }
}

/// China server reset at 04:00 UTC+8 (20:00 UTC on the previous date).
fn game_day(ms: u64) -> u64 {
    (ms / 1000 + 4 * 3600) / 86400
}

/// Keep verified progress separate from the upstream candidate learner.
/// The list still goes to core for login completeness and as a fallback.
pub struct Progress {
    /// [lowest, highest, reward id] for each range of Adventure Ranks.
    rewards: Vec<[u32; 3]>,
    reply: Option<RewardReply>,
    total: u32,
    day: Option<u64>,
    current: Option<GiCommissions>,
}

impl Progress {
    pub fn new(rewards: Vec<[u32; 3]>) -> Self {
        Self {
            rewards,
            reply: None,
            total: DAILY_COMMISSIONS as u32,
            day: None,
            current: None,
        }
    }

    pub fn new_login(&mut self) {
        *self = Self::new(std::mem::take(&mut self.rewards));
    }

    pub fn list(&mut self, list: &DailyCommissions, at_ms: u64) {
        if self.day != Some(game_day(at_ms)) {
            self.current = None;
            self.reply = None;
            self.day = Some(game_day(at_ms));
        }
        self.total = list.total;
    }

    pub fn notify(
        &mut self,
        id: u16,
        progress: &CommissionProgress,
        at_ms: u64,
        rank: impl FnOnce() -> Option<u32>,
    ) -> bool {
        let Some(reply) = RewardReply::for_progress(id, progress.reward_id) else {
            return false;
        };
        if self.day == Some(game_day(at_ms))
            && self.reply.is_some_and(|old| old.command != reply.command)
        {
            return false;
        }
        if rank().and_then(|rank| self.reward_for(rank)) != Some(progress.reward_id) {
            return false;
        }
        let Some(count) = finished(&progress.counts, self.total) else {
            return false;
        };
        self.reply = Some(reply);
        self.record(at_ms, count, progress.counts.len() == 2)
    }

    /// The standalone final reply may arrive long after the progress notify.
    /// Return the command that changed the state for the saved batch's causes.
    pub fn claim(
        &mut self,
        commands: &[GameCommand],
        at_ms: u64,
        rank: impl FnOnce() -> Option<u32>,
    ) -> Option<u16> {
        // A delayed duplicate from yesterday must not claim today's reward.
        if self.day != Some(game_day(at_ms)) || self.current.is_none() {
            return None;
        }
        let reply = self.reply?;
        if !commands.iter().any(|c| reply.matches(c))
            || self.reward_for(rank()?)? != reply.reward_id
        {
            return None;
        }
        self.record(at_ms, self.total, true)
            .then_some(reply.command)
    }

    fn record(&mut self, at_ms: u64, finished: u32, claimed: bool) -> bool {
        let next = GiCommissions {
            total: self.total,
            finished,
            claimed: Some(claimed),
        };
        let day = game_day(at_ms);
        if self.day == Some(day)
            && let Some(old) = self.current
            && (old == next || old.claimed == Some(true) || old.finished > finished)
        {
            return false;
        }
        self.day = Some(day);
        self.current = Some(next);
        true
    }

    /// An online session can cross reset before any new list or notify.
    pub fn at(&self, now_ms: u64) -> Option<GiCommissions> {
        if self.day? != game_day(now_ms) {
            return Some(GiCommissions {
                total: self.total,
                finished: 0,
                claimed: Some(false),
            });
        }
        self.current
    }

    fn reward_for(&self, rank: u32) -> Option<u32> {
        self.rewards
            .iter()
            .find(|[lowest, highest, _]| (*lowest..=*highest).contains(&rank))
            .map(|row| row[2])
    }
}

/// The count a notify says for a list of `total`, read as upstream reads it:
/// none, the count, or all of them with the reward taken.
fn finished(counts: &[u32], total: u32) -> Option<u32> {
    match *counts {
        [] => Some(0),
        [count] if count <= total => Some(count),
        [a, b] if (a, b) == (total, 1) || (a, b) == (1, total) => Some(total),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use teyvatme_protocol::{matches_daily_task_data_notify, matches_daily_task_notify};

    use super::*;

    const IDS: [u64; 4] = [32_280, 32_345, 32_375, 42_230];

    fn varint(mut value: u64, out: &mut Vec<u8>) {
        while value >= 0x80 {
            out.push((value & 0x7f) as u8 | 0x80);
            value >>= 7;
        }
        out.push(value as u8);
    }

    /// A 7.2-shaped message of `ids` at `at` (`{7: reward, 11: target, 14:
    /// id}`) with `numbers` beside them, a 0 left out as the game does.
    fn message(at: u64, ids: &[u64], numbers: &[(u64, u64)]) -> Vec<u8> {
        let mut out = Vec::new();
        for &id in ids {
            let mut entry = Vec::new();
            for (number, value) in [(7, 2_112), (11, 1), (14, id)] {
                varint(number << 3, &mut entry);
                varint(value, &mut entry);
            }
            varint(at << 3 | 2, &mut out);
            varint(entry.len() as u64, &mut out);
            out.extend(entry);
        }
        for &(number, value) in numbers.iter().filter(|(_, value)| *value != 0) {
            varint(number << 3, &mut out);
            varint(value, &mut out);
        }
        out
    }

    /// The day's list, at 6 as in 7.2, with the count at 8 and a fixed city
    /// at 3.
    fn list(numbers: &[(u64, u64)]) -> Vec<u8> {
        message(6, &IDS, numbers)
    }

    /// The four commissions in `city`.
    fn in_city(city: u32) -> HashMap<u32, u32> {
        IDS.iter().map(|&id| (id as u32, city)).collect()
    }

    /// What `found`, upstream's reading of `payload`, becomes.
    fn after(payload: Vec<u8>, found: CommandMatch, cities: &HashMap<u32, u32>) -> CommandMatch {
        let mut classified = vec![(9, found)];
        let command = GameCommand {
            command_id: 9,
            header_len: 0,
            data_len: payload.len() as u32,
            proto_header: Vec::new(),
            proto_data: payload,
            sent: false,
        };
        fill_in(&mut classified, &[command], cities);
        classified.remove(0).1
    }

    fn read(payload: Vec<u8>, cities: &HashMap<u32, u32>) -> Option<u32> {
        let found = matches_daily_task_notify(&payload).expect("a commission list");
        match after(payload, CommandMatch::Commissions(found), cities) {
            CommandMatch::Commissions(DailyCommissions { finished, .. }) => finished,
            _ => unreachable!(),
        }
    }

    #[test]
    fn a_lone_number_other_than_the_lists_city_is_the_count() {
        // Fontaine, no city fixed, two finished: upstream leaves it.
        let upstream = matches_daily_task_notify(&list(&[(8, 2)])).unwrap();
        assert_eq!(upstream.finished, None);
        assert_eq!(read(list(&[(8, 2)]), &in_city(5)), Some(2));
        // Sumeru fixed and none finished, or none fixed and four: unread.
        assert_eq!(read(list(&[(3, 4)]), &in_city(4)), None);
        assert_eq!(read(list(&[(8, 4)]), &in_city(4)), None);
        assert_eq!(read(list(&[(8, 2)]), &HashMap::new()), None);
        // What upstream reads stays as it is.
        assert_eq!(read(list(&[(3, 6)]), &HashMap::new()), Some(0));
        assert_eq!(read(list(&[(3, 6), (8, 2)]), &HashMap::new()), Some(2));
    }

    #[test]
    fn of_two_numbers_the_lists_city_leaves_the_count() {
        // Sumeru fixed, two finished: both fit the list, so upstream leaves it.
        let upstream = matches_daily_task_notify(&list(&[(3, 4), (8, 2)])).unwrap();
        assert_eq!(upstream.finished, None);
        assert_eq!(read(list(&[(3, 4), (8, 2)]), &in_city(4)), Some(2));
        assert_eq!(read(list(&[(3, 2), (8, 4)]), &in_city(2)), Some(4));
        // Commissions the table does not know, or numbers that are not their
        // city: unread.
        assert_eq!(read(list(&[(3, 4), (8, 2)]), &HashMap::new()), None);
        assert_eq!(read(list(&[(3, 4), (8, 2)]), &in_city(3)), None);
        // Commissions of two cities say nothing of the list's.
        let mut mixed = in_city(4);
        mixed.insert(32_280, 2);
        assert_eq!(read(list(&[(3, 4), (8, 2)]), &mixed), None);
    }

    #[test]
    fn a_whole_list_with_no_number_has_none_finished() {
        // No city fixed, none finished: upstream does not know it as a list.
        assert_eq!(matches_daily_task_notify(&list(&[])), None);
        let other = || CommandMatch::ClientVersion(String::new());
        assert!(matches!(
            after(list(&[]), other(), &in_city(5)),
            CommandMatch::Commissions(DailyCommissions {
                total: 4,
                finished: Some(0)
            })
        ));
        // One commission's progress has the same shape.
        let one = message(2, &IDS[..1], &[]);
        assert!(matches!(
            after(one, other(), &in_city(5)),
            CommandMatch::ClientVersion(_)
        ));
        // Commissions the table does not know, or of two cities.
        assert!(matches!(
            after(list(&[]), other(), &HashMap::new()),
            CommandMatch::ClientVersion(_)
        ));
        let mut mixed = in_city(5);
        mixed.insert(32_280, 2);
        assert!(matches!(
            after(list(&[]), other(), &mixed),
            CommandMatch::ClientVersion(_)
        ));
    }

    const REWARDS: [[u32; 3]; 2] = [[31, 35, 2_007], [56, 60, 2_012]];

    fn progress(reward_id: u32, counts: &[u32]) -> CommissionProgress {
        CommissionProgress {
            reward_id,
            counts: counts.to_vec(),
        }
    }

    fn reply(id: u16, field: u64, value: u64) -> GameCommand {
        let mut proto_data = Vec::new();
        varint(field << 3, &mut proto_data);
        varint(value, &mut proto_data);
        GameCommand {
            command_id: id,
            header_len: 0,
            data_len: proto_data.len() as u32,
            proto_header: Vec::new(),
            proto_data,
            sent: false,
        }
    }

    fn state(finished: u32, claimed: bool) -> Option<GiCommissions> {
        Some(GiCommissions {
            total: 4,
            finished,
            claimed: Some(claimed),
        })
    }

    #[test]
    fn both_claim_paths_require_the_final_reply() {
        for delay in [5, 9_972] {
            let mut p = Progress::new(REWARDS.to_vec());
            let rank = || Some(60);
            assert!(p.notify(26315, &progress(2012, &[]), 0, rank));
            p.list(
                &DailyCommissions {
                    total: 4,
                    finished: None,
                },
                100,
            );
            assert_eq!(p.at(100), state(0, false));
            assert!(p.notify(26315, &progress(2012, &[4]), 1000, rank));
            let at = 1000 + delay;
            assert_eq!(p.at(at), state(4, false));
            assert_eq!(p.claim(&[reply(26619, 12, 2012)], at, rank), Some(26619));
            assert_eq!(p.claim(&[reply(26619, 12, 2012)], at + 1, rank), None);
            assert_eq!(p.at(at + 1), state(4, true));
        }
    }

    #[test]
    fn handbook_then_katheryne_and_relogin_in_7_3() {
        let mut p = Progress::new(REWARDS.to_vec());
        let rank = || Some(60);
        // 7.3 sends the count in field 2, the claim flag in 3 and the reward in 8.
        let notify = |count, claimed| {
            let mut body = vec![2 << 3, count];
            if claimed {
                body.extend([3 << 3, 1]);
            }
            body.push(8 << 3);
            varint(2012, &mut body);
            matches_daily_task_data_notify(&body).expect("7.3 progress")
        };
        assert!(p.notify(26810, &notify(1, false), 0, rank));
        assert_eq!(p.at(0), state(1, false));
        assert!(p.notify(26810, &notify(4, false), 1000, rank));
        assert_eq!(p.at(20119), state(4, false));

        let claim = reply(6993, 14, 2012);
        let candidate =
            matches_daily_task_data_notify(&claim.proto_data).expect("also a candidate");
        assert!(!p.notify(6993, &candidate, 20120, rank));
        assert_eq!(
            p.claim(std::slice::from_ref(&claim), 20120, rank),
            Some(6993)
        );
        assert_eq!(p.claim(&[claim], 20121, rank), None);
        assert!(!p.notify(26810, &notify(1, false), 20122, rank));
        assert_eq!(p.at(20122), state(4, true));

        p.new_login();
        assert!(p.notify(26810, &notify(4, true), 40000, rank));
        assert_eq!(p.at(40000), state(4, true));
    }

    #[test]
    fn reply_must_belong_to_the_same_version_and_day() {
        let mut p = Progress::new(REWARDS.to_vec());
        let rank = || Some(60);
        let full = progress(2012, &[4]);
        assert!(p.notify(26810, &full, 0, rank));
        assert!(!p.notify(26315, &progress(2012, &[4, 1]), 1, rank));
        assert_eq!(
            p.claim(&[reply(26619, 12, 2012), reply(6993, 12, 2012)], 2, rank),
            None
        );
        assert_eq!(p.at(2), state(4, false));

        let reset = 20 * 3600 * 1000;
        p.list(
            &DailyCommissions {
                total: 4,
                finished: None,
            },
            reset,
        );
        assert_eq!(p.claim(&[reply(6993, 14, 2012)], reset, rank), None);
        assert!(p.notify(26315, &full, reset + 1, rank));
        assert_eq!(p.claim(&[reply(6993, 14, 2012)], reset + 2, rank), None);
        assert_eq!(
            p.claim(&[reply(26619, 12, 2012)], reset + 3, rank),
            Some(26619)
        );
    }

    #[test]
    fn only_a_matching_server_reply_can_claim() {
        for (notify, command, field) in [(26315, 26619, 12), (26810, 6993, 14)] {
            let mut p = Progress::new(REWARDS.to_vec());
            let rank = || Some(33);
            assert_eq!(p.claim(&[reply(command, field, 2007)], 0, rank), None);
            assert!(!p.notify(notify, &progress(2012, &[4, 1]), 0, rank));
            assert!(!p.notify(notify, &progress(2007, &[4, 1]), 0, || None));
            assert!(p.notify(notify, &progress(2007, &[4]), 0, rank));
            for amount in [20, 40, 60] {
                assert_eq!(p.claim(&[reply(22660, field, amount)], 1, rank), None);
            }
            let mut sent = reply(command, field, 2007);
            sent.sent = true;
            let mut extra = reply(command, field, 2007);
            extra.proto_data.extend([8, 1]);
            let wrong = [
                sent,
                extra,
                reply(command, 4, 2007),
                reply(command, field, 2012),
                reply(25995, field, 2007),
            ];
            assert_eq!(p.claim(&wrong, 2, rank), None);
            assert_eq!(
                p.claim(&[reply(command, field, 2007)], 2, || Some(60)),
                None
            );
            assert_eq!(p.at(2), state(4, false));
            assert_eq!(
                p.claim(&[reply(command, field, 2007)], 3, rank),
                Some(command)
            );
            assert_eq!(p.at(3), state(4, true));
        }
    }

    #[test]
    fn unrelated_candidates_cannot_learn_or_clear_progress() {
        let mut p = Progress::new(REWARDS.to_vec());
        let rank = || Some(60);
        for counts in [[1, 4], [4, 1]] {
            p.new_login();
            assert!(!p.notify(25995, &progress(2012, &[4]), 0, rank));
            assert!(p.notify(26315, &progress(2012, &counts), 1, rank));
            for (reward, count) in [(1001, 4), (1001, 2), (1004, 1)] {
                assert!(!p.notify(25995, &progress(reward, &[count]), 2, rank));
                assert!(!p.notify(26315, &progress(2012, &[count]), 3, rank));
            }
            assert_eq!(p.at(4), state(4, true));
        }
    }

    #[test]
    fn reset_while_online_and_account_replacement() {
        let mut p = Progress::new(REWARDS.to_vec());
        let rank = || Some(60);
        let reset = 20 * 3600 * 1000;
        assert!(p.notify(26315, &progress(2012, &[4, 1]), reset - 1, rank));
        assert_eq!(p.at(reset - 1), state(4, true));
        assert_eq!(p.at(reset), state(0, false));
        assert_eq!(p.claim(&[reply(26619, 12, 2012)], reset, rank), None);
        assert!(p.notify(26315, &progress(2012, &[1]), reset + 1, rank));
        assert_eq!(p.at(reset + 1), state(1, false));
        assert_eq!(
            p.claim(&[reply(26619, 12, 2012)], reset + 2, rank),
            Some(26619)
        );
        p.new_login();
        assert_eq!(p.at(reset + 3), None);
        assert_eq!(p.claim(&[reply(26619, 12, 2012)], reset + 3, rank), None);
        assert!(p.notify(26315, &progress(2012, &[]), reset + 3, rank));
        assert_eq!(p.at(reset + 3), state(0, false));
    }

    #[test]
    fn a_taken_reward_reads_as_all_done() {
        assert_eq!(finished(&[], 4), Some(0));
        assert_eq!(finished(&[3], 4), Some(3));
        assert_eq!(finished(&[1, 4], 4), Some(4));
        assert_eq!(finished(&[4, 1], 4), Some(4));
        assert_eq!(finished(&[5], 4), None);
        assert_eq!(finished(&[2, 1], 4), None);
    }
}

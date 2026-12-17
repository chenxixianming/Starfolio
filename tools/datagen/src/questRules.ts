// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import type { Game } from "./agdItems.ts"
import { num, type Raw } from "./tables.ts"

// The relation tables mix prerequisites with cutoffs, alternate routes and
// conditions for later steps. These replace the whole entry's list, including
// any chapter conditions. A nested array is a single group of alternatives.
// IDs are parent quests, including for commissions (not daily task IDs).
type Requirements = (number | number[])[]
const DIRECT = new Map<number, Requirements>([
  // Commissions are absent from FmtQuestRelate. See the corresponding
  // world quest pages on wiki.biligame.com/ys and DailyTaskExcelConfigData.
  [70810, [20600]], // Equivalent Exchange
  [22016, [22014]], // Gourmet Supremos: The Importance of Eating Well
  [22050, [72216, [22041, 22042, 22046, 22048]]],
  [72803, [22028]],
  [72804, [22029]],
  [72812, [22013, 22017]],
  [23035, [23033]], // King of Invokations, Sumeru daily 42140
  [73104, [23031]],
  [73800, [3013, 22016, 22026]],
  [73803, [23017]],
  [74118, [4025, 73803, [23013, 23014]]],

  // Prologue windows, Dragonspine variants and the old event ending.
  [20601, [357]],
  [20602, [311]],
  [70813, [[20602, 20603]]],
  [70102, [358]],
  [75197, [602]],
  [70802, [70123]], // Hidden timer 70804 also checks the *absence* of 40029.
  [470, [311]],
  [70107, [70143]],

  // Gates behind hidden markers, and chains whose next step opens on reset.
  [71035, [11103]], // 71065
  [71037, [1025]], // Xingqiu is only needed for one of the Chasm introductions.
  [72169, [72171]],
  [72800, [72170]],
  [73099, [73098]], // Album markers 73090-73097
  [73348, [71050, 71051, 71052, 72151]], // Khedive's letter (71053)
  [73355, [6017]], // 73708 is the event version of the same meeting at Port Bayda.
  [74023, [74015, 74019, 74020, 74021, 74022]],
  [74041, [74012, 74014, 74054]],
  [74078, [74165]],
  [74131, [74053]], // 74172
  [74672, [396]], // The permanent camera quest has a route without the old event.
  [75000, []], // The two other Natlan chains gate 75019, not Little One's introduction.
  [75169, [75000]], // 75142. Entering the city closes this guide.
  [75148, [75000]], // The volcano rim can also be reached directly.
  [76673, [6000]], // 76137
  [77148, [7012]], // 77153
  [77259, [7037]], // 7.3 update notice, World Quests, ys.mihoyo.com/main/news/detail/168367
  [77672, [77671]],
  [77678, [77677]],
])
for (const [index, id] of [72164, 72209, 72210, 72211, 72212, 72213, 72214, 72215].entries())
  DIRECT.set(72209 + index, [id])

// Different versions of a single quest. Keep one slot in the collection
// and allow either ID to satisfy it, including in a multi-step chapter.
export const VARIANTS = new Map([
  [71048, [71049]], // The Chasm Charters, Lan or Xu
  [73081, [73248]],
  [73355, [73708]],
  [74259, [74260, 74261]],
])

// Completing the quest on the right prevents accepting the one on the left.
// Some cutoffs are old event quests not themselves listed in the collection.
export const CLOSED_BY = new Map([
  [20601, 311],
  [20602, 396],
  [70102, 602],
  [70802, 40029],
  [75169, 75149],
  [76125, 6016], // The Empty Courtyard closes after Descending Moon.
])

// Both weekly reputation tracks have ordered stages separate from the
// main-quest relations. Their third stage also requires the protagonist's
// return. The repeatable interludes have their own explicit prerequisites.
export async function questOverrides(g: Game) {
  const overrides = new Map(DIRECT)
  async function track(tasks: string, stages: string, first: number, tag: string) {
    const rows = await g.table(`${tasks}ExcelConfigData.json`)
    const groups = await g.table(`${stages}ExcelConfigData.json`)
    const byId = new Map<number, number>()
    for (const row of rows) {
      const id = parent(row, "startQuestId")
      byId.set(num(row, "BIICLMGJBMM"), id)
      if (Array.isArray(row.preQuestIdList) && row.preQuestIdList.every(Number.isInteger))
        overrides.set(id, row.preQuestIdList)
    }
    let previous: number | undefined
    for (const group of groups) {
      const members = group.GBILDLILPCP
      if (!Array.isArray(members) || !members.length) throw new Error(`missing ${tag} quest order`)
      const gate = group.KNPDPPKKFMO ? parent(group, "KNPDPPKKFMO") : undefined
      for (const key of members) {
        const id = byId.get(key)
        if (!id) throw new Error(`unknown ${tag} task ${key}`)
        if (id === first) previous = undefined
        if (previous) overrides.set(id, key === members[0] && gate ? [previous, gate] : [previous])
        previous = id
      }
    }
  }
  await track("FlowerLandReputationTask", "FlowerLandReputationTaskGroup", 76035, "Moonlit")
  await track("ReputationSnezQuest", "ReputationSnezStage", 77664, "Palace")
  overrides.set(76035, [6008]) // 76006 is a hidden marker for meeting Columbina.
  return overrides
}

function parent(row: Raw, field: string) {
  return Math.floor(num(row, field) / 100)
}

// Scheduled event stories sometimes unlock a follow-up with no activityId.
// Server-local times represented at UTC+8. The app prefers gi_events and
// offsets these defaults for the selected region. The end is exclusive.
// 7.3 calendar: https://game8.jp/genshin/852966 (JST).
export const EVENT_WINDOWS = new Map([
  [
    2053,
    {
      start: Date.parse("2026-12-31T10:00:00+08:00"),
      end: Date.parse("2027-01-18T04:00:00+08:00"),
    },
  ],
])

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { mainStatValue } from "@/domain/builds"
import { type Artifact, SLOTS } from "@/domain/good"
import { statName } from "@/domain/names"
import { exactSubstats } from "@/domain/rolls"
import { BASE_STATS, OTHER_STATS } from "@/domain/stats"

/** The pieces in slot order: flower, plume, sands, goblet, circlet. */
export function bySlot(artifacts: Artifact[]) {
  return SLOTS.flatMap(slot => artifacts.filter(a => a.slotKey === slot))
}

/** The sets with two or more of the pieces, most pieces first; ties keep their order. */
export function setCounts(artifacts: Artifact[]) {
  const counts = new Map<string, number>()
  for (const { setKey } of artifacts) counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
  return [...counts]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([setKey, count]) => ({ setKey, count }))
}

/** Percentage HP, ATK and DEF share their names with the flat stats. */
export function artifactStatName(key: string) {
  return key === "hp_" || key === "atk_" || key === "def_" ? `${statName(key)}%` : statName(key)
}

const STAT_ORDER = [...BASE_STATS.flatMap(key => [key, `${key}_`]), ...OTHER_STATS]

/** Only the equipped pieces' own stats, in GOOD units. Round after summing, as on the panel. */
export function artifactBonuses(artifacts: readonly Artifact[]) {
  const sums = new Map<string, { main: number; sub: number }>()
  let incomplete = false
  function add(key: string, source: "main" | "sub", value: number) {
    const row = sums.get(key) ?? { main: 0, sub: 0 }
    row[source] += value
    sums.set(key, row)
  }

  for (const artifact of artifacts) {
    const { mainStatKey, rarity, level } = artifact
    const main = mainStatValue(rarity, mainStatKey, level)
    if (main === undefined) incomplete = true
    else add(mainStatKey, "main", main)
    for (const { key, value } of exactSubstats(artifact)) add(key, "sub", value)
  }

  // Follow panel order, keeping each flat stat beside its percentage and any new keys last.
  const rows = [...new Set([...STAT_ORDER, ...sums.keys()])].flatMap(key => {
    const row = sums.get(key)
    return row ? [{ key, ...row, total: row.main + row.sub }] : []
  })
  return { rows, incomplete }
}

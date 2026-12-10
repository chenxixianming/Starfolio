// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { lastMonthlyReset, serverDate } from "@/domain/gameTime"
import type { Snapshot } from "@/lib/backend"

const HOUR = 3_600_000
const UTC8 = 8 * HOUR

/** A month's Primogems and Mora gained, and whether the month had a value for each. */
export type MonthGain = {
  primogems: number
  mora: number
  primogemsKnown: boolean
  moraKnown: boolean
}

/** The game month `ms` falls in, as year × 12 + month (0-based), at the 04:00 reset. */
export function monthOf(ms: number) {
  const { year, month } = serverDate(lastMonthlyReset(ms))
  return year * 12 + month - 1
}

/** When a game month begins: 04:00 UTC+8 on its 1st. */
function monthStart(month: number) {
  return Date.UTC(Math.floor(month / 12), month % 12, 1, 4) - UTC8
}

/** The first and last months that have snapshots, or the current one after them; null without any. */
export function monthBounds(snapshots: Snapshot[], now: number) {
  if (snapshots.length === 0) return null
  const times = snapshots.map(snapshot => snapshot.takenAt)
  return {
    first: monthOf(Math.min(...times)),
    last: Math.max(monthOf(Math.max(...times)), monthOf(now)),
  }
}

/**
 * The Primogems and Mora gained in `month`: each snapshot's increase over the
 * last known value is added, decreases are ignored, and missing values are
 * skipped. The first value in the month is the baseline, so without an earlier
 * snapshot the gains before it are unknown.
 */
export function monthGains(snapshots: Snapshot[], month: number): MonthGain {
  const start = monthStart(month)
  const end = monthStart(month + 1)
  const last: Record<"primogems" | "mora", number | undefined> = {
    primogems: undefined,
    mora: undefined,
  }
  const gain: MonthGain = {
    primogems: 0,
    mora: 0,
    primogemsKnown: false,
    moraKnown: false,
  }
  for (const snapshot of [...snapshots].sort((a, b) => a.takenAt - b.takenAt || a.id - b.id)) {
    if (snapshot.takenAt >= end) break
    for (const column of ["primogems", "mora"] as const) {
      const value = snapshot.summary[column]
      if (value === null) continue
      if (snapshot.takenAt >= start) {
        if (last[column] !== undefined) {
          gain[column] += Math.max(0, value - last[column])
        }
        gain[column === "primogems" ? "primogemsKnown" : "moraKnown"] = true
      }
      last[column] = value
    }
  }
  return gain
}

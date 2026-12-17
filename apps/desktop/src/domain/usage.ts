// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * Time played as auto sync saw it: each login from its first snapshot to its
 * last recorded activity, or to now while the game is read. This includes
 * time idling in game. A cached head alone does not mean the game is open.
 */

import { liveUid } from "@/domain/accounts"
import { lastDailyReset, lastMonthlyReset, lastWeeklyReset } from "@/domain/gameTime"
import type { Snapshot } from "@/lib/backend"
import type { CaptureStatus } from "@/lib/backend/sync"

export type Usage = {
  today: number
  week: number
  month: number
  total: number
  logins: number
  /** When the first login seen began; none without one. */
  since?: number
}

/** Each login's span, from its snapshots and head rows. */
function logins(snapshots: readonly Snapshot[], now: number, status: CaptureStatus | null) {
  const spans = new Map<number, { start: number; end: number }>()
  const activeUid = liveUid(status)
  const loginAt = status?.loginAt
  for (const { session, takenAt, playedUntil, live, uid } of snapshots) {
    if (session === null) continue
    const reading =
      live && activeUid !== null && uid === activeUid && loginAt != null && takenAt >= loginAt
    const end = reading ? now : Math.min(now, takenAt, playedUntil ?? takenAt)
    const span = spans.get(session)
    if (!span) spans.set(session, { start: takenAt, end })
    else {
      span.start = Math.min(span.start, takenAt)
      span.end = Math.max(span.end, end)
    }
  }
  return [...spans.values()].filter(span => span.start <= now).sort((a, b) => a.start - b.start)
}

/** Time played since today's, this week's and this month's reset, and in all, of one account's snapshots. */
export function usage(
  snapshots: readonly Snapshot[],
  now: number,
  status: CaptureStatus | null = null,
): Usage {
  const spans = logins(snapshots, now, status)
  // Overlapping sessions still represent just one account's time.
  const after = (from: number) => {
    let until = from
    let sum = 0
    for (const { start, end } of spans) {
      sum += Math.max(0, end - Math.max(start, until))
      until = Math.max(until, end)
    }
    return sum
  }
  return {
    today: after(lastDailyReset(now)),
    week: after(lastWeeklyReset(now)),
    month: after(lastMonthlyReset(now)),
    total: after(Number.NEGATIVE_INFINITY),
    logins: spans.length,
    since: spans[0]?.start,
  }
}

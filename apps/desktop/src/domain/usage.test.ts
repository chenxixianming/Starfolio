// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Snapshot } from "@/lib/backend"
import type { CaptureStatus } from "@/lib/backend/sync"
import { usage } from "./usage"

/** A moment given in China time (UTC+8). */
const cst = (month: number, day: number, hour: number, minute = 0) =>
  Date.UTC(2026, month - 1, day, hour - 8, minute)
const HOUR = 3_600_000

let id = 0
/** A snapshot of a login, or an import without one. Every value is made up. */
const row = (session: number | null, takenAt: number, live = false): Snapshot => ({
  id: ++id,
  takenAt,
  importedAt: takenAt,
  source: "test",
  uid: 42,
  summary: {} as Snapshot["summary"],
  hasRaw: false,
  review: false,
  session,
  live,
})

describe("time played", () => {
  // Monday 23 November is the week's first game day.
  const now = cst(11, 24, 12)

  it("adds up each login from its first snapshot to its last, cut at each reset", () => {
    const played = usage(
      [
        row(3, cst(11, 24, 11)),
        row(3, cst(11, 24, 10)),
        row(2, cst(11, 24, 5)),
        row(2, cst(11, 24, 3)),
        row(1, cst(11, 20, 21)),
        row(1, cst(11, 20, 20)),
        row(null, cst(11, 22, 12)),
      ],
      now,
    )
    expect(played).toEqual({
      today: 2 * HOUR,
      week: 3 * HOUR,
      month: 4 * HOUR,
      total: 4 * HOUR,
      logins: 3,
      since: cst(11, 20, 20),
    })
  })

  it("extends a live head only while reading that account and login", () => {
    const rows = [row(4, cst(11, 24, 11, 30), true), row(4, cst(11, 24, 11))]
    const connected: CaptureStatus = {
      phase: "connected",
      helper: "running",
      entered: true,
      settled: true,
      server: "china",
      account: { uid: 42, nickname: null, adventureRank: null },
      loginAt: cst(11, 24, 11),
      lostAt: null,
      savedAt: null,
      problem: null,
      compatible: false,
    }
    expect(usage(rows, now, connected).today).toBe(HOUR)
    expect(usage(rows, now).today).toBe(HOUR / 2)
    expect(usage(rows, now, { ...connected, phase: "waitingGame" }).today).toBe(HOUR / 2)
    expect(usage(rows, now, { ...connected, loginAt: now - 1000 }).today).toBe(HOUR / 2)
    const other = { uid: 43, nickname: null, adventureRank: null }
    expect(usage(rows, now, { ...connected, account: other }).today).toBe(HOUR / 2)
  })

  it("uses the last activity before a delayed save for every period", () => {
    const closed = cst(11, 24, 2, 57)
    const delayed = { ...row(1, cst(11, 24, 15, 30)), playedUntil: closed }
    const rows = [
      row(2, cst(11, 24, 16, 3)),
      row(2, cst(11, 24, 15, 33)),
      delayed,
      row(1, closed),
      row(1, cst(11, 24, 0, 27)),
    ]
    expect(usage(rows, cst(11, 24, 17))).toMatchObject({
      today: HOUR / 2,
      week: 3 * HOUR,
      month: 3 * HOUR,
      total: 3 * HOUR,
      logins: 2,
    })
  })

  it("counts overlapping spans once and never counts past now", () => {
    const rows = [
      row(1, now - 3 * HOUR),
      row(2, now + HOUR),
      row(1, now - HOUR),
      row(2, now - 2 * HOUR),
    ]
    expect(usage(rows, now)).toMatchObject({ today: 3 * HOUR, total: 3 * HOUR, logins: 2 })
  })

  it("has nothing without a login", () => {
    expect(usage([row(null, cst(11, 22, 12))], now)).toEqual({
      today: 0,
      week: 0,
      month: 0,
      total: 0,
      logins: 0,
      since: undefined,
    })
  })
})

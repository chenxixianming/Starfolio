// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Snapshot, Summary } from "@/lib/backend"
import { monthBounds, monthGains, monthOf } from "./month"

/** A moment given in China time (UTC+8). */
const cst = (year: number, month: number, day: number, hour: number, minute = 0) =>
  Date.UTC(year, month - 1, day, hour - 8, minute)

const snapshot = (takenAt: number, summary: Partial<Summary>): Snapshot => ({
  id: takenAt,
  takenAt,
  importedAt: takenAt,
  source: "Teyvat.me",
  uid: null,
  summary: {
    characters: 1,
    weapons: 1,
    artifacts: 1,
    materials: 1,
    mora: null,
    primogems: null,
    artifacts4: null,
    artifacts3: null,
    essence: null,
    ...summary,
  },
  hasRaw: true,
  review: false,
  session: null,
  live: false,
})

const november = 2026 * 12 + 10
const december = 2026 * 12 + 11

describe("the game month", () => {
  it("turns at 04:00 on the 1st", () => {
    expect(monthOf(cst(2026, 12, 1, 3, 59))).toBe(november)
    expect(monthOf(cst(2026, 12, 1, 4))).toBe(december)
  })
})

describe("monthBounds", () => {
  it("spans the snapshots' months and includes the current one", () => {
    const snapshots = [snapshot(cst(2026, 11, 20, 12), {}), snapshot(cst(2026, 12, 2, 12), {})]
    expect(monthBounds(snapshots, cst(2026, 12, 10, 12))).toEqual({
      first: november,
      last: december,
    })
    expect(monthBounds(snapshots, cst(2027, 1, 5, 12))).toEqual({
      first: november,
      last: 2027 * 12,
    })
    expect(monthBounds([], cst(2026, 12, 10, 12))).toBeNull()
  })
})

describe("monthGains", () => {
  it("adds only increases and ignores decreases", () => {
    const snapshots = [
      snapshot(cst(2026, 11, 30, 12), { mora: 1000, primogems: 100 }),
      snapshot(cst(2026, 12, 2, 12), { mora: 1500, primogems: 160 }),
      snapshot(cst(2026, 12, 5, 12), { mora: 1200, primogems: 150 }),
      snapshot(cst(2026, 12, 6, 12), { mora: 1300, primogems: 180 }),
      snapshot(cst(2026, 12, 31, 23), { mora: 1400, primogems: 190 }),
      snapshot(cst(2027, 1, 1, 4), { mora: 10_000, primogems: 1000 }),
    ]
    expect(monthGains(snapshots, december)).toEqual({
      primogems: 60 + 30 + 10,
      mora: 500 + 100 + 100,
      primogemsKnown: true,
      moraKnown: true,
    })
  })

  it("counts the first value after the month starts as the baseline", () => {
    const snapshots = [
      snapshot(cst(2026, 12, 2, 12), { mora: 1000, primogems: 100 }),
      snapshot(cst(2026, 12, 3, 12), { mora: 1200, primogems: 130 }),
      snapshot(cst(2026, 12, 4, 12), { mora: 900, primogems: 90 }),
    ]
    expect(monthGains(snapshots, december)).toEqual({
      primogems: 30,
      mora: 200,
      primogemsKnown: true,
      moraKnown: true,
    })
  })

  it("skips missing values and reports a month without them", () => {
    const snapshots = [
      snapshot(cst(2026, 12, 2, 12), { mora: 1000 }),
      snapshot(cst(2026, 12, 3, 12), { mora: 1200, primogems: null }),
      snapshot(cst(2026, 12, 4, 12), { mora: 1300, primogems: 50 }),
    ]
    expect(monthGains(snapshots, december)).toMatchObject({
      mora: 300,
      primogems: 0,
      primogemsKnown: true,
    })
    expect(monthGains([], december)).toEqual({
      primogems: 0,
      mora: 0,
      primogemsKnown: false,
      moraKnown: false,
    })
  })

  it("puts a snapshot before 04:00 in the month before", () => {
    const snapshots = [
      snapshot(cst(2026, 11, 30, 12), { mora: 1000 }),
      snapshot(cst(2026, 12, 1, 3, 59), { mora: 1100 }),
      snapshot(cst(2026, 12, 1, 4), { mora: 1200 }),
    ]
    expect(monthGains(snapshots, november).mora).toBe(100)
    expect(monthGains(snapshots, december).mora).toBe(100)
  })
})

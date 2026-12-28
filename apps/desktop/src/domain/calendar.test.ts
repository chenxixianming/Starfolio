// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { GameNotice } from "@/lib/backend/notices"
import type { Account } from "./account"
import { calendar, calendarBurst, versionSpan } from "./calendar"
import { STYGIAN_SEASONS } from "./overviewData"

/** A moment given in China time (UTC+8). */
const cst = (month: number, day: number, hour: number, minute = 0) =>
  Date.UTC(2026, month - 1, day, hour - 8, minute)

/** An account with only the given parts. Every value is made up. */
const account = (parts: Partial<Account> = {}): Account => ({
  characters: [],
  weapons: [],
  artifacts: [],
  materials: new Map(),
  characterInfo: new Map(),
  ...parts,
})

describe("the version", () => {
  it("runs 42 days from one update's 06:00 to the next", () => {
    expect(versionSpan(cst(11, 24, 12))).toEqual({ start: cst(11, 4, 6), end: cst(12, 16, 6) })
    expect(versionSpan(cst(11, 4, 6))).toEqual({ start: cst(11, 4, 6), end: cst(12, 16, 6) })
    expect(versionSpan(cst(11, 4, 5, 59)).end).toBe(cst(11, 4, 6))
    expect(versionSpan(cst(12, 16, 6)).start).toBe(cst(12, 16, 6))
  })
})

describe("the calendar's rows", () => {
  const now = cst(11, 24, 12)

  it("has the challenges by the calendar without an account", () => {
    const { items } = calendar(undefined, now)
    expect(items.map(item => item.kind)).toEqual(["abyss", "theater", "stygian"])
    expect(items[0]).toMatchObject({ start: cst(11, 16, 4), end: cst(12, 16, 4) })
    expect(items[1]).toMatchObject({ start: cst(11, 1, 4), end: cst(12, 1, 4) })
    const season = STYGIAN_SEASONS.find(s => s.season === 5269013)
    expect(items[2]).toMatchObject({
      start: cst(11, 11, 10),
      end: season?.end,
      burst: { start: cst(11, 11, 10), end: cst(11, 21, 4) },
    })
  })

  it("takes the export's abyss times while they cover now", () => {
    const abyss = { stars: 0, maxStars: 36, start: cst(11, 16, 5), end: cst(12, 16, 5) }
    const { items } = calendar(account({ tasks: { abyss } }), now)
    expect(items[0]).toMatchObject({ start: abyss.start, end: abyss.end })
  })

  it("lists the running events by start, leaving out those ended and the Stygian Onslaught's", () => {
    const events = [
      { id: 2052, start: cst(11, 20, 10), end: cst(12, 1, 4) },
      { id: 5294, start: cst(11, 2, 4), end: cst(12, 30, 4) },
      { id: 5269, start: cst(11, 11, 10), end: cst(12, 20, 4) },
      { id: 1, start: cst(11, 1, 4), end: cst(11, 20, 4) },
    ]
    const { items } = calendar(account({ events }), now)
    expect(items.filter(item => item.kind === "event").map(item => item.activityId)).toEqual([
      5294, 2052,
    ])
  })

  it("leaves out events that start after the version", () => {
    const events = [{ id: 2052, start: cst(12, 17, 10), end: cst(12, 30, 4) }]
    const { items } = calendar(account({ events }), now)
    expect(items.some(item => item.kind === "event")).toBe(false)
  })

  it("takes the Stygian Onslaught from the snapshot past the bundled seasons", () => {
    const later = Date.UTC(2030, 0, 10, 4)
    const event = { id: 5269, start: later - 86_400_000, end: later + 86_400_000 }
    const { items } = calendar(account({ events: [event] }), later)
    expect(items.filter(item => item.kind === "stygian")).toEqual([
      { key: "stygian", kind: "stygian", start: event.start, end: event.end },
    ])
    expect(items.some(item => item.kind === "event")).toBe(false)
  })
})

describe("the calendar's Disturbance Outbreak", () => {
  it("uses the outbreak dates from either board, not the announcement or full event dates", () => {
    const start = cst(12, 23, 10)
    const end = Date.UTC(2027, 0, 1, 20)
    const seasonEnd = Date.UTC(2027, 0, 25, 20)
    const notice = (line: string): GameNotice => ({
      id: 1,
      wish: false,
      name: "Stygian Onslaught",
      title: "Event Details",
      start: cst(12, 21, 12),
      end: seasonEnd,
      image: null,
      sections: [{ heading: "", lines: ["2026/12/23 10:00 ~ 2027/01/26 03:59", line], images: [] }],
    })
    for (const line of [
      "\u7d0a\u4e71\u7206\u53d1\u671f\uff1a2026/12/23 10:00 ~ 2027/01/02 03:59",
      "Disturbance Outbreak: 2026/12/23 10:00 - 2027/01/02 03:59",
    ]) {
      // An older snapshot gives the wrong opening day. The notice takes precedence.
      const source = account({ events: [{ id: 5269, start: start - 86_400_000, end: seasonEnd }] })
      const read = (at: number) => calendarBurst(source, [notice(line)], at, 8)
      expect(read(start - 1)).toBeUndefined()
      expect(read(start)).toEqual({ start, end })
      expect(read(end - 1)).toEqual({ start, end })
      expect(read(end)).toBeUndefined()
      expect(calendarBurst(source, [notice(line)], start, -5)).toBeUndefined()
      expect(calendarBurst(source, [notice(line)], end, -5)?.end).toBe(end + 13 * 3_600_000)
    }
  })

  it("uses the server's 04:00 reset offline, including after the bundled seasons", () => {
    const europe = Date.UTC(2027, 0, 2, 3)
    expect(calendarBurst(account(), [], europe - 1, 1)?.end).toBe(europe)
    expect(calendarBurst(account(), [], europe, 1)).toBeUndefined()
    const start = Date.UTC(2030, 0, 2, 15)
    const end = Date.UTC(2030, 0, 12, 9)
    const source = account({ events: [{ id: 5269, start, end: Date.UTC(2030, 1, 5) }] })
    expect(calendarBurst(source, [], start, -5)).toEqual({ start, end })
    expect(calendarBurst(source, [], end, -5)).toBeUndefined()
  })
})

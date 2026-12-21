// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { describe, expect, it } from "vitest"
import type { StygianRecord } from "./account"
import { currentStygian } from "./challenges"
import { STYGIAN_SEASONS } from "./overviewData"

describe("Stygian Onslaught", () => {
  const current = STYGIAN_SEASONS.find(s => s.season === 5269013)
  if (!current) throw new Error("missing season")
  const result = (difficulty: number, wins: number, time: number): StygianRecord => ({
    season: current.season,
    at: current.begin + 1,
    difficulty,
    fights: [0, 1, 2].map(i => ({ done: i < wins, time, team: [] })),
  })
  it("shows next season's enemies, without a result, in the break", () => {
    const gap = currentStygian([result(6, 3, 30)], STYGIAN_SEASONS, current.end + 1)
    expect(gap.opens).toBe(current.next)
    expect(gap.season?.season).toBe(5269014)
    expect(gap.season?.enemies).toHaveLength(3)
    expect(gap.record).toBeUndefined()
    expect(gap.cleared).toBe(false)
  })
  it("prefers a full clear and then difficulty, before speed", () => {
    const full = result(5, 3, 90)
    const period = currentStygian(
      [result(6, 2, 15), result(4, 3, 20), full, result(5, 3, 100)],
      STYGIAN_SEASONS,
      current.begin + 2,
    )
    expect(period.record).toEqual(full)
    expect(period.cleared).toBe(true)
  })
})

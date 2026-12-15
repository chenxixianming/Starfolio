// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { pullsByPool, summarize, type WishRecord } from "@/domain/wishes"
import { zh } from "@/i18n/zh"
import { poolCard } from "./poolCards"

const wish = (n: number, rank: number, gachaType: number): WishRecord => ({
  id: String(9007199254740993n + BigInt(n)),
  time: Date.UTC(2026, 0, 1),
  gachaType,
  rank,
  itemId: 0,
  name: `[Drop ${n}]`,
})

describe("pool cards", () => {
  it("keeps all wishes in order and lists the two highest ranks newest first", () => {
    const records = [4, 3, 5, 3, 4, 4, 5, 4].map((rank, i) => wish(i, rank, 301))
    const { character } = pullsByPool(records)
    const card = poolCard(summarize("character", character), character)
    expect(card.pulls.map(p => p.id)).toEqual(records.map(p => p.id))
    expect(card.tops.map(p => p.pity)).toEqual([4, 3])
    expect(card.seconds.map(p => p.pity)).toEqual([2, 1, 4, 1])
    expect(card.counts.map(c => c.count)).toEqual([2, 4, 2])
    expect(card.second).toEqual({ rank: 4, pity: 0, of: 10 })
  })

  it("shows the guarantee only while it holds, and the Radiance on the character banner", () => {
    const pulls = pullsByPool([wish(0, 3, 301), wish(1, 3, 302)])
    const character = poolCard(summarize("character", pulls.character), pulls.character)
    expect(character.radiance).toEqual({ counter: 1, guaranteed: false, chance: 0.5 })
    expect(character.chips).toEqual([])
    const weapon = poolCard(summarize("weapon", pulls.weapon), pulls.weapon)
    expect(weapon.chips).toEqual([])
    const both = { ...summarize("character", pulls.character), guaranteed: true }
    expect(poolCard(both, pulls.character).chips.map(c => c.label)).toEqual([
      zh.wishes.row.guaranteed,
    ])
  })
})

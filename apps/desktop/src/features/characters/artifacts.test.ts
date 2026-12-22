// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { formatStat } from "@/domain/builds"
import type { Artifact, SlotKey } from "@/domain/good"
import { artifactBonuses, bySlot, setCounts } from "./artifacts"

const piece = (slotKey: SlotKey, setKey = "FakeSet"): Artifact => ({
  setKey,
  slotKey,
  level: 20,
  rarity: 5,
  mainStatKey: "hp",
  location: "FakeHero",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
})

describe("bySlot", () => {
  it("puts the pieces in the game's slot order", () => {
    const pieces = [piece("circlet"), piece("flower"), piece("goblet"), piece("plume")]
    expect(bySlot(pieces).map(a => a.slotKey)).toEqual(["flower", "plume", "goblet", "circlet"])
  })
})

describe("setCounts", () => {
  it("lists sets with two or more pieces, most pieces first", () => {
    const pieces = [
      piece("flower", "FakeSetA"),
      piece("plume", "FakeSetB"),
      piece("sands", "FakeSetB"),
      piece("goblet", "FakeSetB"),
      piece("circlet", "FakeSetA"),
    ]
    expect(setCounts(pieces)).toEqual([
      { setKey: "FakeSetB", count: 3 },
      { setKey: "FakeSetA", count: 2 },
    ])
  })

  it("leaves out single pieces and keeps ties in the order the pieces come", () => {
    const pieces = [
      piece("flower", "FakeSetA"),
      piece("plume", "FakeSetA"),
      piece("sands", "FakeSetC"),
      piece("goblet", "FakeSetB"),
      piece("circlet", "FakeSetB"),
    ]
    expect(setCounts(pieces).map(set => set.setKey)).toEqual(["FakeSetA", "FakeSetB"])
  })
})

describe("artifactBonuses", () => {
  it("totals the five pieces by stat, keeping flat HP, ATK and DEF apart from percentages", () => {
    const { rows, incomplete } = artifactBonuses([
      {
        ...piece("flower", "GladiatorsFinale"),
        substats: [
          { key: "hp_", value: 5.8 },
          { key: "atk", value: 19 },
          { key: "def", value: 23 },
          { key: "def_", value: 7.3 },
        ],
      },
      {
        ...piece("plume", "GladiatorsFinale"),
        mainStatKey: "atk",
        substats: [
          { key: "hp", value: 299 },
          { key: "atk_", value: 5.8 },
        ],
        unactivatedSubstats: [{ key: "critRate_", value: 3.9 }],
      },
      { ...piece("sands"), mainStatKey: "atk_" },
      { ...piece("goblet"), mainStatKey: "hp_" },
      { ...piece("circlet"), mainStatKey: "def_" },
    ])
    expect(incomplete).toBe(false)
    // Neither Gladiator's 18% ATK nor the pending CRIT Rate contributes.
    expect(
      rows.map(({ key, main, sub, total }) => [
        key,
        formatStat(key, main),
        formatStat(key, sub),
        formatStat(key, total),
      ]),
    ).toEqual([
      ["hp", "4,780", "299", "5,079"],
      ["hp_", "46.6%", "5.8%", "52.4%"],
      ["atk", "311", "19", "330"],
      ["atk_", "46.6%", "5.8%", "52.4%"],
      ["def", "0", "23", "23"],
      ["def_", "58.3%", "7.3%", "65.6%"],
    ])
  })

  it("adds repeated mains and keeps the precision of rolls until display", () => {
    const { rows } = artifactBonuses(
      [piece("sands"), piece("goblet")].map(artifact => ({
        ...artifact,
        mainStatKey: "atk_",
        substats: [{ key: "critRate_", value: 8.2 }],
        rolls: "010101",
      })),
    )
    expect(rows.map(({ key, total }) => [key, formatStat(key, total)])).toEqual([
      ["atk_", "93.2%"],
      ["critRate_", "16.3%"],
    ])
  })

  it("uses each piece's level and rarity, including main-only bonuses", () => {
    const { rows } = artifactBonuses([
      { ...piece("circlet"), mainStatKey: "heal_" },
      { ...piece("goblet"), mainStatKey: "electro_dmg_", rarity: 4, level: 0 },
    ])
    expect(rows.map(({ key, total }) => [key, formatStat(key, total)])).toEqual([
      ["heal_", "35.9%"],
      ["electro_dmg_", "6.3%"],
    ])
  })

  it("keeps known substats if a main is missing and distinguishes this from an empty loadout", () => {
    expect(
      artifactBonuses([
        { ...piece("flower"), mainStatKey: "Unknown", substats: [{ key: "eleMas", value: 21 }] },
      ]),
    ).toEqual({
      rows: [{ key: "eleMas", main: 0, sub: 21, total: 21 }],
      incomplete: true,
    })
    expect(artifactBonuses([])).toEqual({ rows: [], incomplete: false })
  })
})

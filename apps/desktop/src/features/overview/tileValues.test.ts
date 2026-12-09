// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Account } from "@/domain/account"
import data from "@/generated/overview.json"
import { text } from "@/i18n"
import type { Snapshot, Summary } from "@/lib/backend"
import { countTiles } from "./tileValues"

const snapshot = (id: number, summary: Partial<Summary>): Snapshot => ({
  id,
  takenAt: id,
  importedAt: id,
  source: "Teyvat.me",
  uid: null,
  summary: {
    characters: 10,
    weapons: 20,
    artifacts: 30,
    materials: 40,
    mora: 1000,
    primogems: 100,
    artifacts4: 5,
    artifacts3: 6,
    essence: 0,
    ...summary,
  },
  hasRaw: true,
  review: false,
  session: null,
  live: false,
})

const { tiles } = text
const account = (materials: Record<string, number>, parts: Partial<Account> = {}): Account => ({
  materials: new Map(Object.entries(materials)),
  characters: [],
  weapons: [],
  artifacts: [],
  characterInfo: new Map(),
  ...parts,
})
const labels = () => [
  tiles.mora,
  tiles.fates,
  tiles.primogems,
  tiles.realm,
  tiles.characters,
  tiles.weapons,
]

describe("countTiles", () => {
  it("shows the six totals in the design's order", () => {
    expect(countTiles(snapshot(1, {}), undefined, 1).map(tile => tile.label)).toEqual(labels())
  })

  it("shows the fates from the account's materials", () => {
    const tile = countTiles(
      snapshot(1, {}),
      account({ IntertwinedFate: 23, AcquaintFate: 11 }),
      1,
    )[1]
    expect(tile).toEqual({
      label: tiles.fates,
      value: tiles.pair("23", "11"),
      numbers: [23, 11],
    })
  })

  it("counts Realm Currency on from the snapshot at the Adeptal Energy's rate", () => {
    const top = data.realmRates.at(-1)
    if (!top) throw new Error("the table lacks comfort levels")
    const source = snapshot(1, {})
    source.takenAt = 0
    const realm = { value: 450, limit: 1_000_000, comfort: top.comfort }
    const who = account({}, { tasks: { realm } })
    const tile = countTiles(source, who, 3 * 3_600_000)[3]
    expect(tile?.label).toBe(tiles.realm)
    expect(tile?.numbers).toEqual([450 + 3 * top.perHour, realm.limit])
  })

  it("shows a dash for a currency no snapshot knew", () => {
    const tile = countTiles(snapshot(2, { mora: null }), undefined, 2)[0]
    expect(tile).toEqual({ label: tiles.mora, value: text.number.missing })
  })
})

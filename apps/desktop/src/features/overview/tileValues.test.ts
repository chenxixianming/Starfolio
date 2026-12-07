// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Account } from "@/domain/account"
import { text } from "@/i18n"
import type { Snapshot, Summary } from "@/lib/backend"
import type { Signed, Way } from "@/lib/format"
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
const signed = (text: string, way: Way): Signed => ({ text, way })
const since = (...deltas: Signed[]) => ({ deltas, note: tiles.sincePrevious })
const noted = (note: string) => ({ deltas: [], note })
const account = (materials: Record<string, number>): Account => ({
  materials: new Map(Object.entries(materials)),
  characters: [],
  weapons: [],
  artifacts: [],
  characterInfo: new Map(),
})
const byLabel = (snapshot: Snapshot, older: Snapshot[], label: string, who?: Account) =>
  countTiles(snapshot, older, who).find(tile => tile.label === label)

describe("countTiles", () => {
  it("shows the five totals in the design's order", () => {
    expect(countTiles(snapshot(1, {}), []).map(tile => tile.label)).toEqual([
      tiles.mora,
      tiles.fates,
      tiles.primogems,
      tiles.characters,
      tiles.weapons,
    ])
  })

  it("marks every count of the first snapshot as the first", () => {
    for (const tile of countTiles(snapshot(1, {}), [], account({ IntertwinedFate: 23 }))) {
      if (tile.label !== tiles.fates) expect(tile.change).toEqual(noted(tiles.first))
    }
  })

  it("shows the fates from the account's materials", () => {
    const tile = byLabel(
      snapshot(1, {}),
      [],
      tiles.fates,
      account({ IntertwinedFate: 23, AcquaintFate: 11 }),
    )
    expect(tile).toEqual({
      label: tiles.fates,
      value: tiles.pair("23", "11"),
      numbers: [23, 11],
      change: null,
    })
  })

  it("compares with the snapshot before and marks gains and losses", () => {
    const older = [snapshot(1, {})]
    const now = snapshot(2, { mora: 127_000, characters: 11, weapons: 19, artifacts: 30 })
    expect(byLabel(now, older, tiles.mora)).toEqual({
      label: tiles.mora,
      value: text.number.unit("12.7", text.number.units.tenThousand),
      numbers: [127_000],
      change: since(signed(`+${text.number.unit("12.6", text.number.units.tenThousand)}`, "gain")),
    })
    expect(byLabel(now, older, tiles.characters)?.change).toEqual(since(signed("+1", "gain")))
    expect(byLabel(now, older, tiles.weapons)?.change).toEqual(since(signed("-1", "loss")))
  })

  it("compares currencies past a snapshot that did not know them", () => {
    const older = [snapshot(2, { mora: null, primogems: null }), snapshot(1, { primogems: 100 })]
    expect(byLabel(snapshot(3, { primogems: 260 }), older, tiles.primogems)?.change).toEqual(
      since(signed("+160", "gain")),
    )
  })

  it("shows a dash and no change for a currency no snapshot knew", () => {
    const tile = byLabel(snapshot(2, { mora: null }), [snapshot(1, { mora: null })], tiles.mora)
    expect(tile).toEqual({ label: tiles.mora, value: text.number.missing, change: null })
  })

  it("shows the last known value of a currency the file lacks, saying where it is from", () => {
    const takenAt = new Date(2026, 10, 15, 21, 4).getTime()
    const older = [{ ...snapshot(1, { mora: 127_000 }), takenAt }]
    const tile = byLabel(snapshot(2, { mora: null }), older, tiles.mora)
    expect(tile).toEqual({
      label: tiles.mora,
      value: text.number.unit("12.7", text.number.units.tenThousand),
      numbers: [127_000],
      change: noted(tiles.borrowed("11-15 21:04")),
    })
  })

  it("has no change when no older snapshot knew the currency", () => {
    const older = [snapshot(1, { mora: null })]
    expect(byLabel(snapshot(2, {}), older, tiles.mora)?.change).toBeNull()
  })
})

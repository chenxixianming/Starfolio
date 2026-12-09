// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Account } from "@/domain/account"
import { projectRealm } from "@/domain/daily"
import { text } from "@/i18n"
import type { Snapshot } from "@/lib/backend"
import { formatAmount3, formatNumber } from "@/lib/format"
import type { PageKey } from "@/lib/route"

export type Tile = {
  label: string
  value: string
  /** The numbers `value` writes: one, or two written as tiles.pair. */
  numbers?: number[]
  /** The page the tile opens, once that page exists. */
  page?: PageKey
}

const { tiles } = text

/**
 * The six totals of a snapshot. Realm Currency is counted on to `now` at the
 * rate its Adeptal Energy gives; a snapshot without materials knows no Mora
 * or Primogems, so those show a dash.
 */
export function countTiles(snapshot: Snapshot, account: Account | undefined, now: number): Tile[] {
  const summary = snapshot.summary

  function currency(label: string, key: "mora" | "primogems"): Tile {
    // Mora runs to millions and keeps three significant digits; Primogems stay exact.
    const format = key === "mora" ? formatAmount3 : formatNumber
    const value = summary[key]
    return value === null
      ? { label, value: text.number.missing }
      : { label, value: format(value), numbers: [value] }
  }

  function count(label: string, key: "characters" | "weapons"): Tile {
    const value = summary[key]
    return { label, value: formatNumber(value), numbers: [value] }
  }

  const fates = account
    ? [account.materials.get("IntertwinedFate") ?? 0, account.materials.get("AcquaintFate") ?? 0]
    : null
  const fateTile: Tile = {
    label: tiles.fates,
    value: fates
      ? tiles.pair(formatNumber(fates[0] ?? 0), formatNumber(fates[1] ?? 0))
      : text.number.missing,
    numbers: fates ?? undefined,
  }

  const realm = account?.tasks?.realm
  const value = realm ? projectRealm(realm, snapshot.takenAt, now).value : undefined
  const realmTile: Tile = {
    label: tiles.realm,
    value:
      realm && value !== undefined
        ? `${formatNumber(value)} / ${formatNumber(realm.limit)}`
        : text.number.missing,
    numbers: realm && value !== undefined ? [value, realm.limit] : undefined,
  }

  return [
    currency(tiles.mora, "mora"),
    fateTile,
    currency(tiles.primogems, "primogems"),
    realmTile,
    { ...count(tiles.characters, "characters"), page: "characters" },
    { ...count(tiles.weapons, "weapons"), page: "weapons" },
  ]
}

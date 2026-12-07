// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Account } from "@/domain/account"
import { text } from "@/i18n"
import type { Snapshot } from "@/lib/backend"
import {
  formatAmount3,
  formatMonthDay,
  formatNumber,
  formatTime,
  type Signed,
  signedDelta,
} from "@/lib/format"
import type { PageKey } from "@/lib/route"

/** The changes since the snapshot before, then a note on them; or a note alone. */
type Change = { deltas: Signed[]; note: string }

export type Tile = {
  label: string
  value: string
  /** The numbers `value` writes: one, or two written as tiles.pair. */
  numbers?: number[]
  /** Set when the value is a note rather than a count: why there is no count. */
  hint?: string
  /**
   * Null when no change line is shown: the count is unknown, or no older
   * snapshot has one to compare with.
   */
  change: Change | null
  /** The page the tile opens, once that page exists. */
  page?: PageKey
}

const { tiles } = text
const noted = (note: string): Change => ({ deltas: [], note })
const FIRST = noted(tiles.first)

function since(deltas: [number] | [number, number]): Change {
  return { deltas: deltas.map(signedDelta), note: tiles.sincePrevious }
}

/**
 * The five totals of a snapshot, each with its change since the snapshot
 * before (`older` is every older one, newest first). A snapshot without
 * materials knows no Mora or Primogems, so currencies compare with the last
 * snapshot that did, and show its values when it has none.
 */
export function countTiles(snapshot: Snapshot, older: Snapshot[], account?: Account): Tile[] {
  const now = snapshot.summary
  const before = older[0]?.summary

  function currency(label: string, key: "mora" | "primogems"): Tile {
    // Mora runs to millions and keeps three significant digits; Primogems stay exact.
    const format = key === "mora" ? formatAmount3 : formatNumber
    const known = older.find(s => s.summary[key] !== null)
    const last = known?.summary[key] ?? null
    const value = now[key]
    if (value === null) {
      if (!known || last === null) return { label, value: text.number.missing, change: null }
      const when = `${formatMonthDay(known.takenAt)} ${formatTime(known.takenAt)}`
      return { label, value: format(last), numbers: [last], change: noted(tiles.borrowed(when)) }
    }
    const change = older.length === 0 ? FIRST : last === null ? null : since([value - last])
    return { label, value: format(value), numbers: [value], change }
  }

  function count(label: string, key: "characters" | "weapons"): Tile {
    const value = now[key]
    return {
      label,
      value: formatNumber(value),
      numbers: [value],
      change: before ? since([value - before[key]]) : FIRST,
    }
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
    change: null,
  }

  return [
    currency(tiles.mora, "mora"),
    fateTile,
    currency(tiles.primogems, "primogems"),
    { ...count(tiles.characters, "characters"), page: "characters" },
    { ...count(tiles.weapons, "weapons"), page: "weapons" },
  ]
}

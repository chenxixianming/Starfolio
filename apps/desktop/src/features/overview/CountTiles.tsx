// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { CARD_CLICK } from "@/components/Panel"
import { RollingNumber, useRollReset } from "@/components/RollingNumber"
import type { Account } from "@/domain/account"
import { text } from "@/i18n"
import type { Snapshot } from "@/lib/backend"
import { cn } from "@/lib/cn"
import { navigate } from "@/lib/route"
import { countTiles, type Tile } from "./tileValues"

/** The snapshot's totals. */
export function CountTiles({
  snapshot,
  account,
  now,
}: {
  snapshot: Snapshot
  account?: Account
  now: number
}) {
  const tiles = countTiles(snapshot, account, now)
  const fades = useFades(tiles.map(tile => tile.value))
  return (
    // Full rows only: one row from the window width where every tile fits, else rows of half.
    // The mini shell lays out a 1280px page in a 640px window, so index.css fits all six there.
    <section
      aria-label={text.tiles.label}
      data-count-tiles
      className="grid grid-cols-3 gap-3 min-[1184px]:grid-cols-6"
    >
      {tiles.map((tile, i) => {
        const { page } = tile
        const look =
          "glass flex min-w-0 flex-col gap-0 rounded-[14px] border border-border bg-surface px-3.5 py-2.5 text-left"
        return page ? (
          <button
            key={tile.label}
            type="button"
            onClick={() => navigate(page)}
            className={cn(look, CARD_CLICK)}
          >
            <TileContent tile={tile} fade={fades[i] ?? 0} />
          </button>
        ) : (
          <div key={tile.label} className={look}>
            <TileContent tile={tile} fade={fades[i] ?? 0} />
          </div>
        )
      })}
    </section>
  )
}

/**
 * A count for each value that bumps when the value differs after another
 * account or snapshot was picked; values that change otherwise roll.
 */
function useFades(values: string[]) {
  const reset = useRollReset()
  const [seen, setSeen] = useState({ reset, values, fades: values.map(() => 0) })
  if (seen.reset !== reset || values.some((v, i) => v !== seen.values[i])) {
    const fades = values.map((v, i) => {
      const fade = seen.fades[i] ?? 0
      return seen.reset !== reset && v !== seen.values[i] ? fade + 1 : fade
    })
    setSeen({ reset, values, fades })
    return fades
  }
  return seen.fades
}

function TileContent({ tile, fade }: { tile: Tile; fade: number }) {
  return (
    <>
      <span className="flex items-center justify-between gap-1 text-[12px] text-muted">
        <span className="truncate">{tile.label}</span>
        {tile.page && <ChevronRight aria-hidden size={14} className="flex-none" />}
      </span>
      {/* A changed value fades in when another snapshot is picked. */}
      <span key={fade} data-rise className="tabular font-semibold text-[22px] leading-[1.3]">
        <TileNumber tile={tile} />
      </span>
    </>
  )
}

/** A tile's value, its numbers rolling each on its own as they change. */
function TileNumber({ tile }: { tile: Tile }) {
  const [first, second] = tile.numbers ?? []
  if (first === undefined) return tile.value
  if (second === undefined) return <RollingNumber text={tile.value} value={first} />
  return (
    <>
      <RollingNumber value={first} /> / <RollingNumber value={second} />
    </>
  )
}

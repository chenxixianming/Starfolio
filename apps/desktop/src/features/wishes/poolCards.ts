// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  bannerOf,
  HARD_PITY,
  type PoolKey,
  type PoolSummary,
  type Pull,
  pullsByPool,
  type RadianceEdit,
  type RadianceLock,
  radianceEdit,
  radianceLock,
  summarizeAll,
  type Tag,
  type WishRecord,
} from "@/domain/wishes"
import { text } from "@/i18n"
import { presentRadiance, type Radiance } from "./archivePresentation"
import { itemView } from "./items"

const t = text.wishes

export type CardKey = PoolKey

export type Chip = { label: string; tip: string; tone: "accent" | "plain" }

/** One wish as the card shows it. */
export type CardPull = {
  id: string
  rank: number
  time: number
  name: string
  icon?: string
  /** For a pull of the card's two ranks listed: the wishes since the previous one of its rank. */
  pity: number
  tag?: Tag
  /** The version of the banner it came on; Genshin Impact's only. */
  version?: string
  radiance?: WishRecord["radiance"]
  /** What the user may change about its Capturing Radiance. */
  edit?: RadianceEdit
  /** Why its Capturing Radiance cannot be changed, for its tip. */
  lock?: RadianceLock
}

/** What one pool's card shows: the pity, its state, the numbers and the pulls. */
export type PoolCardModel = {
  key: CardKey
  name: string
  /** The top rank, and the wishes it comes within. */
  top: 4 | 5
  of: number
  novice: boolean
  /** Event banners tag their five-stars and count the featured ones. */
  event: boolean
  total: number
  pity: number
  /** The rank below the top: the wishes since the last of it or better, and the wishes it comes within when known. */
  second: { rank: number; pity: number; of?: number }
  chips: Chip[]
  /** The character banner's only. */
  radiance?: Radiance
  first?: number
  last?: number
  average?: number
  averageUp?: number
  /** Of each rank shown, best first. */
  counts: { rank: number; count: number }[]
  /** Every wish, oldest first. */
  pulls: CardPull[]
  /** The top rank and the one below, newest first; the second empty when the pool doesn't list it. */
  tops: CardPull[]
  seconds: CardPull[]
}

/**
 * The state tags beside a pool's total: the guarantee only while it holds;
 * the character banner's Radiance is a badge after them.
 */
export function chips(pool: PoolSummary): Chip[] {
  const list: Chip[] = []
  const weapon = pool.key === "weapon"
  if ((pool.key === "character" || weapon) && pool.guaranteed) {
    list.push({
      label: t.row.guaranteed,
      tip: weapon ? t.row.guaranteedWeaponTip : t.row.guaranteedTip,
      tone: "accent",
    })
  }
  if (pool.key === "chronicled" && pool.total > 0 && pool.fives.length === 0) {
    list.push({ label: t.row.noFive, tip: t.row.noFive, tone: "plain" })
  }
  if (pool.key === "novice" && pool.pity >= HARD_PITY.novice) {
    list.push({ label: t.row.noviceDone, tip: t.row.noviceDone, tone: "plain" })
  }
  return list
}

function genshinPull(pull: Pull): CardPull {
  const { name, icon } = itemView(pull.itemId, pull.name)
  return {
    id: pull.id,
    rank: pull.rank,
    time: pull.time,
    name,
    icon,
    pity: pull.pity,
    tag: pull.tag,
    version: pull.rank >= 4 ? bannerOf(pull)?.version : undefined,
    radiance: pull.radiance,
    edit: radianceEdit(pull),
    lock: radianceLock(pull),
  }
}

/** A Genshin Impact pool's card, from its summary and all its pulls, oldest first. */
export function poolCard(pool: PoolSummary, pulls: readonly Pull[]): PoolCardModel {
  return {
    key: pool.key,
    name: t.pools[pool.key],
    top: 5,
    of: HARD_PITY[pool.key],
    novice: pool.key === "novice",
    event: pool.key === "character" || pool.key === "weapon",
    total: pool.total,
    pity: pool.pity,
    second: { rank: 4, pity: pool.pity4, of: 10 },
    chips: chips(pool),
    radiance: pool.key === "character" ? presentRadiance(pool) : undefined,
    first: pool.first,
    last: pool.last,
    average: pool.average,
    averageUp: pool.averageUp,
    counts: [
      { rank: 5, count: pool.fives.length },
      { rank: 4, count: pool.fours.length },
      { rank: 3, count: pool.total - pool.fives.length - pool.fours.length },
    ],
    pulls: pulls.map(genshinPull),
    tops: pool.fives.map(genshinPull),
    seconds: pool.fours.map(genshinPull),
  }
}

/** The cards of every pool with records, hidden ones too, in the page's order. */
export function recordedCards(records: readonly WishRecord[]): PoolCardModel[] {
  const pulls = pullsByPool(records)
  const genshin = summarizeAll(records)
    .filter(pool => pool.total > 0)
    .map(pool => poolCard(pool, pulls[pool.key]))
  return genshin
}

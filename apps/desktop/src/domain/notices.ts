// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What the home page lists of the game's event notices: the wishes, then the
 * events, that have not ended, leaving out those running far longer than a
 * version (beginners' and standing offers).
 */

import type { Account } from "@/domain/account"
import { calendar } from "@/domain/calendar"
import { allStars } from "@/domain/challenges"
import { currentBosses, currentCommissions } from "@/domain/daily"
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset } from "@/domain/gameTime"
import { lookup } from "@/domain/names"
import { standing } from "@/domain/standingTasks"
import { BANNERS, type Banner } from "@/domain/wishes"
import { text } from "@/i18n"
import type { GameNotice, Region } from "@/lib/backend/notices"

const DAY = 86_400_000
/** Longer than this, a notice is a standing offer rather than an event. */
export const LONGEST = 120 * DAY
/** Character wishes first, then the second character wish, weapons, chronicled. */
const WISH_ORDER = [301, 400, 302, 500]

export type ShownNotice = GameNotice & {
  /** The bundled data's banner, for a wish it knows. */
  banner?: Banner
  /** A period folded into the timeline, rather than a game notice. */
  challenge?: "abyss" | "theater" | "shop" | "commissions" | "bosses"
  /** Whether the period is done, for a period without a to-do row. */
  done?: boolean
  /** Half done, for the weekly boss discounts after two of three uses. */
  half?: boolean
  /** The name without the brackets wrapping all of it. */
  label: string
  /** What the title says past the name; empty when nothing. */
  detail: string
}

/** The board's server for an account, by the leading digit of its nine-digit UID. */
export function regionOf(uid: number | null): Region {
  if (uid === null || uid >= 1_000_000_000) return "cn_gf01"
  switch (Math.floor(uid / 100_000_000)) {
    case 6:
      return "os_usa"
    case 7:
      return "os_euro"
    case 8:
      return "os_asia"
    case 9:
      return "os_cht"
    default:
      return "cn_gf01"
  }
}

/** A name that is only a bracketed name, maybe followed by "wish", as the bare name; others as they are. */
const unwrap = (name: string) =>
  name.match(/^\u300c([^\u300c\u300d]*)\u300d(\u7948\u613f)?$/)?.[1] ?? name

/** The title past the name, without a leading "event:" or colon. */
export function detailOf(notice: Pick<GameNotice, "name" | "title">) {
  const rest = notice.title.startsWith(notice.name)
    ? notice.title.slice(notice.name.length)
    : notice.title
  return rest.replace(/^\s*(\u6d3b\u52a8)?[\uff1a:]\s*/, "").trim()
}

/** The bundled banner a wish notice is for: the same name, its time overlapping. */
export function bannerOf(notice: GameNotice): Banner | undefined {
  const name = notice.name.match(/\u300c([^\u300c\u300d]+)\u300d/)?.[1]
  if (!name) return undefined
  return BANNERS.find(b => b.name === name && b.from < notice.end && b.to > notice.start)
}

/** A name to compare: lower case, without brackets, quotes and spaces. */
const key = (name: string) =>
  name.toLowerCase().replace(/[\s"'\u300c\u300d\u300e\u300f\u201c\u201d\u2018\u2019]/g, "")

/**
 * The Chinese parts of a name to match on, split at dots and colons: past a
 * bracketed series name leading it, as in "Genius Invokation" before the event's own.
 */
function parts(name: string) {
  const own = name.match(/^\u300c[^\u300d]+\u300d(.+)$/)?.[1] ?? name
  return own
    .split(/[\s\u00b7\u30fb:\uff1a]+/)
    .map(key)
    .filter(part => part.length >= 3 && /[\u4e00-\u9fff]/.test(part))
}

/**
 * Whether an event's name in the game's data and a notice's name are the same
 * event: the same, one holding the other, or sharing a part of their own.
 */
export function sameEvent(a: string, b: string) {
  const [ka, kb] = [key(a), key(b)]
  if (ka === kb) return true
  if (Math.min(ka.length, kb.length) >= 4 && (ka.includes(kb) || kb.includes(ka))) return true
  const pb = parts(b)
  return parts(a).some(part => pb.includes(part))
}

/** The event notice for an event of the game's data, by name; one of the same name first. */
export function noticeFor<T extends GameNotice>(name: string, notices: readonly T[]) {
  const events = notices.filter(n => !n.wish)
  return events.find(n => key(n.name) === key(name)) ?? events.find(n => sameEvent(name, n.name))
}

/**
 * The periods the home page adds besides the game's notices: the Abyss, the
 * theater, Paimon's Bargains, today's commissions and the weekly bosses.
 */
export function challengeNotices(
  account: Account | undefined,
  now: number,
  takenAt = now,
  commissionsAtFour = false,
): ShownNotice[] {
  const abyss = account?.tasks?.abyss
  const theater = account?.endgame?.theater
  const shop = standing("shop", account, now)
  const commissions = account?.tasks?.commissions
  const commissionsNow = commissions ? currentCommissions(commissions, takenAt, now) : undefined
  const doneAtFour =
    commissionsAtFour && commissionsNow?.finished === 4 && commissionsNow.total === 4
  const bosses = account?.tasks?.weeklyBosses
  const bossesNow = bosses ? currentBosses(bosses, takenAt, now) : undefined
  const fates = shop.detail?.task === "shop" ? shop.detail.fates : undefined
  const done = {
    abyss: abyss ? allStars(abyss.stars, abyss.maxStars) : undefined,
    theater: theater ? allStars(theater.stars, theater.maxStars) : undefined,
    shop: shop.auto === "done" ? true : shop.auto === "notDone" ? false : undefined,
    commissions: doneAtFour || commissionsNow?.claimed,
    bosses: bossesNow ? bossesNow.limit > 0 && bossesNow.used >= bossesNow.limit : undefined,
  }
  const half =
    bossesNow !== undefined && bossesNow.limit > 1 && bossesNow.used === bossesNow.limit - 1
  const periods: {
    kind: NonNullable<ShownNotice["challenge"]>
    start: number
    end: number
  }[] = calendar(account, now).items.flatMap(item =>
    item.kind === "abyss" || item.kind === "theater"
      ? [{ kind: item.kind, start: item.start, end: item.end }]
      : [],
  )
  periods.push(
    { kind: "shop", start: shop.start, end: shop.endsAt ?? now },
    { kind: "commissions", start: lastDailyReset(now), end: nextDailyReset(now) },
    { kind: "bosses", start: lastWeeklyReset(now), end: nextWeeklyReset(now) },
  )
  return periods.map(({ kind, start, end }) => {
    const label =
      kind === "shop"
        ? text.tasks.standing.shop
        : kind === "commissions"
          ? text.daily.commissions
          : kind === "bosses"
            ? text.daily.bosses
            : text.challenges[kind]
    const lines =
      kind === "shop" && fates
        ? fates.map(fate =>
            text.tasks.detail.fate(lookup("materials", fate.item).name, fate.bought, fate.limit),
          )
        : kind === "commissions" && commissionsNow
          ? [
              `${text.tasks.detail.count(commissionsNow.finished, commissionsNow.total)} · ${
                commissionsNow.claimed
                  ? text.daily.commissionsClaimed
                  : doneAtFour
                    ? text.home.notices.done
                    : commissionsNow.finished >= commissionsNow.total
                      ? text.daily.commissionsClaimable
                      : text.daily.commissionsLeft(commissionsNow.total - commissionsNow.finished)
              }`,
            ]
          : kind === "bosses" && bossesNow
            ? [text.daily.bossesUsed(bossesNow.used)]
            : []
    const missing = (kind === "commissions" && !commissionsNow) || (kind === "bosses" && !bossesNow)
    return {
      id: -(
        1_000_000 +
        ["abyss", "theater", "shop", "commissions", "bosses"].indexOf(kind) * 1_000_000 +
        Math.floor(start / 1000)
      ),
      wish: false,
      name: label,
      title: label,
      start,
      end,
      image: null,
      sections: lines.length > 0 ? [{ heading: "", lines, images: [] }] : [],
      label,
      detail: kind === "shop" ? text.tasks.standingTips.shop : missing ? text.snapshot.notRead : "",
      challenge: kind,
      done: done[kind],
      half: kind === "bosses" ? half : undefined,
    }
  })
}

/** The Genius Invokation TCG's events, which the home page leaves out. */
const TCG =
  /\u4e03\u5723\u53ec\u5524|\u94f8\u5883\u7814\u70bc|\u70ed\u6597\u6a21\u5f0f|Genius Invokation|Forge Realm|Heated Battle Mode/i

/** Whether a notice is one of the Genius Invokation TCG's. */
export function tcgNotice(notice: Pick<GameNotice, "name" | "title">) {
  return TCG.test(`${notice.name} ${notice.title}`)
}

/** The notices to show at `now`: running ones first, wishes before events, then by end. */
export function shownNotices(
  notices: readonly GameNotice[],
  now: number,
  challenges: readonly ShownNotice[] = [],
): ShownNotice[] {
  const rank = (n: ShownNotice) => {
    const order = n.banner ? WISH_ORDER.indexOf(n.banner.type) : -1
    return order === -1 ? WISH_ORDER.length : order
  }
  return [
    ...notices
      .filter(n => !tcgNotice(n))
      .map(n => ({ ...n, label: unwrap(n.name), detail: detailOf(n) })),
    ...challenges,
  ]
    .filter(n => n.end > now && n.end - n.start <= LONGEST)
    .map(n => ({
      ...n,
      banner: n.wish ? bannerOf(n) : undefined,
    }))
    .toSorted(
      (a, b) =>
        Number(a.start > now) - Number(b.start > now) ||
        Number(b.wish) - Number(a.wish) ||
        (a.wish ? rank(a) - rank(b) : 0) ||
        a.end - b.end ||
        a.start - b.start ||
        a.id - b.id,
    )
}

const UTC8 = 8 * 3_600_000
/** Bars closer than this after the one before them go on a row of their own, to leave room for its countdown. */
const ROOM = 3 * DAY
/** A bar starting within this of the end of the one before it follows on from it. */
const FOLLOWS = 3 * 3_600_000

/** Midnight on the server's clock at or before `ms`. */
export const serverMidnight = (ms: number) => Math.floor((ms + UTC8) / DAY) * DAY - UTC8

/** Where a row sorts: not done, half done (the weekly bosses at 2 of 3), done. */
export type NoticeRank = 0 | 1 | 2

/**
 * The timeline's rows: wishes first, then the other periods unfinished before
 * half done and done, each in the first row of its group that ends long enough
 * before it starts, or that it follows on from. `first` notices lead their
 * group, as a done day's commissions lead the done periods.
 */
export function timelineRows(
  notices: readonly ShownNotice[],
  rank: (notice: ShownNotice) => NoticeRank = () => 0,
  first: (notice: ShownNotice) => boolean = () => false,
): ShownNotice[][] {
  const rows: ShownNotice[][] = []
  for (const wish of [true, false]) {
    for (const order of [0, 1, 2] as const) {
      const group = notices.filter(n => n.wish === wish && rank(n) === order)
      const ordered = [
        ...group.filter(first).toSorted((a, b) => a.start - b.start),
        ...group.filter(n => !first(n)).toSorted((a, b) => a.start - b.start),
      ]
      const own: ShownNotice[][] = []
      for (const notice of ordered) {
        const row = own.find(r => {
          const gap = notice.start - (r.at(-1)?.end ?? 0)
          return gap >= ROOM || Math.abs(gap) < FOLLOWS
        })
        if (row) row.push(notice)
        else own.push([notice])
      }
      rows.push(...own)
    }
  }
  return rows
}

/** Whether `next` follows on from `notice` in a row, so needs no countdown between them. */
export const followedBy = (notice: ShownNotice, next: ShownNotice | undefined) =>
  next !== undefined && Math.abs(next.start - notice.end) < FOLLOWS

/** The days the timeline spans: from the day before the earliest start to two days past the latest end. */
export function timelineDays(notices: readonly ShownNotice[], now: number) {
  const from = serverMidnight(Math.min(now, ...notices.map(n => n.start))) - DAY
  const to = serverMidnight(Math.max(now, ...notices.map(n => n.end))) + 3 * DAY
  return { from, days: Math.round((to - from) / DAY) }
}

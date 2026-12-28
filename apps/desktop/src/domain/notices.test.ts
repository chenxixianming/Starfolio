// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { text } from "@/i18n"
import type { GameNotice } from "@/lib/backend/notices"
import type { Account } from "./account"
import { lookup } from "./names"
import {
  arGate,
  challengeNotices,
  detailOf,
  followedBy,
  LONGEST,
  noticeFor,
  regionOf,
  sameEvent,
  shownNotices,
  startFits,
  tcgNotice,
  timelineRows,
} from "./notices"

const DAY = 86_400_000
/** The board's brackets, "event" and "wish". */
const [OPEN, CLOSE, EVENT, WISH] = ["\u300c", "\u300d", "\u6d3b\u52a8", "\u7948\u613f"]
const now = Date.UTC(2026, 11, 7)

/** A made-up notice running from `from` to `to` days after now. */
const notice = (id: number, from: number, to: number, parts: Partial<GameNotice> = {}) => ({
  id,
  wish: false,
  name: `${OPEN}e${id}${CLOSE}`,
  title: `${OPEN}e${id}${CLOSE}${EVENT}: x`,
  start: now + from * DAY,
  end: now + to * DAY,
  image: null,
  sections: [],
  ...parts,
})

describe("notice admission requirements", () => {
  it("recognizes Chinese and English ranks but omits the default rank", () => {
    const rank = (line: string) =>
      arGate(
        notice(1, 0, 2, {
          sections: [{ heading: "", lines: ["", line], images: [] }],
        }),
      )
    expect(rank(`${text.account.ar} ≥ 28`)).toBe(28)
    expect(rank("Adventure Rank of 20 or above")).toBe(20)
    expect(rank(`${text.account.ar}>=1`)).toBeUndefined()
    expect(arGate(notice(2, -1, 2))).toBeUndefined()
  })
})

describe("the notices shown", () => {
  it("leave out ended and standing ones, and put wishes, then events by end, then those to come", () => {
    const shown = shownNotices(
      [
        notice(1, -10, 5),
        notice(2, -10, -1),
        notice(3, -200, 100),
        notice(4, 2, 9),
        notice(5, -3, 3),
        notice(6, -3, 8, { wish: true, name: `${OPEN}w${CLOSE}${WISH}` }),
      ],
      now,
    )
    expect(shown.map(n => n.id)).toEqual([6, 5, 1, 4])
    expect(shown[1]?.label).toBe("e5")
    expect(shown[0]?.label).toBe("w")
  })

  it("keep one exactly as long as the longest", () => {
    expect(shownNotices([notice(1, -1, LONGEST / DAY - 1)], now)).toHaveLength(1)
  })

  it("omits shop bundles and seasonal Battle Pass offers but keeps wishes and gift events", () => {
    const bundle = "\u793c\u5305"
    const pass = "\u7eaa\u884c"
    const list = [
      notice(1, -2, 4, { name: `${OPEN}\u5192\u9669\u52a9\u529b${bundle}${CLOSE}` }),
      notice(2, 1, 4, { title: `${OPEN}\u7559\u9988${pass}${CLOSE}${EVENT}` }),
      notice(3, -2, 4, { name: "Adventurer's Booster Bundles" }),
      notice(4, -2, 4, { title: "New Battle Pass" }),
      notice(5, -2, 4, {
        name: "Bequeathed Bounty",
        sections: [{ heading: "", lines: ["Unlock Gnostic Hymn or Gnostic Chorus"], images: [] }],
      }),
      notice(6, -2, 4, { name: "Limited-Time Gift Pack" }),
      notice(7, -2, 4, { wish: true, title: "Gift Pack bonus" }),
      notice(8, -2, 4, {
        name: "Gift of Passage",
        sections: [{ heading: "", lines: ["Event missions grant BP EXP."], images: [] }],
      }),
      notice(9, -2, 4, { name: "Stygian Onslaught" }),
    ]
    expect(shownNotices(list, now).map(n => n.id)).toEqual([7, 8, 9])
  })
})

/** An account with only the given parts. Every value is made up. */
const account = (parts: Partial<Account> = {}): Account => ({
  characters: [],
  weapons: [],
  artifacts: [],
  materials: new Map(),
  characterInfo: new Map(),
  ...parts,
})

describe("the challenge periods", () => {
  const doneOf = (source: Account | undefined) =>
    Object.fromEntries(
      challengeNotices(source, now).flatMap(n => (n.challenge ? [[n.challenge, n.done]] : [])),
    )

  it("keeps only the Abyss, Theater and Paimon's Bargains as additional timeline periods", () => {
    const challenges = challengeNotices(undefined, now)
    expect(challenges.map(n => n.challenge)).toEqual(["abyss", "theater", "shop"])
    expect(challenges.every(n => n.label.length > 0 && n.done === undefined)).toBe(true)
    const shop = challenges.find(n => n.challenge === "shop")
    expect(shop).toMatchObject({ label: text.tasks.standing.shop, done: undefined })
    expect(shop?.start).toBeLessThanOrEqual(now)
    expect(shop?.end).toBeGreaterThan(now)
  })

  it("marks each done by the stars the account won of all", () => {
    const abyss = { stars: 36, maxStars: 36, start: now - DAY, end: now + DAY }
    const theater = { season: 30, acts: 10, stars: 10, maxStars: 10 }
    const source = account({ tasks: { abyss }, endgame: { theater } })
    expect(doneOf(source)).toEqual({
      abyss: true,
      theater: true,
      shop: undefined,
    })
    const less = account({
      tasks: { abyss: { ...abyss, stars: 35 } },
      endgame: { theater: { ...theater, stars: 9 } },
    })
    expect(doneOf(less)).toEqual({
      abyss: false,
      theater: false,
      shop: undefined,
    })
  })

  it("marks Paimon's Bargains done once every Fate with a limit is bought out", () => {
    const source = account({
      tasks: {
        bargains: {
          at: now,
          fates: [{ item: "IntertwinedFate", currency: "Stardust", bought: 5, limit: 5 }],
        },
      },
    })
    const shop = challengeNotices(source, now).find(n => n.challenge === "shop")
    expect(shop?.done).toBe(true)
    expect(shop?.sections[0]?.lines).toEqual([
      text.tasks.detail.fate(lookup("materials", "IntertwinedFate").name, 5, 5),
    ])
  })
})

describe("the Genius Invokation TCG", () => {
  const TCG = "\u4e03\u5723\u53ec\u5524"
  const FORGE = "\u94f8\u5883\u7814\u70bc"
  it("leaves its notices out of the timeline, in either language", () => {
    const chinese = notice(1, -1, 5, { name: `\u300c${TCG}\u300d${FORGE}` })
    const english = notice(2, -1, 5, {
      name: "Genius Invokation TCG - The Forge Realm's Temper",
    })
    const other = notice(3, -1, 5)
    expect(tcgNotice(chinese)).toBe(true)
    expect(tcgNotice(english)).toBe(true)
    expect(tcgNotice(other)).toBe(false)
    expect(shownNotices([chinese, english, other], now).map(n => n.id)).toEqual([3])
  })
})

describe("matching an event to its notice", () => {
  const [TCG, FORGE, ENDLESS, HOT] = [
    "\u4e03\u5723\u53ec\u5524",
    "\u94f8\u5883\u7814\u70bc",
    "\u65e0\u91cf\u75be\u6218",
    "\u70ed\u6597\u6a21\u5f0f",
  ]
  it("takes the same name, one holding the other, or a shared part past a series name", () => {
    expect(sameEvent("Ley Line Overflow", `${OPEN}Ley Line Overflow${CLOSE}`)).toBe(true)
    expect(sameEvent(`${FORGE}\u00b7${ENDLESS}`, `${OPEN}${TCG}${CLOSE}${FORGE}`)).toBe(true)
    expect(sameEvent(`${TCG}${HOT}`, `${OPEN}${TCG}${CLOSE}${FORGE}`)).toBe(false)
    expect(sameEvent("Abc", "Abd")).toBe(false)
  })
  it("prefers a notice of the same name, and leaves out wishes", () => {
    const notices = [
      notice(1, -1, 5, { name: `${OPEN}${FORGE}${CLOSE}` }),
      notice(2, -1, 5, { name: `${OPEN}${FORGE}\u00b7${ENDLESS}${CLOSE}` }),
      notice(3, -1, 5, { name: `${OPEN}${HOT}${CLOSE}`, wish: true }),
    ]
    expect(noticeFor(`${FORGE}\u00b7${ENDLESS}`, notices)?.id).toBe(2)
    expect(noticeFor(HOT, notices)).toBeUndefined()
  })
})

describe("a notice's detail", () => {
  it("is the title past the name, without a leading colon", () => {
    const a = `${OPEN}a${CLOSE}`
    expect(detailOf({ name: a, title: `${a}${EVENT}: double` })).toBe("double")
    expect(detailOf({ name: a, title: `${a}: update` })).toBe("update")
    expect(detailOf({ name: a, title: `${a}${EVENT}x` })).toBe(`${EVENT}x`)
    expect(detailOf({ name: a, title: a })).toBe("")
  })
})

describe("the board's server", () => {
  it("follows the server prefix before the last eight digits", () => {
    expect(regionOf(null)).toBe("cn_gf01")
    expect(regionOf(100000001)).toBe("cn_gf01")
    expect(regionOf(180000001)).toBe("cn_gf01")
    expect(regionOf(1800000001)).toBe("os_asia")
    expect(regionOf(600000001)).toBe("os_usa")
    expect(regionOf(800000001)).toBe("os_asia")
    expect(regionOf(900000001)).toBe("os_cht")
  })
})

describe("timelineRows", () => {
  const at = (day: number) => Date.UTC(2026, 11, day, 2)
  const shown = (id: number, wish: boolean, start: number, end: number) => ({
    id,
    wish,
    name: "",
    title: "",
    start,
    end,
    image: null,
    sections: [],
    label: "",
    detail: "",
  })

  it("packs each kind on its own rows, leaving room or following on", () => {
    const rows = timelineRows([
      shown(1, false, at(1), at(10)),
      shown(2, false, at(11), at(20)),
      shown(3, false, at(14), at(20)),
      shown(4, true, at(1), at(10)),
      shown(5, true, at(10), at(20)),
    ])
    expect(rows.map(r => r.map(n => n.id))).toEqual([[4, 5], [1, 3], [2]])
  })

  it("keeps wishes on top, then unfinished and done events", () => {
    const rows = timelineRows(
      [
        shown(1, false, at(1), at(2)),
        shown(2, false, at(3), at(4)),
        shown(3, false, at(5), at(6)),
        shown(4, true, at(1), at(10)),
      ],
      notice => notice.id === 2,
    )
    expect(rows.map(r => r.map(n => n.id))).toEqual([[4], [1, 3], [2]])
  })
})

describe("the countdowns between two bars of a row", () => {
  const HOUR = DAY / 24
  /** The earlier bar from `from` to 1 day after now, the later one `gap` after its end. */
  const pair = (from: number, gap: number) => {
    const [prev, next] = shownNotices([notice(1, from, 1), notice(2, 1 + gap / DAY, 20)], now)
    if (!prev || !next) throw new Error("both are shown")
    expect(timelineRows([prev, next])).toHaveLength(1)
    return { left: !followedBy(prev, next), start: startFits(next, prev, now) }
  }

  it("are both left out when the bars touch or overlap by an hour", () => {
    expect(pair(-5, 0)).toEqual({ left: false, start: false })
    expect(pair(-5, -HOUR)).toEqual({ left: false, start: false })
    expect(pair(0.5, -HOUR).start).toBe(false)
  })
  it("are both written when the gap holds both", () => {
    expect(pair(-5, 6 * DAY)).toEqual({ left: true, start: true })
  })
  it("leave only the time left when the gap holds one", () => {
    expect(pair(-5, 3 * DAY)).toEqual({ left: true, start: false })
    expect(pair(-5, 6 * DAY - HOUR)).toEqual({ left: true, start: false })
  })
  it("keep the time until the start when the bar before has not started, or there is none", () => {
    expect(pair(0.5, 3 * DAY).start).toBe(true)
    const [only] = shownNotices([notice(1, 2, 9)], now)
    expect(only && startFits(only, undefined, now)).toBe(true)
  })
})

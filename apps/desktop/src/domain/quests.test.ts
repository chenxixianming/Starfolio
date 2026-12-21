// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { text } from "@/i18n"
import { parseAccount } from "./account"
import { achievementNoteKey, questNoteKey } from "./collectionNotes"
import { unnamed } from "./names"
import {
  characterGroups,
  listedQuests,
  QUEST_KINDS,
  QUESTS,
  type QuestFilters,
  questCatalog,
  questItems,
  questView,
} from "./quests"

const act = QUESTS.find(q => q.kind === "archon" && q.quests.length > 1)
const hangout = QUESTS.find(q => q.kind === "hangout")
if (!act || !hangout?.hangout) throw new Error("the bundled table has no Archon act or hangout")
const [first = 0, second = 0] = act.quests
const series = QUESTS.filter(q => q.kind === "archon" && q.series === act.series)
const described = QUESTS.find(q => q.desc)
if (series.length < 2 || !described?.desc) throw new Error("the bundled table has no series")

const account = (collections: object) =>
  parseAccount({ format: "GOOD", gi_collections: collections })
const rowOf = (view: ReturnType<typeof questView>, title: string) =>
  view?.rows.find(r => r.info.title === title)

describe("questView", () => {
  it("has every kind from the bundled table", () => {
    for (const kind of QUEST_KINDS) expect(QUESTS.some(q => q.kind === kind)).toBe(true)
  })

  it("is undefined without a quest list", () => {
    expect(questView(account({ recipes: { 1: 0 } }))).toBeUndefined()
  })

  it("keeps notes distinct for each row and finds them across series, choices and hangouts", () => {
    expect(new Set(QUESTS.map(questNoteKey)).size).toBe(QUESTS.length)
    const branch = QUESTS.find(q => q.choice)
    const view = questView(account({ quests: { finished: act.quests } }))
    if (!view || !branch) throw new Error("missing quest data")
    const notes = new Map([
      [questNoteKey(act), "Part One\nReturn to Port"],
      [questNoteKey(branch), "Option B"],
      [questNoteKey(hangout), "Ending 3"],
      [achievementNoteKey(first), "Unrelated"],
    ])
    const filters: QuestFilters = {
      kind: "all",
      city: "all",
      status: "all",
      query: "",
      notes,
      onlyNoted: true,
    }
    const shown = questItems(view, filters).flatMap(item => item.rows.map(r => r.info))
    expect(shown).toHaveLength(3)
    expect(shown).toEqual(expect.arrayContaining([act, branch, hangout]))
    expect(
      listedQuests(view, { ...filters, onlyNoted: false, query: "return TO port" }).map(
        r => r.info,
      ),
    ).toEqual([act])
    expect(listedQuests(view, { ...filters, status: "done" }).map(r => r.info)).toEqual([act])
    expect(listedQuests(view, { ...filters, notes: new Map() })).toHaveLength(0)
  })

  it("counts an act done when all its main quests are, under way when one is started", () => {
    const done = questView(account({ quests: { finished: act.quests } }))
    expect(rowOf(done, act.title)).toMatchObject({ status: "done", done: act.quests.length })
    const started = questView(account({ quests: { finished: [first] } }))
    expect(rowOf(started, act.title)?.status).toBe("progress")
    const accepted = questView(account({ quests: { finished: [], active: [second] } }))
    expect(rowOf(accepted, act.title)?.status).toBe("progress")
    expect(rowOf(questView(account({ quests: { finished: [] } })), act.title)?.status).toBe("todo")
  })

  it("counts a hangout act done when all its endings are claimed", () => {
    const endings = (values: string[]) =>
      questView(
        account({
          quests: { finished: [] },
          hangouts: {
            [hangout.hangout ?? 0]: { endings: Object.fromEntries(values.map((v, i) => [i, v])) },
          },
        }),
      )
    expect(rowOf(endings(["claimed", "claimed"]), hangout.title)?.status).toBe("done")
    expect(rowOf(endings(["claimed", "locked"]), hangout.title)).toMatchObject({
      status: "progress",
      done: 1,
      total: 2,
    })
    const unread = questView(account({ quests: { finished: [] } }))
    expect(rowOf(unread, hangout.title)?.status).toBeUndefined()
    expect(unread?.kinds.hangout).toBeUndefined()
  })

  it("excludes repeat quests from the header and list but keeps their old notes reachable", () => {
    const view = questView(account({ quests: { finished: [] } }))
    const retired = view?.rows.find(r => r.info.archived)
    if (!view || !retired) throw new Error("no retired quest")
    const filters = { kind: "all", city: "all", status: "all", query: "" } as const
    const notes = new Map([[questNoteKey(retired.info), "old note"]])
    expect(listedQuests(view, filters)).toEqual(view.catalog)
    expect(questCatalog(view, { notes })).not.toContain(retired)
    expect(questCatalog(view, { notes, onlyNoted: true })).toHaveLength(view.catalog.length + 1)
    expect(listedQuests(view, { ...filters, notes, onlyNoted: true })).toEqual([retired])
  })

  it("lists by kind, city, status and a search in the act and title", () => {
    const view = questView(account({ quests: { finished: act.quests } }))
    if (!view) throw new Error("no view")
    const all = { kind: "all", city: "all", status: "all", query: "" } as const
    expect(listedQuests(view, all).length).toBe(QUESTS.filter(q => !q.archived).length)
    expect(listedQuests(view, { ...all, kind: "hangout" }).every(r => !r.info.city)).toBe(true)
    expect(listedQuests(view, { ...all, city: "other" }).every(r => !r.info.city)).toBe(true)
    expect(listedQuests(view, { ...all, status: "done" }).map(r => r.info.title)).toContain(
      act.title,
    )
    expect(listedQuests(view, { ...all, query: act.title }).length).toBeGreaterThan(0)
    const summary = listedQuests(view, { ...all, query: described.desc ?? "" })
    expect(summary.map(r => r.info.title)).toContain(described.title)
  })

  it("puts a series' listed entries together, its progress made of theirs", () => {
    const all: QuestFilters = { kind: "archon", city: "all", status: "all", query: "" }
    const itemOf = (finished: number[], filters = all) => {
      const view = questView(account({ quests: { finished } }))
      if (!view) throw new Error("no view")
      return questItems(view, filters).find(i => i.series === act.series)
    }
    const whole = series.flatMap(q => q.quests)
    expect(itemOf(whole)).toMatchObject({ status: "done", done: series.length })
    expect(itemOf(whole)?.rows.length).toBe(series.length)
    expect(itemOf(act.quests)).toMatchObject({ status: "progress", done: 1, total: series.length })
    expect(itemOf([])?.status).toBe("todo")
    const kept = itemOf(act.quests, { ...all, status: "done" })
    expect(kept?.rows.map(r => r.info.title)).toEqual([act.title])
    expect(kept?.total).toBe(series.length)
  })

  it("lists the six Palace Maid chapters by quest name with one series progress", () => {
    const view = questView(account({ quests: { finished: [77259, 77260], active: [77261] } }))
    if (!view) throw new Error("no view")
    const items = questItems(view, { kind: "world", city: "all", status: "all", query: "" })
    const story = items.find(i => i.rows.some(r => r.info.quests.includes(77259)))
    expect(story).toMatchObject({ status: "progress", done: 2, total: 6 })
    expect(new Set(story?.rows.map(r => r.info.title)).size).toBe(6)
    expect(story?.rows.map(r => r.status)).toEqual([
      "done",
      "done",
      "progress",
      "todo",
      "todo",
      "todo",
    ])
  })

  it("counts a choice once, done when one of its quests is, and lists it together", () => {
    const choice = QUESTS.filter(
      q => q.choice !== undefined && q.choice === QUESTS.find(c => c.choice)?.choice,
    )
    const [taken, other] = choice
    if (!taken || !other) throw new Error("the bundled table has no choice")
    const world = (finished: number[]) => questView(account({ quests: { finished } }))?.kinds.world
    const none = world([])
    expect(world(taken.quests)).toEqual({ done: (none?.done ?? 0) + 1, total: none?.total })
    expect(world([...taken.quests, ...other.quests])?.done).toBe((none?.done ?? 0) + 1)

    const view = questView(account({ quests: { finished: taken.quests } }))
    if (!view) throw new Error("no view")
    const todo: QuestFilters = { kind: "world", city: "all", status: "todo", query: "" }
    expect(listedQuests(view, todo).some(r => r.info.choice === taken.choice)).toBe(false)
    const item = questItems(view, { ...todo, status: "done" }).find(i => i.choice)
    expect(item).toMatchObject({ status: "done", done: 0, total: 0 })
    expect(item?.rows.map(r => r.info)).toEqual([taken])
    const unavailable = listedQuests(view, { ...todo, status: "unavailable" })
    expect(unavailable.find(r => r.info === other)?.blockedBy).toBe(taken.title)
  })
})

describe("character-specific quests", () => {
  const filters: QuestFilters = { kind: "character", city: "all", status: "todo", query: "" }
  const snapshot = (
    characters: { key: string; level?: number }[],
    gi_characters: Record<string, { friendship: number }> = {},
    finished: number[] = [],
    active: number[] = [],
  ) => {
    const view = questView(
      parseAccount({
        format: "GOOD",
        characters,
        gi_characters,
        gi_collections: { quests: { finished, active } },
      }),
    )
    if (!view) throw new Error("missing quest list")
    const row = (id: number) => view.rows.find(r => r.info.quests[0] === id)
    const status = (id: number) => row(id)?.character?.status
    return { view, row, status }
  }

  it("identifies playable characters, keeps ordinary story quests out and counts variants once", () => {
    const { view, row } = snapshot([])
    const all = listedQuests(view, { ...filters, status: "all" })
    expect(view.rows.filter(r => r.character).length).toBeGreaterThanOrEqual(82)
    expect(all.length).toBeGreaterThanOrEqual(69)
    expect(all.every(row => !row.info.archived)).toBe(true)
    expect(
      unnamed(
        "characters",
        all.flatMap(r => r.info.character?.keys ?? []),
      ),
    ).toEqual([])
    expect(all.every(r => r.info.kind === "world")).toBe(true)
    expect(row(76047)?.character).toBeUndefined()
    expect(row(76033)?.character).toBeUndefined()
    expect(row(76218)?.info.character?.keys).toEqual(["Sandrone"])
    expect(row(74259)?.info.variants).toEqual([{ id: 74259, alternatives: [74260, 74261] }])
    expect(row(74260)).toBeUndefined()
    expect(
      row(76193)
        ?.prerequisites?.flat()
        .map(q => q.id),
    ).toEqual([76192, 74078])
    expect(
      row(76159)
        ?.prerequisites?.flat()
        .map(q => q.id),
    ).toEqual([602, 70690])
  })

  it("checks levels independently from unfinished guide and story quests", () => {
    const { view, row, status } = snapshot([
      { key: "Razor", level: 70 },
      { key: "Beidou", level: 69 },
    ])
    expect(status(10008)).toBe("eligible")
    expect(row(10008)?.prerequisites?.flat()).toMatchObject([{ id: 70690, status: "todo" }])
    expect(status(74694)).toBe("insufficient")
    expect(status(10005)).toBe("missing")
    const groups = characterGroups(questItems(view, filters))
    expect(groups.get("eligible")).toEqual([row(10008)])
    expect(groups.get("insufficient")).toEqual([row(74694)])
    expect(groups.get("missing")).toContain(row(10005))
    expect(listedQuests(view, { ...filters, status: "all", pendingGroup: "insufficient" })).toEqual(
      [row(74694)],
    )
    expect(listedQuests(view, { ...filters, pendingGroup: "eligible", query: "razor" })).toEqual([
      row(10008),
    ])
    expect(listedQuests(view, { ...filters, pendingGroup: "missing", query: "razor" })).toEqual([])
    expect([...groups.values()].flat()).toHaveLength(listedQuests(view, filters).length)
    expect(new Set(groups.keys())).toEqual(new Set(["eligible", "missing", "insufficient"]))
  })

  it("uses friendship at each field-trip tier and for Zibai's gift", () => {
    const { status, row } = snapshot([], { Linnea: { friendship: 3 }, Zibai: { friendship: 5 } })
    expect([76198, 76170, 76194, 76171].map(status)).toEqual(Array(4).fill("eligible"))
    expect([76189, 76172, 76193, 71163].map(status)).toEqual(Array(4).fill("insufficient"))
    expect(row(76194)?.prerequisites?.flat()).toMatchObject([{ id: 76170, status: "todo" }])
    expect(snapshot([], { Zibai: { friendship: 6 } }).status(71163)).toBe("eligible")
  })

  it("accepts either lamplighter, requires both specialists for their joint quest, and checks the tea host", () => {
    const { row, status } = snapshot([{ key: "Illuga" }, { key: "Nefer" }, { key: "Sandrone" }])
    expect(status(76076)).toBe("eligible")
    expect(status(76087)).toBe("missing")
    expect(status(76042)).toBe("eligible")
    expect(status(76129)).toBe("missing")
    expect(snapshot([{ key: "Jahoda" }, { key: "Nefer" }]).status(76129)).toBe("eligible")
    expect(status(70090)).toBe("eligible")
    expect(row(70090)?.prerequisites?.flat()).toMatchObject([{ id: 70114, status: "todo" }])
    expect(row(70114)?.prerequisites?.flat()).toMatchObject([{ id: 76218, status: "todo" }])
    expect(snapshot([{ key: "Albedo" }]).status(70090)).toBe("missing")
  })

  it("keeps unknown data distinct from a missing or underleveled character", () => {
    expect(snapshot([]).status(76076)).toBe("unknown")
    const { status } = snapshot([{ key: "Fischl" }, { key: "Linnea" }])
    expect(status(10003)).toBe("unknown")
    expect(status(76194)).toBe("unknown")
  })

  it("retains existing statuses and searches characters across series and choices", () => {
    const { view, row } = snapshot([{ key: "Nefer" }], {}, [76138, 74261], [10008])
    const all = questItems(view, { ...filters, status: "all" })
    const groups = characterGroups(all)
    expect(groups.get("done")).toContain(row(76138))
    expect(row(74259)).toMatchObject({ status: "done", info: { archived: true } })
    expect(groups.get("done")).not.toContain(row(74259))
    expect(groups.get("unavailable")).toContain(row(76126))
    expect(
      listedQuests(view, { ...filters, status: "all", pendingGroup: "missing" }),
    ).not.toContain(row(76126))
    expect(groups.get("progress")).toContain(row(10008))
    expect(all.every(i => i.rows.length === 1 && !i.series && !i.choice)).toBe(true)
    const pending = listedQuests(view, { ...filters, query: "sAndroNe" })
    expect(pending).toContain(row(76218))
    expect(pending).not.toContain(row(70090))
    expect(pending).not.toContain(row(74259))
    const name = row(10008)?.character?.members[0]?.name
    expect(listedQuests(view, { ...filters, query: name ?? "", status: "progress" })).toEqual([
      row(10008),
    ])
    expect(
      questItems(view, { ...filters, kind: "world", status: "all" }).some(
        i => i.choice && i.rows.length > 1,
      ),
    ).toBe(true)
  })
})

describe("quest requirements and closed routes", () => {
  const snapshot = (finished: number[], active: number[] = []) => {
    const view = questView(account({ quests: { finished, active } }))
    if (!view) throw new Error("missing quest list")
    return (id: number) => view.rows.find(r => r.info.quests.includes(id) || r.info.hangout === id)
  }

  it("uses individual steps, ignores internal steps and keeps alternative routes together", () => {
    const row = snapshot([454, 20602], [466])
    expect(
      row(10200)
        ?.prerequisites?.flat()
        .map(q => [q.id, q.status]),
    ).toEqual([
      [454, "done"],
      [466, "progress"],
    ])
    expect(row(70813)?.prerequisites?.map(group => group.map(q => q.status))).toEqual([
      ["done", "unavailable"],
    ])
    for (const info of QUESTS) {
      const ids = info.prerequisites?.flat().map(q => q.id) ?? []
      expect(ids.some(id => info.quests.includes(id))).toBe(false)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it("leaves unread hangout endings unknown", () => {
    const needs = snapshot([1025])(103402)?.prerequisites?.flat()
    expect(needs?.find(q => q.id === 1025)?.status).toBe("done")
    expect(needs?.find(q => q.id === 103401)).toMatchObject({ status: undefined })
  })

  it("shows the Sumeru commission for King of Invokations, independently of story progress", () => {
    const need = (finished: number[], active: number[] = []) =>
      snapshot(finished, active)(23035)?.prerequisites?.flat()
    expect(need([13011, 3026])).toMatchObject([{ id: 23033, commissionCity: 4, status: undefined }])
    expect(need([], [23033])?.[0]?.status).toBe("progress")
    expect(need([23033])?.[0]?.status).toBe("done")
    expect(need([], [23035])?.[0]?.status).toBe("done")
    expect(need([23035])?.[0]?.status).toBe("done")
  })

  it("does not treat one repeat or one branch as proof of the full commission chain", () => {
    const row = snapshot([20600, 22046, 23017])
    expect(row(70810)?.prerequisites?.flat()).toMatchObject([
      { id: 20600, commissionCity: 1, status: "done" },
    ])
    expect(row(22050)?.prerequisites?.map(group => group.map(q => q.id))).toEqual([
      [72216],
      [22041, 22042, 22046, 22048],
    ])
    expect(row(22050)?.prerequisites?.[1]?.[2]?.status).toBe("progress")
    expect(row(73803)?.prerequisites?.[0]?.[0]?.status).toBe("progress")
    const proof = parseAccount({
      format: "GOOD",
      gi_achievements: [84547],
      gi_collections: { quests: { finished: [] } },
    })
    const gift = questView(proof)?.rows.find(r => r.info.quests.includes(73803))
    expect(gift?.prerequisites?.[0]?.[0]?.status).toBe("done")
  })

  it("uses the entry point of each chain and the ordered weekly reputation stages", () => {
    const row = snapshot([])
    const ids = (id: number) =>
      row(id)
        ?.prerequisites?.flat()
        .map(q => q.id) ?? []
    expect(ids(75000)).toEqual([])
    expect(ids(75169)).toEqual([75000])
    expect(ids(71037)).toEqual([1025])
    expect(ids(72209)).toEqual([72164])
    expect(ids(72216)).toEqual([72215])
    expect(ids(76122)).toEqual([76052, 6017])
    expect(ids(77689)).toEqual([77686, 7037])
    expect(ids(77259)).toEqual([7037])
  })

  it("propagates missed gates only when every route is closed", () => {
    const past = snapshot([40029, 396, 602, 75149])
    expect(past(70802)?.status).toBe("missed")
    expect(past(70803)?.status).toBe("missed")
    expect(past(70803)?.blockedBy).toBe(past(70802)?.blockedBy)
    expect(past(70813)?.status).toBe("todo")
    expect(past(70102)?.status).toBe("missed")
    expect(past(75197)?.status).toBe("todo")
    expect(past(75169)?.status).toBe("missed")
    expect(snapshot([40029], [70802])(70802)?.status).toBe("progress")
    expect(snapshot([40029, 70802])(70803)?.status).toBe("todo")
  })

  it("recognizes the Culinary Dream finale without turning the introduction into a chapter", () => {
    const chapter = [73013, 73019, 73020, 73021, 73022]
    const view = questView(account({ quests: { finished: chapter } }))
    const intro = view?.rows.find(r => r.info.quests.includes(73246))
    if (!view || !intro) throw new Error("missing Culinary Dream introduction")
    const filters = { kind: "world", city: "all", query: intro.info.title } as const
    expect(listedQuests(view, { ...filters, status: "todo" })).toEqual([])
    const matches = listedQuests(view, { ...filters, status: "done" })
    expect(matches).toHaveLength(1)
    expect(
      listedQuests(view, {
        ...filters,
        status: "all",
        onlyNoted: true,
        notes: new Map([[questNoteKey(intro.info), "old"]]),
      }),
    ).toEqual([intro])
    expect(matches.find(r => r !== intro)).toMatchObject({ done: 5, total: 5 })
    expect(intro).toMatchObject({ done: 1, total: 1, info: { act: text.questPage.introduction } })
    expect(questNoteKey(intro.info)).toBe("quest:73246")
    expect(snapshot([73246])(73013)?.status).toBe("todo")
    expect(snapshot([73246])(73246)?.status).toBe("done")
    expect(snapshot([73025])(73246)?.status).toBe("todo")
    expect(snapshot([73020], [73013])(73246)?.status).toBe("todo")
    expect(snapshot([73013], [73246])(73246)?.status).toBe("progress")
  })

  it("uses the same evidence for Woodland Encounter and its prerequisite, never titles", () => {
    const row = snapshot([73001, 74141])
    expect(row(73024)?.status).toBe("done")
    expect(row(73001)).toMatchObject({
      status: "progress",
      done: 1,
      prerequisites: [[{ id: 73024, status: "done" }]],
    })
    expect(row(74142)?.status).toBe("todo")
    expect(snapshot([73024])(73001)?.status).toBe("todo")
  })

  it("counts the theater quest once and uses schedules only as evidence of progress", () => {
    expect(snapshot([])(77000)).toMatchObject({ status: "todo", done: 0, total: 1 })
    expect(snapshot([77001, 77002, 77003, 77004])(77000)?.status).toBe("progress")
    expect(snapshot([], [77237])(77000)?.status).toBe("progress")
    expect(snapshot([77000], [77005])(77000)).toMatchObject({ status: "done", done: 1, total: 1 })
    expect(snapshot([77000, 77001, 77002, 77003, 77004])(77000)?.status).toBe("done")
  })

  it("counts Zupanko's routes once and respects the Empty Courtyard cutoff", () => {
    for (const [taken, other] of [
      [76126, 76138],
      [76138, 76126],
    ] as const) {
      const row = snapshot([taken])
      expect(row(other)).toMatchObject({
        status: "unavailable",
        chosen: "done",
        blockedBy: row(taken)?.info.title,
      })
      expect(row(taken)?.info.choice).toBe(76126)
      expect(snapshot([], [taken])(other)?.status).toBe("todo")
    }
    expect(snapshot([6028, 6015])(76125)?.status).toBe("todo")
    expect(snapshot([6016])(76125)?.status).toBe("missed")
    expect(snapshot([6016], [76125])(76125)?.status).toBe("missed")
    expect(snapshot([6016, 76125])(76125)?.status).toBe("done")
  })

  it("counts alternate IDs once, including optional introductions and event variants", () => {
    const chasm = [71037, 71040, 71041, 71042, 71043, 71044, 71045]
    for (const intro of [[], [71048], [71049], [71048, 71049]]) {
      expect(snapshot([...chasm, ...intro])(71037)).toMatchObject({
        status: "done",
        done: 8,
        total: 8,
      })
    }
    expect(snapshot([], [71049])(71037)?.status).toBe("progress")
    expect(snapshot(chasm, [71049])(71037)).toMatchObject({ status: "progress", done: 7 })
    expect(snapshot([73708])(73355)?.status).toBe("done")
    expect(snapshot([6017])(73355)?.prerequisites?.flat()).toMatchObject([
      { id: 6017, status: "done" },
    ])
    expect(snapshot([73081, 73248])(73081)?.done).toBe(1)
    expect(snapshot([74261])(74259)?.status).toBe("done")
  })

  it("keeps accepted and completed quests ahead of cutoffs and expired events", () => {
    expect(snapshot([357])(20601)?.status).toBe("todo")
    expect(snapshot([311])(20601)?.status).toBe("missed")
    expect(snapshot([311], [20601])(20601)?.status).toBe("progress")
    expect(snapshot([396])(20602)?.status).toBe("missed")
    expect(snapshot([396, 20602])(20602)?.status).toBe("done")
    expect(snapshot([])(71033)?.status).toBe("missed")
    expect(snapshot([71033])(71033)?.status).toBe("done")
    expect(snapshot([76047])(76139)?.status).toBe("unavailable")
    expect(snapshot([], [76047])(76139)?.status).toBe("todo")
  })
})

describe("scheduled quests", () => {
  it("closes only the event route for the shroom reunion when no progress survives", () => {
    const end = Date.parse("2026-03-26T04:00:00+08:00")
    const at = (now: number, finished: number[] = [], active: number[] = []) => {
      const view = questView(account({ quests: { finished, active } }), now)
      const row = view?.rows.find(r => r.info.quests.includes(73355))
      if (!view || !row) throw new Error("missing shroom reunion")
      return { view, row }
    }
    const open = at(end - 1)
    expect(open.row.status).toBe("todo")
    expect(open.view.refreshAt).toBe(end)
    const { view, row } = at(end, [6017])
    const filters = { kind: "world", city: "all", query: row.info.title } as const
    expect(listedQuests(view, { ...filters, status: "todo" })).toEqual([])
    expect(listedQuests(view, { ...filters, status: "unavailable" })).toEqual([row])
    expect(row.info.act).toBe(text.questPage.shroomEvent)
    expect(row.info.desc).toBe(text.questPage.shroomEventEnded)
    expect(row.done).toBe(0)
    expect(questNoteKey(row.info)).toBe("quest:73355")
    for (const id of [73355, 73708]) {
      expect(at(end, [id]).row.status).toBe("done")
      expect(at(end, [], [id]).row.status).toBe("progress")
    }
    for (const id of [73709, 73710, 73711, 73712, 73713, 73714]) {
      expect(at(end, [id]).row.status).toBe("done")
      expect(at(end, [], [id]).row.status).toBe("done")
    }
    expect(at(end - 1).row.info.act).toBeUndefined()
  })

  const start = Date.parse("2026-12-31T10:00:00+08:00")
  const end = Date.parse("2027-01-18T04:00:00+08:00")
  const echo = (now: number, finished: number[] = [], active: number[] = [], extra = {}) => {
    const view = questView(
      parseAccount({
        format: "GOOD",
        gi_collections: { quests: { finished, active } },
        ...extra,
      }),
      now,
    )
    const row = view?.rows.find(r => r.info.quests.includes(70171))
    if (!view || !row) throw new Error("missing event follow-up")
    return { view, row }
  }

  it("moves Echoes between filters at the opening instant and keeps the story requirement", () => {
    const before = echo(start - 1)
    expect(before.row).toMatchObject({ status: "upcoming", opensAt: start })
    expect(before.view.refreshAt).toBe(start)
    const filters = { kind: "world", city: "all", query: before.row.info.title } as const
    expect(listedQuests(before.view, { ...filters, status: "upcoming" })).toEqual([before.row])
    expect(listedQuests(before.view, { ...filters, status: "todo" })).toHaveLength(0)
    const open = echo(start)
    expect(open.row.status).toBe("todo")
    expect(open.row.prerequisites?.flat()).toMatchObject([{ id: 40257, status: "todo" }])
    expect(open.view.refreshAt).toBe(end)
    expect(listedQuests(open.view, { ...filters, status: "todo" })).toEqual([open.row])
    expect(listedQuests(open.view, { ...filters, status: "upcoming" })).toHaveLength(0)
  })

  it("applies server time to defaults and prefers the actual account event", () => {
    for (const [uid, hours] of [
      [100000001, 0],
      [800000001, 0],
      [700000001, 7],
      [600000001, 13],
    ] as const) {
      const localStart = start + hours * 3_600_000
      const player = { gi_player: { uid } }
      expect(echo(localStart - 1, [], [], player).row.opensAt).toBe(localStart)
      expect(echo(localStart, [], [], player).row.status).toBe("todo")
    }
    const live = {
      gi_player: { uid: 600000001 },
      gi_events: { 2053: { start: start / 1000 - 60, end: end / 1000 + 60 } },
    }
    expect(echo(start - 60_001, [], [], live).view.refreshAt).toBe(start - 60_000)
    expect(echo(start, [], [], live).row.status).toBe("todo")
    expect(echo(end, [], [], live).view.refreshAt).toBe(end + 60_000)
  })

  it("preserves recorded progress and only closes a follow-up missing its limited prerequisite", () => {
    expect(echo(end - 1).row.status).toBe("todo")
    expect(echo(end).row).toMatchObject({ status: "missed", eventEnded: true })
    expect(echo(end).view.refreshAt).toBeUndefined()
    expect(echo(end, [40257]).row.status).toBe("todo")
    for (const now of [start - 1, end]) {
      expect(echo(now, [], [70171]).row.status).toBe("progress")
      expect(echo(now, [70171]).row.status).toBe("done")
    }
  })
})

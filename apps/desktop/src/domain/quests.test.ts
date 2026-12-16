// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { parseAccount } from "./account"
import {
  listedQuests,
  QUEST_KINDS,
  QUESTS,
  type QuestFilters,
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

  it("lists by kind, city, status and a search in the act and title", () => {
    const view = questView(account({ quests: { finished: act.quests } }))
    if (!view) throw new Error("no view")
    const all = { kind: "all", city: "all", status: "all", query: "" } as const
    expect(listedQuests(view, all).length).toBe(QUESTS.length)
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

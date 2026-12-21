// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, describe, expect, it, vi } from "vitest"
import { achievementView, listedSeries } from "@/domain/achievements"
import data from "@/generated/collection.json"
import { useAchievementListStore } from "./achievementListStore"

describe("whether hidden achievements are shown", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function freshStore(stored: Map<string, string>) {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    })
    vi.resetModules()
    return (await import("./achievementListStore")).useAchievementListStore
  }

  it("starts unticked whatever the older keys say", async () => {
    const store = await freshStore(
      new Map([
        ["starfolio:achievements:hideHidden", "off"],
        ["starfolio:achievements:showHidden", "on"],
      ]),
    )
    expect(store.getState().hiddenShown).toBe(false)
  })

  it("is kept under its own key", async () => {
    const stored = new Map<string, string>()
    const store = await freshStore(stored)
    store.getState().setHiddenShown(true)
    expect(stored.get("starfolio:achievements:hiddenShown")).toBe("on")
    expect((await freshStore(stored)).getState().hiddenShown).toBe(true)
  })
})

describe("a search for a quest's whole name", () => {
  it("finds every achievement the quest gives, past the other filters", () => {
    const quest = data.quests.find(q => (q.achievements?.length ?? 0) > 2)
    if (!quest?.achievements) throw new Error("no quest with achievements in the table")
    const view = achievementView(undefined)
    useAchievementListStore.setState({
      goal: 1,
      filter: "done",
      version: "1.0",
      hiddenShown: false,
    })
    const find = (query: string) => {
      useAchievementListStore.getState().find(query)
      const { series } = listedSeries(view, useAchievementListStore.getState())
      return series.flatMap(s => s.rows.map(r => r.info.id))
    }
    expect(find(quest.title)).toEqual(expect.arrayContaining(quest.achievements))
    expect(useAchievementListStore.getState().hiddenShown).toBe(false)
    // Only its whole name does.
    const loose = data.achievements.filter(a =>
      `${a.title}${a.desc}`.includes(quest.title.slice(0, -1)),
    )
    expect(find(quest.title.slice(0, -1)).length).toBe(loose.length)
  })
})

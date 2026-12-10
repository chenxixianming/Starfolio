// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { Account, Tasks } from "@/domain/account"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { NoticesCard } from "./NoticesCard"

const account = (tasks: Tasks): Account => ({
  tasks,
  characters: [],
  weapons: [],
  artifacts: [],
  materials: new Map(),
  characterInfo: new Map(),
})

const now = Date.UTC(2026, 11, 10, 12)
const render = (tasks: Tasks) =>
  renderToStaticMarkup(<NoticesCard account={account(tasks)} uid={null} takenAt={now} now={now} />)

describe("expeditions in the event calendar", () => {
  it("shows the dispatch once above the timeline", () => {
    const html = render({})
    const label = html.indexOf(text.daily.expeditions)
    expect(label).toBeGreaterThan(html.indexOf(text.home.notices.title))
    expect(html.lastIndexOf(text.daily.expeditions)).toBe(label)
    expect(html.indexOf(text.daily.commissions)).toBeGreaterThan(label)
    expect(html.slice(label, html.indexOf(text.daily.commissions))).toContain(text.snapshot.notRead)
  })

  it("says when there is no expedition", () => {
    expect(render({ expeditions: [] })).toContain(text.daily.noExpeditions)
  })

  it("shows an empty circle and To collect when every expedition is done", () => {
    const html = render({
      expeditions: Array.from({ length: 5 }, (_, i) => ({
        character: "Fake",
        doneAt: now - (i + 1) * 60_000,
      })),
    })
    expect(html).toContain(text.daily.expeditionsClaim)
    expect(html).not.toContain("5 / 5")
  })

  it("shows the time left while an expedition is running", () => {
    const html = render({
      expeditions: Array.from({ length: 5 }, (_, i) => ({
        character: "Fake",
        doneAt: now + (i + 1) * 3_600_000,
      })),
    })
    expect(html).toContain(text.daily.expeditionsFinishIn(formatCountdown(5 * 3_600_000)))
    expect(html).not.toContain(text.daily.expeditionsClaim)
  })
})

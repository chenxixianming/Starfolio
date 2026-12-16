// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { type Account, parseAccount, type Tasks } from "@/domain/account"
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
const render = (tasks: Tasks, takenAt = now) =>
  renderToStaticMarkup(
    <NoticesCard account={account(tasks)} uid={null} takenAt={takenAt} now={now} />,
  )

describe("daily rows in the event calendar", () => {
  it("shows commissions once, before expeditions and outside the timeline", () => {
    const html = render({})
    const commissions = html.indexOf(text.daily.commissions)
    const expeditions = html.indexOf(text.daily.expeditions)
    expect(commissions).toBeGreaterThan(html.indexOf(text.home.notices.title))
    expect(expeditions).toBeGreaterThan(commissions)
    expect(html.lastIndexOf(text.daily.commissions)).toBe(commissions)
    expect(html.lastIndexOf(text.daily.expeditions)).toBe(expeditions)
    expect(html.slice(commissions, expeditions)).toContain(text.snapshot.notRead)
    expect(html.slice(expeditions)).toContain(text.snapshot.notRead)
  })

  it("does not infer a claimable reward from a full list on login or relogin", () => {
    for (const extra of [{}, { claimed: null }, { claimed: "false" }]) {
      const { tasks } = parseAccount({
        format: "GOOD",
        version: 3,
        leyline: 1,
        gi_tasks: { commissions: { finished: 4, total: 4, ...extra } },
      })
      const html = render(tasks ?? {})
      expect(html).toContain("4/4")
      expect(html).not.toContain(text.daily.commissionsClaimable)
      expect(html).not.toContain(text.daily.commissionsClaimed)
      expect(html).toContain(text.daily.commissionsClaimUnknown)
      expect(render(tasks ?? {}, now - 86_400_000)).toContain(text.daily.commissionsLeft(4))
    }
  })

  it("checks off a full set only on collection and resets stale snapshots", () => {
    const full = { finished: 4, total: 4, claimed: false }
    const pending = render({ commissions: full })
    expect(pending).toContain("4/4")
    expect(pending).toContain(text.daily.commissionsClaimable)
    expect(pending.split(text.daily.expeditions)[0]).not.toContain("lucide-circle-check")
    const tasks = { commissions: { ...full, claimed: true } }
    const claimed = render(tasks)
    expect(claimed.split(text.daily.expeditions)[0]).toContain("lucide-circle-check")
    expect(claimed).toContain(text.daily.commissionsClaimed)
    const reset = render(tasks, now - 86_400_000)
    expect(reset).toContain("0/4")
    expect(reset).toContain(text.daily.commissionsLeft(4))
    expect(reset).not.toContain(text.daily.commissionsClaimed)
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

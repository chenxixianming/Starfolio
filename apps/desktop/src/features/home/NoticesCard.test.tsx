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
  it("shows commissions, expeditions and weekly discounts once before the timeline", () => {
    const html = render({})
    const commissions = html.indexOf(text.daily.commissions)
    const expeditions = html.indexOf(text.daily.expeditions)
    const bosses = html.indexOf(text.daily.bosses)
    expect(commissions).toBeGreaterThan(html.indexOf(text.home.notices.title))
    expect(expeditions).toBeGreaterThan(commissions)
    expect(bosses).toBeGreaterThan(expeditions)
    expect(html.indexOf(text.challenges.abyss)).toBeGreaterThan(bosses)
    expect(html.lastIndexOf(text.daily.bosses)).toBe(bosses)
    expect(html).not.toContain(text.challenges.stygian)
    expect(html.lastIndexOf(text.daily.commissions)).toBe(commissions)
    expect(html.lastIndexOf(text.daily.expeditions)).toBe(expeditions)
    expect(html.slice(commissions, expeditions)).toContain(text.snapshot.notRead)
    expect(html.slice(expeditions, bosses)).toContain(text.snapshot.notRead)
    expect(html.slice(bosses)).toContain(text.snapshot.notRead)
  })

  it("keeps the weekly discount count and check colors and resets a stale snapshot", () => {
    const row = (left: number, takenAt = now) =>
      render({ weeklyBosses: { left, limit: 3 } }, takenAt).split(text.challenges.abyss)[0]
    expect(row(2)).toContain("1/3")
    expect(row(2)).not.toContain("lucide-circle-check")
    expect(row(1)).toContain("2/3")
    expect(row(1)).toContain("text-(--warn)")
    expect(row(0)).toContain("3/3")
    expect(row(0)).toContain("text-(--ok)")
    expect(row(0, now - 7 * 86_400_000)).toContain("0/3")
  })

  it("shows the outbreak in the former summary slot only while active, even without AR data", () => {
    const at = (time: number) =>
      renderToStaticMarkup(
        <NoticesCard account={account({})} uid={null} takenAt={time} now={time} />,
      )
    const start = Date.UTC(2026, 11, 23, 2)
    const end = Date.UTC(2027, 0, 1, 20)
    const title = text.resinPlan.burst.title
    expect(at(start - 1)).not.toContain(title)
    const active = at(start)
    expect(active.indexOf(title)).toBeGreaterThan(active.indexOf(text.daily.bosses))
    expect(active.indexOf(title)).toBeLessThan(active.indexOf(text.challenges.abyss))
    expect(at(end - 1)).toContain(text.resinPlan.burst.left(formatCountdown(1)))
    expect(at(end)).not.toContain(title)
    expect(at(end)).not.toContain(text.challenges.stygian)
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

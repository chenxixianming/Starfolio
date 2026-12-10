// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Account, Tasks } from "@/domain/account"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { DailyCard } from "./DailyCard"

const account = (tasks: Tasks): Account => ({
  tasks,
  characters: [],
  weapons: [],
  artifacts: [],
  materials: new Map(),
  characterInfo: new Map(),
})

const render = (tasks: Tasks) =>
  renderToStaticMarkup(<DailyCard account={account(tasks)} takenAt={Date.now()} />)

afterEach(() => {
  vi.useRealTimers()
})

describe("DailyCard", () => {
  it("no longer shows the resin, commissions, realm, bosses or Welkin moved elsewhere", () => {
    const html = render({
      resin: { value: 120 },
      commissions: { finished: 2, total: 4, claimed: false },
      realm: { value: 450, limit: 2400 },
      weeklyBosses: { left: 1, limit: 3 },
      welkin: { days: 10 },
    })
    for (const label of [
      text.daily.resin,
      text.daily.commissions,
      text.daily.realm,
      text.daily.bosses,
      text.daily.welkin,
    ]) {
      expect(html).not.toContain(label)
    }
  })

  it("says when there is no expedition", () => {
    expect(render({ expeditions: [] })).toContain(text.daily.noExpeditions)
  })

  it("shows an empty circle and To collect when every expedition is done", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"))
    const now = Date.now()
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
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"))
    const now = Date.now()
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

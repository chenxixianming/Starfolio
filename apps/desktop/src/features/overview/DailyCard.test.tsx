// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { Account, Tasks } from "@/domain/account"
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
})

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { text } from "@/i18n"
import { ExpeditionRow } from "./ExpeditionRow"

it("marks all complete only once the last dispatched character is ready", () => {
  const expeditions = [{ doneAt: 10 }, { doneAt: 20 }]
  const render = (now: number) =>
    renderToStaticMarkup(<ExpeditionRow expeditions={expeditions} now={now} />)
  expect(render(15)).toContain(text.daily.expeditionsIncomplete)
  expect(render(20)).toContain(text.daily.expeditionsComplete)
})

it("distinguishes an empty dispatch from missing snapshot data", () => {
  expect(renderToStaticMarkup(<ExpeditionRow expeditions={[]} now={20} />)).toContain(
    text.daily.noExpeditions,
  )
  expect(renderToStaticMarkup(<ExpeditionRow expeditions={undefined} now={20} />)).toContain(
    text.snapshot.notRead,
  )
})

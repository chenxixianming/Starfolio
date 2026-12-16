// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { QuestRow } from "@/domain/quests"
import { text } from "@/i18n"
import { QuestLine } from "./QuestsPage"

vi.mock("@/lib/route", () => ({ navigate: vi.fn() }))

const row: QuestRow = {
  info: { title: "Example quest", kind: "world", icon: "", quests: [1] },
  status: "todo",
  done: 0,
  total: 1,
}

describe("quest actions", () => {
  it("offers a guide for a standalone quest with no prerequisites", () => {
    const html = renderToStaticMarkup(<QuestLine row={row} />)
    expect(html).toContain(text.collection.searchVideo(row.info.title))
    expect(html).not.toContain("aria-expanded")
  })

  it("counts a choice once and keeps search available on a closed branch", () => {
    const branch: QuestRow = {
      ...row,
      status: "unavailable",
      prerequisites: [
        [
          { id: 2, title: "First", status: "done" },
          { id: 3, title: "Second", status: "unavailable" },
        ],
        [{ id: 4, title: "Third", status: "progress" }],
      ],
    }
    const html = renderToStaticMarkup(<QuestLine row={branch} nested choice />)
    expect(html).toContain(text.collection.searchVideo(row.info.title))
    expect(html).toContain(text.questPage.requirementLabel(row.info.title))
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain("1/2")
    expect(html).toContain(text.questPage.status.unavailable)
  })
})

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { parseAccount } from "@/domain/account"
import { type QuestRow, questItems, questView } from "@/domain/quests"
import { text } from "@/i18n"
import { formatDateTime } from "@/lib/format"
import { CharacterSections, QuestLine } from "./QuestsPage"

vi.mock("@/lib/route", () => ({ navigate: vi.fn() }))

const row: QuestRow = {
  info: { title: "Example quest", kind: "world", icon: "", quests: [1] },
  status: "todo",
  done: 0,
  total: 1,
}

describe("quest actions", () => {
  it("shows the three pending groups, current stats and the outstanding quest prerequisites", () => {
    const view = questView(
      parseAccount({
        format: "GOOD",
        characters: [{ key: "Beidou", level: 20 }, { key: "Illuga" }, { key: "Linnea" }],
        gi_characters: { Linnea: { friendship: 2 } },
        gi_collections: { quests: { finished: [10008, 76138] } },
      }),
    )
    if (!view) throw new Error("missing quest list")
    const items = questItems(view, { kind: "character", city: "all", status: "all", query: "" })
    const html = renderToStaticMarkup(<CharacterSections items={items} expand={false} />)
    const c = text.questPage.character
    for (const label of [
      c.eligible,
      c.missing,
      c.insufficient,
      c.level("20/70"),
      c.friendship("2/3"),
      c.owned,
      c.notOwned,
      c.triggers[76076],
    ]) {
      expect(html).toContain(label)
    }
    expect(html).toContain(text.questPage.prerequisites)
    expect(html).toContain("0/1")
    expect(html).not.toContain(c.unknown)
    expect(html).toContain(text.questPage.status.unavailable)
    expect(html).toContain(text.questPage.status.done)
    const completed = view.rows.find(r => r.info.quests[0] === 10008)
    if (!completed) throw new Error("missing completed quest")
    expect(html).not.toContain(completed.info.title)
    const expanded = renderToStaticMarkup(<CharacterSections items={items} expand />)
    expect(expanded).toContain(completed.info.title)
    expect(renderToStaticMarkup(<QuestLine row={completed} />)).not.toContain(c.notOwned)
  })

  it("labels a future event and describes the local opening time", () => {
    const opensAt = Date.parse("2026-12-31T10:00:00+08:00")
    const html = renderToStaticMarkup(<QuestLine row={{ ...row, status: "upcoming", opensAt }} />)
    expect(html).toContain(text.questPage.status.upcoming)
    expect(html).toContain(formatDateTime(opensAt))
  })

  it("offers a guide for a standalone quest with no prerequisites", () => {
    const html = renderToStaticMarkup(<QuestLine row={row} />)
    expect(html).toContain(text.collection.searchVideo(row.info.title))
    expect(html).toContain(text.collection.notes.add(row.info.title))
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

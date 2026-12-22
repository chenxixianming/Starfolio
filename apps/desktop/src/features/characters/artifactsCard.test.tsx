// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { Artifact, SlotKey } from "@/domain/good"
import { text } from "@/i18n"
import { ArtifactBonuses } from "./ArtifactBonuses"
import { ArtifactsCard } from "./ArtifactsCard"

const piece = (slotKey: SlotKey, rarity: number): Artifact => ({
  setKey: "FakeSet",
  slotKey,
  level: 20,
  rarity,
  mainStatKey: "hp",
  location: "FakeHero",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
})

describe("ArtifactsCard", () => {
  it("boxes each piece's icon in the colors of its rarity", () => {
    const html = renderToStaticMarkup(
      <ArtifactsCard marks={undefined} artifacts={[piece("flower", 5), piece("plume", 4)]} />,
    )
    expect(html).toContain("from-(--rarity-5-from)")
    expect(html).toContain("from-(--rarity-4-from)")
  })
})

describe("ArtifactBonuses", () => {
  it("labels the flat and percentage rows separately and shows the source amounts and totals", () => {
    const html = renderToStaticMarkup(
      <ArtifactBonuses
        artifacts={[
          { ...piece("plume", 5), mainStatKey: "atk", substats: [{ key: "atk_", value: 5.8 }] },
          { ...piece("sands", 5), mainStatKey: "atk_", substats: [{ key: "atk", value: 19 }] },
        ]}
      />,
    )
    const cells = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    expect(cells).toContain(`${text.game.stats.atk} 311 19 +330`)
    expect(cells).toContain(`${text.game.stats.atk}% 46.6% 5.8% +52.4%`)
  })

  it("distinguishes no equipment from a piece with an unknown main stat", () => {
    const empty = renderToStaticMarkup(<ArtifactBonuses artifacts={[]} />)
    expect(empty).toContain(text.characters.noArtifacts)
    expect(empty).not.toContain("<table")
    const partial = renderToStaticMarkup(<ArtifactBonuses artifacts={[piece("flower", 0)]} />)
    expect(partial).toContain(text.characterDetail.bonusesPartial)
    expect(partial).not.toContain(text.characters.noArtifacts)
  })
})

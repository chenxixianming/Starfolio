// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Game } from "./agdItems.ts"
import { VARIANTS } from "./questRules.ts"
import { list, num, str } from "./tables.ts"

/** GOOD keys. One character suffices unless the quest needs all of them. */
export type CharacterRequirement = {
  keys: string[]
  level?: number
  friendship?: number
  all?: boolean
}

export const TEA_GUIDE = 76218

/** Additional prerequisites from the systems that offer character-specific quests. */
export async function characterQuests(g: Game, characters: Map<string, number>) {
  const [topics, pages, invitations] = await Promise.all([
    g.table("AvatarEnhanceTopicExcelConfigData.json"),
    g.table("NaturalistHandBookExcelConfigData.json"),
    g.table("MarionetteTeaTimeQuestExcelConfigData.json"),
  ])
  if (topics.length < 19 || pages.length < 3 || invitations.length < 31)
    throw new Error("incomplete character quest tables")
  const keys = new Map([...characters].map(([key, id]) => [id, key]))
  const requires = (...avatars: number[]): CharacterRequirement => ({
    keys: avatars.map(id => {
      const key = keys.get(id)
      if (!key) throw new Error(`unknown character ${id} in quest requirements`)
      return key
    }),
  })
  const rules = new Map<number, { character: CharacterRequirement; after: number[] }>()
  function add(id: number, character: CharacterRequirement, ...after: number[]) {
    if (rules.has(id)) throw new Error(`duplicate character rule for quest ${id}`)
    rules.set(id, { character, after })
  }
  function followUp(id: number, previous: number) {
    const rule = rules.get(previous)
    if (!rule) throw new Error(`missing character rule for quest ${previous}`)
    add(id, rule.character, previous)
  }

  // AvatarEnhanceOverall's two guides. Neither guide needs a particular character.
  const guides = new Map([
    ["Hexenzirkel", 70690],
    ["Aquarium", 74691],
  ])
  for (const row of topics) {
    const guide = guides.get(str(row, "GHAIHBIFMPG"))
    if (!guide) throw new Error(`unknown enhancement guide for ${row.questId}`)
    const id = Math.floor(num(row, "questId") / 100)
    const level = num(row, "OJCKEJLDJPP")
    add(id, { ...requires(num(row, "avatarId")), level }, guide)
  }
  followUp(70066, 10003) // Fischl's epilogue

  // Each field trip requires the previous lesson. The first page gives the
  // Archon Quest instead. Each lesson in turn requires its four field trips.
  let previous: number | undefined
  for (const row of pages.toSorted((a, b) => num(a, "fetterLevel") - num(b, "fetterLevel"))) {
    const character = { ...requires(num(row, "avatarId")), friendship: num(row, "fetterLevel") }
    const before = previous ?? num(row, "LKBOMFCGBCI")
    const trips = list(row.OGDLDMHGKFG, "handbook field trips").map(trip =>
      Math.floor(num(trip, "questId") / 100),
    )
    if (!trips.length) throw new Error("missing handbook field trips")
    for (const id of trips) add(id, character, before)
    previous = Math.floor(num(row, "EMCEDMFFCNI") / 100)
    add(previous, character, ...trips)
  }
  followUp(76193, 76192) // Special Investigation: Melusine?

  // avatarId here is the guest's NPC ID. Only the host must be owned.
  // The festival is recommended for the guide, required only for specific guests.
  const host = requires(10000133)
  add(TEA_GUIDE, host)
  const teaIds = new Map(
    invitations.map(row => [num(row, "IDLNBPPGIOE"), num(row, "parentQuestId")]),
  )
  const variants = new Set([...VARIANTS.values()].flat())
  for (const row of invitations) {
    const id = num(row, "parentQuestId")
    if (variants.has(id)) continue
    // FmtQuestRelate gives each repeat's first invitation, including 74254
    // for all three versions of the Narzissenkreuz reunion.
    const after = row.NGLPMDCNFMO ? [] : [TEA_GUIDE]
    if (row.CALCHDGEBHK) after.push(Math.floor(num(row, "CALCHDGEBHK") / 100))
    if (Array.isArray(row.NGFPHJNFLKI)) {
      for (const key of row.NGFPHJNFLKI) {
        const prior = teaIds.get(key)
        if (!prior) throw new Error(`unknown previous invitation for ${id}`)
        after.push(prior)
      }
    }
    add(id, host, ...after)
  }

  // Character interactions outside the three quest tables.
  add(71163, { ...requires(10000126), friendship: 6 }) // Zibai
  add(76069, requires(10000128)) // Varka
  add(76076, requires(10000120, 10000127)) // Flins or Illuga
  add(76087, requires(10000120), 76651)

  // IntelligenceShop and IntelligenceConst. Each specialist's own commission
  // follows the four shared ones. The final quest needs both specialists.
  const nefer = 10000122
  const jahoda = 10000124
  const shared = [76042, 76043, 76044, 76114]
  for (const id of shared) add(id, requires(nefer, jahoda))
  add(76115, requires(nefer, jahoda), ...shared)
  add(76077, requires(nefer), ...shared)
  add(76117, requires(jahoda), ...shared)
  for (const id of [76138, 76139]) add(id, requires(nefer))
  for (const id of [76126, 76153]) add(id, requires(jahoda))
  add(76129, { ...requires(nefer, jahoda), all: true }, 76077, 76117)
  return rules
}

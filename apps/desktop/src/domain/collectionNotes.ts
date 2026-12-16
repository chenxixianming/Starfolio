// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import type { QuestInfo } from "./quests"

// Titles can repeat, change between game versions, or be translated. Hangouts
// use chapter IDs while ordinary quests use the first main quest of the entry.
export function questNoteKey(info: QuestInfo) {
  return info.hangout !== undefined ? `hangout:${info.hangout}` : `quest:${info.quests[0]}`
}

export const achievementNoteKey = (id: number) => `achievement:${id}`

export type NoteFilters = {
  notes?: ReadonlyMap<string, string>
  onlyNoted?: boolean
}

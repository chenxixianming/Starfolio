// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { QuestFilters, QuestStatus } from "@/domain/quests"
import type { Sort } from "@/lib/sortRows"

export type QuestSortKey = "name" | "city" | "progress" | "status"

/** How the quests page is filtered, kept while other pages show. */
type QuestListState = Omit<QuestFilters, "notes" | "city" | "status"> & {
  city: readonly string[]
  status: readonly QuestStatus[]
  onlyNoted: boolean
  setOnlyNoted: (value: boolean) => void
  sort: Sort<QuestSortKey>
  setKind: (kind: QuestFilters["kind"]) => void
  setPendingGroup: (group: QuestFilters["pendingGroup"]) => void
  setCity: (city: string[]) => void
  setStatus: (status: QuestStatus[]) => void
  setQuery: (query: string) => void
  setSort: (sort: Sort<QuestSortKey>) => void
  /** The series shown open, by their items' keys. */
  open: ReadonlySet<string>
  toggle: (key: string) => void
  /** Puts the filters and search back; the sort and the open series stay. */
  reset: () => void
}

export const useQuestListStore = create<QuestListState>(set => ({
  kind: "all",
  city: [],
  status: [],
  query: "",
  onlyNoted: false,
  setOnlyNoted: onlyNoted => set({ onlyNoted }),
  sort: null,
  setKind: kind => set({ kind, pendingGroup: undefined }),
  setPendingGroup: pendingGroup => set({ pendingGroup }),
  setCity: city => set({ city }),
  setStatus: status => set({ status, pendingGroup: undefined }),
  setQuery: query => set({ query }),
  setSort: sort => set({ sort }),
  open: new Set(),
  toggle: key =>
    set(({ open }) => {
      const next = new Set(open)
      if (!next.delete(key)) next.add(key)
      return { open: next }
    }),
  reset: () =>
    set({
      kind: "all",
      pendingGroup: undefined,
      city: [],
      status: [],
      query: "",
      onlyNoted: false,
    }),
}))

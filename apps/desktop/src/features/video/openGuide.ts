// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { openVideoSearch } from "@/lib/backend"
import { receiver } from "@/lib/platform"
import { useVideoStore } from "@/stores/videoStore"

/**
 * The shared entry for collection shortcuts. Windows opens the local Guides
 * page; the receiver keeps the old external search.
 */
export async function openGuideSearch(keyword: string): Promise<void> {
  if (receiver) return openVideoSearch(keyword)
  useVideoStore.getState().openFromCollection(keyword)
  // Imported lazily so pages that only reference the shortcut do not touch
  // the hash router at module load (some unit tests have no window).
  const { navigate } = await import("@/lib/route")
  navigate("video")
}

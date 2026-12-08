// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { openVideoSearch } from "@/lib/backend"
import { receiver } from "@/lib/platform"

export async function openGuideSearch(keyword: string) {
  if (receiver) return openVideoSearch(keyword)
  const [{ navigate }, { useVideoStore }] = await Promise.all([
    import("@/lib/route"),
    import("@/stores/videoStore"),
  ])
  useVideoStore.setState({ pending: keyword, origin: location.hash })
  navigate("video")
}

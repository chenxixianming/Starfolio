// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { UnlistenFn } from "@tauri-apps/api/event"
import { useEffect, useRef } from "react"
import {
  listenVideoError,
  listenVideoEscape,
  listenVideoHistory,
  listenVideoPlayback,
  listenVideoStatus,
  videoErrorCode,
  videoLeave,
  videoStatus,
} from "@/lib/backend/video"
import { receiver } from "@/lib/platform"
import { usePage } from "@/lib/route"
import { useMiniStore } from "@/stores/miniStore"
import { useVideoStore } from "@/stores/videoStore"

/**
 * One coordinator above AppShell/MiniShell. It keeps the event subscriptions,
 * the status snapshot on mount, and the route-leave pause; the page itself
 * only measures its slot and renders local controls.
 */
export function VideoSession() {
  const page = usePage()
  const mini = useMiniStore(state => state.mini)
  const previousPage = useRef(page)

  useEffect(() => {
    if (receiver) return
    let alive = true
    const unlisten: UnlistenFn[] = []

    const start = async () => {
      const store = useVideoStore.getState()
      try {
        store.setStatus(await videoStatus())
      } catch (error) {
        store.setError(videoErrorCode(error))
      }
      try {
        const listeners = await Promise.all([
          listenVideoStatus(status => useVideoStore.getState().setStatus(status)),
          listenVideoPlayback(playback => useVideoStore.getState().setPlayback(playback)),
          listenVideoHistory(() => void useVideoStore.getState().loadHistory()),
          listenVideoError(code => useVideoStore.getState().setError(code)),
          listenVideoEscape(() => useVideoStore.getState().setFullscreen(false)),
        ])
        if (alive) unlisten.push(...listeners)
        else for (const stop of listeners) stop()
      } catch {
        useVideoStore.getState().setError("generic")
      }
    }
    void start()

    return () => {
      alive = false
      for (const stop of unlisten) stop()
    }
  }, [])

  useEffect(() => {
    if (receiver) return
    if (previousPage.current === "video" && page !== "video") {
      const status = useVideoStore.getState().status
      if (status) void videoLeave(status.generation, "route")
    }
    previousPage.current = page
  }, [page])

  useEffect(() => {
    if (mini) useVideoStore.getState().setFullscreen(false)
  }, [mini])

  useEffect(() => {
    if (receiver) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") useVideoStore.getState().setFullscreen(false)
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])

  return null
}

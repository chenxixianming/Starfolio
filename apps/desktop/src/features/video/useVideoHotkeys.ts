// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { listen } from "@tauri-apps/api/event"
import { useEffect } from "react"
import { setVideoHotkeys, setVideoHotkeysActive } from "@/lib/backend/video"
import { receiver } from "@/lib/platform"
import type { PageKey } from "@/lib/route"
import { isVideoKeyAction, type VideoKeyAction, videoKeysActive } from "@/lib/videoKeys"
import { useCaptureStore } from "@/stores/captureStore"
import { useVideoKeysStore } from "@/stores/videoKeyStore"
import { control, play, useVideoStore } from "@/stores/videoStore"

/** The dot by the account is green exactly while the game's capture is connected. */
function gameConnected() {
  return useCaptureStore.getState().status?.phase === "connected"
}

/** Recheck the video state when the helper's command arrives. */
function act(action: VideoKeyAction) {
  const s = useVideoStore.getState()
  if (
    !gameConnected() ||
    !useVideoKeysStore.getState().enabled ||
    s.screen !== "watch" ||
    !s.media ||
    s.error
  )
    return
  if (action === "toggle") {
    control("play")
    return
  }
  if (action === "backward") {
    control("skip", -5)
    return
  }
  if (action === "forward") {
    control("skip", 15)
    return
  }
  const media = s.media
  const next = media.parts.find(part => part.page === media.page + 1)
  if (next) play(media.bvid, next.page)
}

/**
 * Only the sync helper can check that the game has focus. Leave key events
 * delivered to Starfolio itself alone, including in the guide search field.
 */
export function useVideoHotkeys(page: PageKey) {
  const connected = useCaptureStore(s => s.status?.phase === "connected")

  useEffect(() => {
    if (receiver) return
    const sync = () => {
      const { keys, enabled } = useVideoKeysStore.getState()
      void setVideoHotkeys(keys, enabled).catch(() => {})
    }
    sync()
    return useVideoKeysStore.subscribe(sync)
  }, [])

  useEffect(() => {
    if (receiver) return
    let last: boolean | undefined
    const update = () => {
      const s = useVideoStore.getState()
      const active = videoKeysActive({
        connected,
        guidePage: page === "video",
        watching: s.screen === "watch",
        loaded: !!s.media,
        error: s.error,
        hidden: document.hidden,
      })
      if (active === last) return
      last = active
      void setVideoHotkeysActive(active).catch(() => {})
    }
    update()
    const off = useVideoStore.subscribe(update)
    document.addEventListener("visibilitychange", update)
    return () => {
      off()
      document.removeEventListener("visibilitychange", update)
      void setVideoHotkeysActive(false).catch(() => {})
    }
  }, [connected, page])

  useEffect(() => {
    if (receiver || !connected || page !== "video") return
    const off = listen<string>("video-hotkey", event => {
      if (isVideoKeyAction(event.payload)) act(event.payload)
    })
    return () => {
      void off.then(unlisten => unlisten())
    }
  }, [connected, page])
}

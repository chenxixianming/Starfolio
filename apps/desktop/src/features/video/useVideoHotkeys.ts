// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { listen } from "@tauri-apps/api/event"
import { useEffect } from "react"
import { setVideoHotkeys, setVideoHotkeysActive } from "@/lib/backend/video"
import { receiver } from "@/lib/platform"
import type { PageKey } from "@/lib/route"
import {
  actionForVk,
  isVideoKeyAction,
  type VideoKeyAction,
  videoKeysActive,
  vkFromEvent,
} from "@/lib/videoKeys"
import { useCaptureStore } from "@/stores/captureStore"
import { useVideoKeysStore } from "@/stores/videoKeyStore"
import { control, play, useVideoStore } from "@/stores/videoStore"

/** The dot by the account is green exactly while the game's capture is connected. */
function gameConnected() {
  return useCaptureStore.getState().status?.phase === "connected"
}

/** The one place a keypress changes video state; false when it applies to no video. */
function act(action: VideoKeyAction) {
  const s = useVideoStore.getState()
  if (
    !gameConnected() ||
    !useVideoKeysStore.getState().enabled ||
    s.screen !== "watch" ||
    !s.media ||
    s.error
  )
    return false
  if (action === "toggle") {
    control("play")
    return true
  }
  if (action === "backward") {
    control("skip", -5)
    return true
  }
  if (action === "forward") {
    control("skip", 15)
    return true
  }
  const media = s.media
  const next = media.parts.find(part => part.page === media.page + 1)
  if (!next) return false
  play(media.bvid, next.page)
  return true
}

/**
 * Keeps the elevated sync helper's hook bindings and active flag in step with
 * the page, listens for its commands, and handles the same keys in the page as
 * a fallback when the hook cannot be installed.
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

  useEffect(() => {
    if (receiver || !connected || page !== "video") return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      const vk = vkFromEvent(event)
      if (vk === null) return
      const { keys, enabled } = useVideoKeysStore.getState()
      if (!enabled) return
      const action = actionForVk(keys, vk)
      if (!action || !act(action)) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [connected, page])
}

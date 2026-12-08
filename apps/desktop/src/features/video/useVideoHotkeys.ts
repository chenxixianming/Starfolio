// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { listen } from "@tauri-apps/api/event"
import { useEffect } from "react"
import { setVideoHotkeys, setVideoHotkeysActive } from "@/lib/backend/video"
import { receiver } from "@/lib/platform"
import type { PageKey } from "@/lib/route"
import { actionForVk, isVideoKeyAction, type VideoKeyAction, vkFromEvent } from "@/lib/videoKeys"
import { useVideoKeysStore } from "@/stores/videoKeyStore"
import { control, play, useVideoStore } from "@/stores/videoStore"

/** The one place a keypress changes video state, whether it came from the hook or the page. */
function act(action: VideoKeyAction) {
  const s = useVideoStore.getState()
  if (!useVideoKeysStore.getState().enabled || s.screen !== "watch" || !s.media || s.error) return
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
 * Keeps the Rust hook's bindings and active flag in step with the page, listens
 * for its commands, and handles the same keys in the page as a fallback when
 * the hook cannot be installed.
 */
export function useVideoHotkeys(page: PageKey) {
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
      const active =
        page === "video" && s.screen === "watch" && !!s.media && !s.error && !document.hidden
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
  }, [page])

  useEffect(() => {
    if (receiver || page !== "video") return
    const off = listen<string>("video-hotkey", event => {
      if (isVideoKeyAction(event.payload)) act(event.payload)
    })
    return () => {
      void off.then(unlisten => unlisten())
    }
  }, [page])

  useEffect(() => {
    if (receiver || page !== "video") return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      const vk = vkFromEvent(event)
      if (vk === null) return
      const { keys, enabled } = useVideoKeysStore.getState()
      if (!enabled) return
      const action = actionForVk(keys, vk)
      if (!action) return
      event.preventDefault()
      event.stopPropagation()
      act(action)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [page])
}

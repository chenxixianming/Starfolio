// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { listen } from "@tauri-apps/api/event"
import { useEffect, useLayoutEffect, useRef } from "react"
import { videoText as t } from "@/i18n/zh/video"
import { send } from "@/lib/backend/video"
import { receiver } from "@/lib/platform"
import { usePage } from "@/lib/route"
import { useMiniStore } from "@/stores/miniStore"
import { back, enter, leave, patch, play, tick, useVideoStore } from "@/stores/videoStore"
import { useVideoHotkeys } from "./useVideoHotkeys"

// The coordinator is outside both shells. A layout switch must not navigate the WebView.
export function VideoSession() {
  const page = usePage()
  useVideoHotkeys(page)
  useLayoutEffect(
    () =>
      useMiniStore.subscribe((now, old) => {
        if (now.mini !== old.mini) patch({ drawer: false })
      }),
    [],
  )
  useEffect(() => {
    if (receiver || page !== "video") return
    enter()
    const timer = setInterval(() => void tick(), 650)
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        (useVideoStore.getState().fullscreen || useVideoStore.getState().drawer)
      )
        back()
    }
    window.addEventListener("keydown", onKey)
    const off = listen<string>("guide-open", e => {
      if (useVideoStore.getState().screen === "web") play(e.payload)
    })
    return () => {
      clearInterval(timer)
      window.removeEventListener("keydown", onKey)
      void off.then(f => f())
      leave()
    }
  }, [page])
  return null
}

export function SiteSlot() {
  const ref = useRef<HTMLDivElement>(null)
  const page = usePage()
  const generation = useVideoStore(s => s.generation)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || page !== "video") return
    let running = true,
      last = "",
      frame = 0
    const measure = () => {
      if (!running || generation !== useVideoStore.getState().generation) return
      const box = node.getBoundingClientRect()
      const x = Math.max(0, Math.round(box.left)),
        y = Math.max(0, Math.round(box.top))
      const w = Math.min(innerWidth, Math.round(box.right)) - x,
        h = Math.min(innerHeight, Math.round(box.bottom)) - y
      const blocked =
        document.hidden ||
        document.querySelector(
          '[role="dialog"][aria-modal="true"], dialog[open], [data-overlay-container] [role="alertdialog"]',
        )
      const key = blocked || w < 2 || h < 2 ? "hide" : [x, y, w, h].join("/")
      if (key === last) return
      last = key
      void send(key === "hide" ? { op: "hide" } : { op: "bounds", x, y, w, h }).catch(() => {
        if (running) patch({ error: t.host })
      })
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const restore = () => {
      last = ""
      schedule()
    }
    const observe = new ResizeObserver(schedule)
    observe.observe(node)
    const modals = new MutationObserver(schedule)
    modals.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-modal", "open"],
    })
    const off = listen("guide-reflow", restore)
    window.addEventListener("resize", schedule)
    document.addEventListener("visibilitychange", restore)
    window.addEventListener("scroll", schedule, true)
    const settled = setTimeout(restore, 480)
    schedule()
    return () => {
      running = false
      clearTimeout(settled)
      cancelAnimationFrame(frame)
      observe.disconnect()
      modals.disconnect()
      void off.then(f => f())
      window.removeEventListener("resize", schedule)
      document.removeEventListener("visibilitychange", restore)
      window.removeEventListener("scroll", schedule, true)
      void send({ op: "hide" }).catch(() => {})
    }
  }, [generation, page])
  return <div className="h-full w-full" ref={ref} />
}

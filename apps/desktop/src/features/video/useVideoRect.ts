// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { type RefObject, useCallback, useLayoutEffect, useRef } from "react"
import { videoLayout } from "@/lib/backend/video"
import { useVideoStore } from "@/stores/videoStore"

/**
 * Reports the measured rectangle of a DOM slot to the native child. The
 * child is above the page, so every layout path (resize, scroll, page change,
 * DPI change) has to go through here; CSS z-index cannot cover it.
 */
// A page reload must not restart below the Rust side's remembered revision.
let nextRevision = Date.now()

export function useVideoRect(ref: RefObject<HTMLElement | null>, active: boolean) {
  const last = useRef("")
  const frame = useRef(0)
  const generation = useVideoStore(state => state.status?.generation ?? 0)
  const latest = useRef({ generation, active })

  const send = useCallback(() => {
    const element = ref.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    const left = Math.max(0, rect.left)
    const top = Math.max(0, rect.top)
    const right = Math.min(innerWidth, rect.right)
    const bottom = Math.min(innerHeight, rect.bottom)
    const visible =
      latest.current.active &&
      !document.hidden &&
      right - left >= 1 &&
      bottom - top >= 1 &&
      rect.bottom > 0 &&
      rect.right > 0
    const key = `${visible}:${Math.round(left)}:${Math.round(top)}:${Math.round(
      right - left,
    )}:${Math.round(bottom - top)}:${latest.current.generation}`
    if (key === last.current) return
    last.current = key
    nextRevision += 1
    void videoLayout({
      generation: latest.current.generation,
      revision: nextRevision,
      visible,
      rect: visible ? { x: left, y: top, width: right - left, height: bottom - top } : null,
    }).catch(() => {
      // A stale generation or a closing child is expected during transitions.
    })
  }, [ref])

  useLayoutEffect(() => {
    latest.current = { generation, active }
    if (active) send()
  }, [generation, active, send])
  // Follow the 420 ms page transition and any short layout animation; the
  // observer alone only sees the final size.
  useLayoutEffect(() => {
    if (!active) return
    let frame = 0
    const started = performance.now()
    const tick = () => {
      send()
      if (performance.now() - started < 600) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [active, send])

  // biome-ignore lint/correctness/useExhaustiveDependencies: ref.current is the slot for this mount; re-observing would restart on every render
  useLayoutEffect(() => {
    const schedule = () => {
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(send)
    }
    schedule()
    const element = ref.current
    const observer = new ResizeObserver(schedule)
    if (element) observer.observe(element)
    addEventListener("resize", schedule)
    addEventListener("scroll", schedule, true)
    const viewport = window.visualViewport
    viewport?.addEventListener("resize", schedule)
    viewport?.addEventListener("scroll", schedule)
    return () => {
      cancelAnimationFrame(frame.current)
      observer.disconnect()
      removeEventListener("resize", schedule)
      removeEventListener("scroll", schedule, true)
      viewport?.removeEventListener("resize", schedule)
      viewport?.removeEventListener("scroll", schedule)
    }
  }, [send])

  // A remount (normal/mini, or leaving the page) hides the child; the next
  // slot shows it again at its own measured rectangle without reloading.
  useLayoutEffect(() => {
    return () => {
      const { generation } = latest.current
      nextRevision += 1
      void videoLayout({
        generation,
        revision: nextRevision,
        visible: false,
        rect: null,
      }).catch(() => {})
    }
  }, [])
}

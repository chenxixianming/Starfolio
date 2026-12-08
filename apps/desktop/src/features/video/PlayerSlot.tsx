// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useRef } from "react"
import { cn } from "@/lib/cn"
import { usePage } from "@/lib/route"
import { useVideoRect } from "./useVideoRect"

type Props = {
  /** False while the page is not the current one. */
  active?: boolean
  className?: string
}

/**
 * The measured hole the native Bilibili child covers. Keep every local
 * control outside it: a native child paints over React regardless of z-index.
 */
export function PlayerSlot({ active = true, className }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const page = usePage()
  useVideoRect(ref, active && page === "video")
  return (
    <div ref={ref} className={cn("relative min-h-0 min-w-0 overflow-hidden bg-black", className)} />
  )
}

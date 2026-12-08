// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { GripHorizontal, Maximize2 } from "lucide-react"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useMiniStore } from "@/stores/miniStore"

/**
 * The drag and restore pair every mini layout shows at its bottom right.
 * The group is translucent so it can float over a page without hiding it.
 */
export function MiniControls({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-center gap-0.5 rounded-[7px] bg-surface/70 p-0.5 text-muted shadow-sm backdrop-blur-sm",
        className,
      )}
    >
      <button
        type="button"
        data-tauri-drag-region=""
        title={text.settings.dragWindow}
        aria-label={text.settings.dragWindow}
        className="flex size-6 cursor-move items-center justify-center rounded-[5px] hover:bg-default/60 hover:text-foreground"
      >
        <GripHorizontal size={14} aria-hidden className="pointer-events-none" />
      </button>
      <button
        type="button"
        onClick={() => void useMiniStore.getState().setMini(false)}
        title={text.settings.restoreWindow}
        aria-label={text.settings.restoreWindow}
        className="flex size-6 cursor-pointer items-center justify-center rounded-[5px] hover:bg-default/60 hover:text-foreground"
      >
        <Maximize2 size={14} aria-hidden />
      </button>
    </span>
  )
}

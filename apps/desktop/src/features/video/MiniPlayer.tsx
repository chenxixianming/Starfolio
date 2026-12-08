// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ArrowLeft, Maximize2 } from "lucide-react"
import { videoText } from "@/i18n/zh/video"
import { videoErrorCode } from "@/lib/backend/video"
import { useMiniStore } from "@/stores/miniStore"
import { useVideoStore } from "@/stores/videoStore"
import { PlayerSlot } from "./PlayerSlot"
import { VideoControls } from "./VideoControls"

/** 640x360 picture plus the 640x40 local control bar of the mini window. */
export function MiniPlayer() {
  const status = useVideoStore(state => state.status)
  const open = useVideoStore(state => state.open)
  const back = useVideoStore(state => state.back)
  const setError = useVideoStore(state => state.setError)
  const setMini = useMiniStore(state => state.setMini)
  const playback = status?.playback ?? null
  const current = status?.current ?? null
  const parts = status?.parts ?? []
  const generation = status?.generation ?? 0

  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-background">
      <div className="flex h-10 w-full flex-none items-center gap-0.5 border-border border-b bg-surface px-1">
        <button
          type="button"
          title={videoText.back}
          aria-label={videoText.back}
          onClick={() => void back()}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <ArrowLeft size={15} aria-hidden />
        </button>
        <VideoControls playback={playback} generation={generation} compact />
        {parts.length > 1 && (
          <select
            value={current?.part ?? 1}
            aria-label={videoText.controls.parts}
            title={videoText.controls.parts}
            onChange={event => {
              if (!current) return
              void open(current.bvid, Number(event.target.value)).catch((error: unknown) => {
                setError(videoErrorCode(error))
              })
            }}
            className="h-7 max-w-20 cursor-pointer rounded-[6px] border border-border bg-surface px-1 text-[11px] text-muted"
          >
            {parts.map(part => (
              <option key={part.page} value={part.page}>
                {videoText.part(part.page)}
              </option>
            ))}
          </select>
        )}
        <span data-tauri-drag-region="" aria-hidden className="min-w-2 flex-1 self-stretch" />
        <button
          type="button"
          title={videoText.controls.restore}
          aria-label={videoText.controls.restore}
          onClick={() => void setMini(false)}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <Maximize2 size={14} aria-hidden />
        </button>
      </div>
      <PlayerSlot active className="h-[360px] w-full flex-none" />
    </div>
  )
}

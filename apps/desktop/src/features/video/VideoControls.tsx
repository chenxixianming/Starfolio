// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react"
import { videoText } from "@/i18n/zh/video"
import { type VideoPlayback, videoControl, videoErrorCode } from "@/lib/backend/video"
import { cn } from "@/lib/cn"
import { useVideoStore } from "@/stores/videoStore"

type Props = {
  playback: VideoPlayback | null
  generation: number
  compact?: boolean
  fullscreen?: boolean
  /** Shown in mini mode, where the player covers the shell's restore button. */
  onRestore?: () => void
}

/** Local controls outside the native child; the site keeps its own player UI. */
export function VideoControls({
  playback,
  generation,
  compact = false,
  fullscreen = false,
  onRestore,
}: Props) {
  const setError = useVideoStore(state => state.setError)
  const setFullscreen = useVideoStore(state => state.setFullscreen)
  const muted = (playback?.volume ?? 1) === 0
  const rate = playback?.rate ?? 1

  const run = (action: Parameters<typeof videoControl>[1]) => {
    videoControl(generation, action).catch((error: unknown) => {
      setError(videoErrorCode(error))
    })
  }

  const button = cn(
    "flex flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-default/60 hover:text-foreground",
    compact ? "size-7" : "size-8",
  )

  return (
    <div className={cn("flex min-w-0 items-center gap-0.5", compact ? "h-9" : "gap-1")}>
      <button
        type="button"
        className={button}
        title={playback?.paused === false ? videoText.controls.pause : videoText.controls.play}
        aria-label={playback?.paused === false ? videoText.controls.pause : videoText.controls.play}
        onClick={() => run({ type: playback?.paused === false ? "pause" : "play" })}
      >
        {playback?.paused === false ? (
          <Pause size={compact ? 15 : 17} aria-hidden />
        ) : (
          <Play size={compact ? 15 : 17} aria-hidden />
        )}
      </button>
      <button
        type="button"
        className={button}
        title={videoText.controls.back10}
        aria-label={videoText.controls.back10}
        onClick={() => run({ type: "seekBy", seconds: -10 })}
      >
        <RotateCcw size={compact ? 14 : 16} aria-hidden />
      </button>
      <button
        type="button"
        className={button}
        title={videoText.controls.forward10}
        aria-label={videoText.controls.forward10}
        onClick={() => run({ type: "seekBy", seconds: 10 })}
      >
        <RotateCw size={compact ? 14 : 16} aria-hidden />
      </button>
      <select
        value={rate}
        onChange={event => run({ type: "rate", value: Number(event.target.value) })}
        title={videoText.controls.rate}
        aria-label={videoText.controls.rate}
        className={cn(
          "cursor-pointer rounded-[6px] border border-border bg-surface text-muted outline-none hover:text-foreground",
          compact ? "h-7 px-1 text-[11px]" : "h-8 px-1.5 text-[12px]",
        )}
      >
        {[0.75, 1, 1.25, 1.5, 2].map(value => (
          <option key={value} value={value}>
            {value}×
          </option>
        ))}
      </select>
      <button
        type="button"
        className={button}
        title={muted ? videoText.controls.unmute : videoText.controls.mute}
        aria-label={muted ? videoText.controls.unmute : videoText.controls.mute}
        onClick={() => run({ type: "volume", value: muted ? 1 : 0 })}
      >
        {muted ? (
          <VolumeX size={compact ? 14 : 16} aria-hidden />
        ) : (
          <Volume2 size={compact ? 14 : 16} aria-hidden />
        )}
      </button>
      {!compact && (
        <button
          type="button"
          className={button}
          title={fullscreen ? videoText.exitFullscreen : videoText.fullscreen}
          aria-label={fullscreen ? videoText.exitFullscreen : videoText.fullscreen}
          onClick={() => setFullscreen(!fullscreen)}
        >
          {fullscreen ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}
        </button>
      )}
      {onRestore && (
        <button
          type="button"
          className={button}
          title={videoText.controls.restore}
          aria-label={videoText.controls.restore}
          onClick={onRestore}
        >
          <Maximize2 size={compact ? 14 : 16} aria-hidden />
        </button>
      )}
    </div>
  )
}

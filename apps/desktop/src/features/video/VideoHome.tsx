// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Play } from "lucide-react"
import { useMemo } from "react"
import { videoText } from "@/i18n/zh/video"
import { cn } from "@/lib/cn"
import { useVideoStore } from "@/stores/videoStore"
import { formatClock, progressPercent } from "./format"
import { VideoSearchBox } from "./VideoSearchBox"

type Props = { compact?: boolean }

/** The local landing page: search, continue watching and recent history. */
export function VideoHome({ compact = false }: Props) {
  const history = useVideoStore(state => state.history)
  const query = useVideoStore(state => state.query)
  const busy = useVideoStore(state => state.busy)
  const search = useVideoStore(state => state.search)
  const open = useVideoStore(state => state.open)
  const status = useVideoStore(state => state.status)

  const unfinished = useMemo(() => {
    const seen = new Set<string>()
    return history.filter(row => {
      if (seen.has(row.bvid)) return false
      seen.add(row.bvid)
      return !row.completed
    })
  }, [history])

  return (
    <div className={cn("flex flex-col gap-4 overflow-auto", compact ? "p-2" : "p-4")}>
      <div
        className={cn(
          "rounded-[12px] border border-border bg-surface p-4",
          compact && "rounded-[8px] p-2",
        )}
      >
        <h2 className={cn("font-semibold text-foreground", compact ? "text-sm" : "text-lg")}>
          {videoText.title}
        </h2>
        <p className={cn("mt-0.5 text-muted", compact ? "text-[11px]" : "text-[12px]")}>
          {videoText.subtitle}
        </p>
        <div className="mt-3">
          <VideoSearchBox initial={query} busy={busy} compact={compact} onSearch={search} />
        </div>
        <p className={cn("mt-2 text-muted", compact ? "text-[10px]" : "text-[11px]")}>
          {videoText.localOnly}
        </p>
      </div>

      {unfinished.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-medium text-foreground text-sm">{videoText.continueWatching}</h3>
          <div
            className={cn(
              "grid gap-2",
              compact ? "grid-cols-1" : "grid-cols-[repeat(auto-fill,minmax(240px,1fr))]",
            )}
          >
            {unfinished.slice(0, compact ? 2 : 6).map(row => {
              const percent = progressPercent(row.positionMs, row.durationMs ?? row.positionMs + 1)
              return (
                <button
                  key={row.bvid}
                  type="button"
                  onClick={() => void open(row.bvid, row.pageNo)}
                  className="group flex cursor-pointer items-center gap-3 rounded-[10px] border border-border bg-surface p-2.5 text-left transition-colors hover:border-accent"
                >
                  <span className="flex size-10 flex-none items-center justify-center rounded-[8px] bg-(--accent-soft) text-(--accent-text)">
                    <Play size={16} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground">
                      {row.title || row.bvid}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      {videoText.part(row.pageNo)}
                      {row.partTitle ? ` · ${row.partTitle}` : ""}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-default">
                        <span
                          className="block h-full rounded-full bg-accent"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span className="tabular text-[10px] text-muted">
                        {formatClock(row.positionMs / 1000)}
                      </span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="font-medium text-foreground text-sm">
          {history.length > 0 ? videoText.recent : ""}
        </h3>
        {history.length === 0 ? (
          <div className="rounded-[10px] border border-border bg-surface p-4">
            <p className="text-sm text-foreground">{videoText.emptyHistory}</p>
            <p className="mt-1 text-[12px] text-muted">{videoText.emptyHistoryHint}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {history.slice(0, compact ? 3 : 8).map(row => (
              <button
                key={`${row.bvid}:${row.partKey}`}
                type="button"
                onClick={() => void open(row.bvid, row.pageNo)}
                className="flex cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-default/50"
              >
                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                  {row.title || row.bvid}
                </span>
                <span className="flex-none tabular text-[11px] text-muted">
                  {videoText.part(row.pageNo)}
                </span>
                <span className="flex-none tabular text-[11px] text-muted">
                  {row.completed ? videoText.completed : formatClock(row.positionMs / 1000)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {status && status.identity.state === "guest" && !compact && (
        <p className="text-[11px] text-muted">{videoText.sourceNote}</p>
      )}
    </div>
  )
}

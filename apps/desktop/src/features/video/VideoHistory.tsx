// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Play, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { videoText } from "@/i18n/zh/video"
import type { VideoHistoryRow } from "@/lib/backend/video"
import { cn } from "@/lib/cn"
import { formatDateTime } from "@/lib/format"
import { useVideoStore } from "@/stores/videoStore"
import { videoErrorText } from "./errorText"
import { formatClock } from "./format"

type Props = { compact?: boolean }

/** Local-only history, grouped by guide with its latest watched part on top. */
export function VideoHistory({ compact = false }: Props) {
  const history = useVideoStore(state => state.history)
  const loading = useVideoStore(state => state.historyLoading)
  const error = useVideoStore(state => state.historyError)
  const open = useVideoStore(state => state.open)
  const remove = useVideoStore(state => state.removeHistory)
  const removeGroup = useVideoStore(state => state.removeHistoryGroup)
  const clear = useVideoStore(state => state.clearHistory)
  const [confirming, setConfirming] = useState(false)

  const groups = useMemo(() => {
    const grouped = new Map<string, VideoHistoryRow[]>()
    for (const row of history) {
      const list = grouped.get(row.bvid)
      if (list) list.push(row)
      else grouped.set(row.bvid, [row])
    }
    return [...grouped.values()]
  }, [history])

  if (loading && history.length === 0) {
    return <p className="p-4 text-sm text-muted">{videoText.loading}</p>
  }
  if (error) {
    return <p className="p-4 text-sm text-(--err)">{videoErrorText(error)}</p>
  }
  if (history.length === 0) {
    return (
      <div className="flex flex-col items-start gap-1 p-4">
        <p className="text-sm text-foreground">{videoText.emptyHistory}</p>
        <p className="text-[12px] text-muted">{videoText.emptyHistoryHint}</p>
      </div>
    )
  }

  return (
    <div className={cn("flex min-h-0 flex-col", compact ? "gap-1" : "gap-3")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-muted">{videoText.localOnly}</p>
        {!compact &&
          (confirming ? (
            <div className="flex flex-none items-center gap-2">
              <span className="text-[12px] text-(--err)">{videoText.clearConfirm}</span>
              <button
                type="button"
                className="cursor-pointer rounded-[6px] bg-(--err) px-2 py-1 text-[12px] text-white"
                onClick={() => {
                  setConfirming(false)
                  void clear()
                }}
              >
                {videoText.confirmClear}
              </button>
              <button
                type="button"
                className="cursor-pointer rounded-[6px] border border-border px-2 py-1 text-[12px] text-muted"
                onClick={() => setConfirming(false)}
              >
                {videoText.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="flex-none cursor-pointer rounded-[6px] border border-border px-2 py-1 text-[12px] text-muted hover:text-foreground"
              onClick={() => setConfirming(true)}
            >
              {videoText.clearHistory}
            </button>
          ))}
      </div>
      <div className={cn("flex min-h-0 flex-col overflow-auto", compact ? "gap-1" : "gap-2")}>
        {groups.map(rows => {
          const latest = rows[0]
          if (!latest) return null
          return (
            <article
              key={latest.bvid}
              className="rounded-[10px] border border-border bg-surface p-2.5"
            >
              <div className="flex w-full items-start gap-3">
                <button
                  type="button"
                  onClick={() => void open(latest.bvid, latest.pageNo)}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                >
                  <span className="flex size-12 flex-none items-center justify-center rounded-[8px] bg-(--accent-soft) font-semibold text-(--accent-text)">
                    {Array.from(latest.title)[0] ?? "B"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {latest.title || latest.bvid}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {latest.author || videoText.official}
                      {latest.partTitle ? ` · ${latest.partTitle}` : ""}
                    </span>
                    <span className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                      <span className="tabular">
                        {latest.completed
                          ? videoText.completed
                          : videoText.progress(
                              formatClock(latest.positionMs / 1000),
                              latest.durationMs ? formatClock(latest.durationMs / 1000) : "—",
                            )}
                      </span>
                      <span className="tabular">{formatDateTime(latest.watchedAtMs)}</span>
                    </span>
                  </span>
                </button>
                <span className="flex flex-none items-center gap-1">
                  <Play size={14} aria-hidden className="text-(--accent-text)" />
                  <button
                    type="button"
                    aria-label={videoText.remove}
                    title={videoText.remove}
                    className="cursor-pointer rounded-[6px] p-1 text-muted hover:bg-default/60 hover:text-(--err)"
                    onClick={() => {
                      if (confirm(videoText.removeConfirm)) void remove(latest)
                    }}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </span>
              </div>
              {rows.length > 1 && (
                <div className="mt-2 flex flex-wrap items-center gap-1 border-border border-t pt-2">
                  {rows.map(row => (
                    <button
                      key={row.partKey}
                      type="button"
                      onClick={() => void open(row.bvid, row.pageNo)}
                      className="cursor-pointer rounded-[5px] bg-default/50 px-1.5 py-0.5 text-[11px] text-muted hover:text-foreground"
                    >
                      {videoText.part(row.pageNo)}
                      {row.completed ? ` · ${videoText.completed}` : ""}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(videoText.removeConfirm)) void removeGroup(rows)
                    }}
                    className="ml-auto cursor-pointer rounded-[5px] px-1.5 py-0.5 text-[11px] text-muted hover:text-(--err)"
                  >
                    {videoText.removeGuide}
                  </button>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}

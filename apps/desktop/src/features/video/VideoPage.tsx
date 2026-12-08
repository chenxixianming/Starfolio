// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  ArrowLeft,
  Clock3,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  RefreshCw,
  UserRound,
} from "lucide-react"
import { useEffect } from "react"
import { videoText } from "@/i18n/zh/video"
import { videoControl, videoErrorCode, videoLeave } from "@/lib/backend/video"
import { cn } from "@/lib/cn"
import { receiver } from "@/lib/platform"
import { usePage } from "@/lib/route"
import { useMiniStore } from "@/stores/miniStore"
import { useVideoStore } from "@/stores/videoStore"
import { videoErrorText } from "./errorText"
import { formatClock, progressPercent } from "./format"
import { MiniPlayer } from "./MiniPlayer"
import { PlayerSlot } from "./PlayerSlot"
import { VideoControls } from "./VideoControls"
import { VideoHistory } from "./VideoHistory"
import { VideoHome } from "./VideoHome"
import { VideoSearchBox } from "./VideoSearchBox"

/** The Guides page: local search, history and controls around the native child. */
export function VideoPage() {
  const page = usePage()
  const mini = useMiniStore(state => state.mini)
  const view = useVideoStore(state => state.view)
  const status = useVideoStore(state => state.status)
  const fullscreen = useVideoStore(state => state.fullscreen)
  const pending = useVideoStore(state => state.pendingSearch)
  const consumePending = useVideoStore(state => state.consumePending)
  const statusView = status?.view

  useEffect(() => {
    if (pending) void consumePending()
  }, [pending, consumePending])

  useEffect(() => {
    if (page !== "video") return
    if ((view === "home" || view === "history") && statusView === "watch") {
      const generation = useVideoStore.getState().status?.generation ?? 0
      void videoLeave(generation, "view")
    }
  }, [view, statusView, page])

  if (receiver) return null
  if (mini) return <MiniPage />
  if (fullscreen && view === "watch") return <FullscreenView />

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Header />
      <ErrorBanner />
      <div className="flex min-h-0 flex-1 flex-col">
        {view === "home" && <VideoHome />}
        {view === "results" && <ResultsView />}
        {view === "watch" && <WatchView />}
        {view === "history" && (
          <div className="min-h-0 flex-1 overflow-auto p-3">
            <VideoHistory />
          </div>
        )}
        {view === "login" && <LoginView />}
      </div>
    </div>
  )
}

function Header() {
  const view = useVideoStore(state => state.view)
  const status = useVideoStore(state => state.status)
  const query = useVideoStore(state => state.query)
  const busy = useVideoStore(state => state.busy)
  const search = useVideoStore(state => state.search)
  const back = useVideoStore(state => state.back)
  const showHistory = useVideoStore(state => state.showHistory)
  const login = useVideoStore(state => state.login)
  const logout = useVideoStore(state => state.logout)
  const identity = status?.identity

  return (
    <header className="flex h-12 flex-none items-center gap-2 border-border border-b bg-surface px-3">
      {view !== "home" && (
        <button
          type="button"
          onClick={() => void back()}
          title={videoText.back}
          aria-label={videoText.back}
          className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <ArrowLeft size={17} aria-hidden />
        </button>
      )}
      <span className="flex-none font-semibold text-sm">{videoText.title}</span>
      <div className="min-w-0 flex-1">
        <VideoSearchBox initial={query} busy={busy} onSearch={search} />
      </div>
      <button
        type="button"
        onClick={() => void showHistory()}
        title={videoText.history}
        aria-label={videoText.history}
        className={cn(
          "flex size-8 flex-none cursor-pointer items-center justify-center rounded-[6px] hover:bg-default/60 hover:text-foreground",
          view === "history" ? "text-foreground" : "text-muted",
        )}
      >
        <Clock3 size={17} aria-hidden />
      </button>
      {identity?.state === "signedIn" ? (
        <div className="flex flex-none items-center gap-1">
          <span className="flex items-center gap-1 rounded-[6px] bg-default/50 px-1.5 py-1 text-[12px] text-muted">
            <UserRound size={13} aria-hidden />
            <span className="max-w-28 truncate">
              {videoText.signedIn(identity.name ?? videoText.official)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            title={videoText.logout}
            aria-label={videoText.logout}
            className="flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
          >
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void login()}
          title={videoText.login}
          className="flex h-8 flex-none cursor-pointer items-center gap-1 rounded-[6px] border border-border px-2 text-[12px] text-muted hover:text-foreground"
        >
          <LogIn size={14} aria-hidden />
          {videoText.login}
        </button>
      )}
    </header>
  )
}

function ErrorBanner() {
  const error = useVideoStore(state => state.error)
  const retry = useVideoStore(state => state.retry)
  const setError = useVideoStore(state => state.setError)
  if (!error) return null
  return (
    <div className="flex flex-none items-center gap-2 border-(--err)/30 border-b bg-(--err)/10 px-3 py-1.5 text-[12px] text-(--err)">
      <span className="min-w-0 flex-1 truncate">{videoErrorText(error)}</span>
      <button
        type="button"
        onClick={() => void retry()}
        className="flex flex-none cursor-pointer items-center gap-1 rounded-[5px] px-1.5 py-0.5 hover:bg-(--err)/10"
      >
        <RefreshCw size={12} aria-hidden />
        {videoText.retry}
      </button>
      <button
        type="button"
        onClick={() => setError(null)}
        className="flex-none cursor-pointer rounded-[5px] px-1.5 py-0.5 hover:bg-(--err)/10"
      >
        {videoText.cancel}
      </button>
    </div>
  )
}

function ResultsView() {
  const query = useVideoStore(state => state.query)
  const error = useVideoStore(state => state.error)
  const failed = error === "SEARCH_UNAVAILABLE" || error === "HOST_UNSUPPORTED"
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-8 flex-none items-center gap-2 border-border border-b px-3 text-[11px] text-muted">
        <span className="min-w-0 flex-1 truncate">{videoText.resultsFor(query)}</span>
        <span className="hidden flex-none sm:inline">{videoText.sourceNote}</span>
      </div>
      <PlayerSlot active={!failed} className="min-h-0 flex-1" />
    </div>
  )
}

function WatchView() {
  const status = useVideoStore(state => state.status)
  const open = useVideoStore(state => state.open)
  const setError = useVideoStore(state => state.setError)
  const current = status?.current
  const playback = status?.playback ?? null
  const generation = status?.generation ?? 0
  const resumeBlocked = status?.resumeBlocked
  if (!current) {
    return <p className="p-4 text-sm text-muted">{videoText.loading}</p>
  }
  const percent = progressPercent(playback?.position ?? 0, playback?.duration ?? 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="relative aspect-video w-full overflow-hidden rounded-[10px] border border-border bg-black">
          <PlayerSlot active className="absolute inset-0" />
        </div>
        <div className="flex items-center gap-2">
          <VideoControls playback={playback} generation={generation} />
          <span className="ml-auto flex-none tabular text-[12px] text-muted">
            {formatClock(playback?.position ?? 0)} / {formatClock(playback?.duration ?? 0)}
          </span>
        </div>
        {status?.historyError && (
          <p className="text-[11px] text-(--err)">{videoErrorText(status.historyError)}</p>
        )}
        {resumeBlocked != null && (
          <button
            type="button"
            onClick={() => {
              videoControl(generation, { type: "seekTo", seconds: resumeBlocked }).catch(
                (error: unknown) => setError(videoErrorCode(error)),
              )
            }}
            className="flex cursor-pointer items-center gap-1 self-start rounded-[6px] border border-border px-2 py-1 text-[12px] text-(--accent-text) hover:bg-default/40"
          >
            {videoText.resumeBlocked(formatClock(resumeBlocked))} · {videoText.resumeNow}
          </button>
        )}
        <p className="text-[11px] text-muted">{videoText.playerNote}</p>
      </div>
      <aside className="flex w-full flex-none flex-col gap-3 overflow-visible lg:w-[290px] lg:overflow-auto">
        <div>
          <h2 className="font-semibold text-[15px] leading-snug">
            {current.title || current.bvid}
          </h2>
          <p className="mt-0.5 text-[12px] text-muted">{current.author || videoText.official}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-default">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${percent}%` }}
            />
          </span>
          <span className="flex-none tabular text-[11px] text-muted">
            {formatClock(playback?.position ?? 0)}
          </span>
        </div>
        <div>
          <p className="mb-1 text-[12px] text-muted">{videoText.parts}</p>
          {status.parts.length === 0 ? (
            <p className="text-[11px] text-muted">{videoText.loading}</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {status.parts.map(part => (
                <button
                  key={part.page}
                  type="button"
                  onClick={() => void open(current.bvid, part.page)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-[5px] px-1.5 py-1 text-left text-[12px] transition-colors",
                    part.page === current.part
                      ? "bg-(--accent-soft) text-foreground"
                      : "text-muted hover:bg-default/50 hover:text-foreground",
                  )}
                >
                  <span className="flex-none tabular">{videoText.part(part.page)}</span>
                  <span className="min-w-0 flex-1 truncate">{part.title}</span>
                  {part.durationMs > 0 && (
                    <span className="flex-none tabular text-[10px]">
                      {formatClock(part.durationMs / 1000)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        {current.completed && <p className="text-[12px] text-(--ok)">{videoText.completed}</p>}
        <p className="text-[11px] text-muted">{videoText.localOnly}</p>
      </aside>
    </div>
  )
}

function LoginView() {
  const back = useVideoStore(state => state.back)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none items-start gap-3 border-border border-b p-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-sm">{videoText.loginTitle}</p>
          <p className="mt-1 max-w-2xl text-[12px] text-muted">{videoText.loginNote}</p>
          <p className="mt-1 text-[11px] text-muted">{videoText.loginOfficial}</p>
        </div>
        <button
          type="button"
          onClick={() => void back()}
          className="flex-none cursor-pointer rounded-[6px] border border-border px-2 py-1 text-[12px] text-muted hover:text-foreground"
        >
          {videoText.loginCancel}
        </button>
      </div>
      <PlayerSlot active className="min-h-0 flex-1" />
    </div>
  )
}

function FullscreenView() {
  const status = useVideoStore(state => state.status)
  const setFullscreen = useVideoStore(state => state.setFullscreen)
  const current = status?.current
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PlayerSlot active className="min-h-0 flex-1" />
      <div className="flex h-10 flex-none items-center gap-2 border-border border-t bg-surface px-2">
        <VideoControls
          playback={status?.playback ?? null}
          generation={status?.generation ?? 0}
          fullscreen
        />
        <span className="min-w-0 flex-1 truncate text-[12px] text-muted">
          {current?.title ?? videoText.title}
        </span>
        <button
          type="button"
          onClick={() => setFullscreen(false)}
          className="flex flex-none cursor-pointer items-center gap-1 rounded-[6px] border border-border px-2 py-1 text-[12px] text-muted hover:text-foreground"
        >
          <Minimize2 size={13} aria-hidden />
          {videoText.exitFullscreen}
        </button>
      </div>
    </div>
  )
}

function MiniPage() {
  const view = useVideoStore(state => state.view)
  if (view === "watch") return <MiniPlayer />
  return (
    <div className="flex h-full min-h-0 flex-col">
      <MiniHeader />
      {view === "home" ? (
        <div className="min-h-0 flex-1 overflow-auto">
          <VideoHome compact />
        </div>
      ) : view === "history" ? (
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <VideoHistory compact />
        </div>
      ) : (
        <PlayerSlot active className="h-[360px] w-full flex-none" />
      )}
    </div>
  )
}

function MiniHeader() {
  const view = useVideoStore(state => state.view)
  const status = useVideoStore(state => state.status)
  const query = useVideoStore(state => state.query)
  const busy = useVideoStore(state => state.busy)
  const search = useVideoStore(state => state.search)
  const back = useVideoStore(state => state.back)
  const showHistory = useVideoStore(state => state.showHistory)
  const login = useVideoStore(state => state.login)
  const logout = useVideoStore(state => state.logout)
  const hide = useMiniStore(state => state.setMini)
  const identity = status?.identity

  return (
    <div className="flex h-10 w-full flex-none items-center gap-1 border-border border-b bg-surface px-1">
      {view !== "home" && (
        <button
          type="button"
          onClick={() => void back()}
          title={videoText.back}
          aria-label={videoText.back}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <ArrowLeft size={15} aria-hidden />
        </button>
      )}
      {view === "results" ? (
        <VideoSearchBox initial={query} busy={busy} compact onSearch={search} />
      ) : (
        <span className="min-w-0 flex-1 truncate px-1 font-medium text-[13px]">
          {view === "history"
            ? videoText.history
            : view === "login"
              ? videoText.loginTitle
              : videoText.title}
        </span>
      )}
      {view !== "history" && view !== "login" && (
        <button
          type="button"
          onClick={() => void showHistory()}
          title={videoText.history}
          aria-label={videoText.history}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <Clock3 size={14} aria-hidden />
        </button>
      )}
      {identity?.state === "signedIn" ? (
        <button
          type="button"
          onClick={() => void logout()}
          title={videoText.logout}
          aria-label={videoText.logout}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <LogOut size={14} aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void login()}
          title={videoText.login}
          aria-label={videoText.login}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
        >
          <LogIn size={14} aria-hidden />
        </button>
      )}
      <span data-tauri-drag-region="" aria-hidden className="min-w-1 flex-1 self-stretch" />
      <button
        type="button"
        onClick={() => void hide(false)}
        title={videoText.controls.restore}
        aria-label={videoText.controls.restore}
        className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-[6px] text-muted hover:bg-default/60 hover:text-foreground"
      >
        <Maximize2 size={14} aria-hidden />
      </button>
    </div>
  )
}

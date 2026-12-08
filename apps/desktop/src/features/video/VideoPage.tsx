// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import {
  ArrowLeft,
  CirclePlay,
  Clapperboard,
  CornerUpLeft,
  GripHorizontal,
  History,
  ListVideo,
  Maximize,
  Maximize2,
  Minimize,
  MonitorPlay,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Trash2,
  UserRound,
  X,
} from "lucide-react"
import { type ReactNode, useLayoutEffect, useRef } from "react"
import { videoText as t } from "@/i18n/zh/video"
import { clock, type Entry, poster } from "@/lib/backend/video"
import { useMiniStore } from "@/stores/miniStore"
import {
  back,
  control,
  full,
  home,
  login,
  logout,
  manualResume,
  patch,
  play,
  refresh,
  remove,
  retry,
  search,
  useVideoStore,
} from "@/stores/videoStore"
import { SiteSlot } from "./VideoSession"
import "./guide.css"

function Button({
  children,
  label,
  action,
  disabled = false,
}: {
  children: ReactNode
  label: string
  action: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="gv-button"
      aria-label={label}
      title={label}
      onClick={action}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
function Restore() {
  return (
    <>
      <span className="gv-grip" data-tauri-drag-region="" title={t.drag}>
        <GripHorizontal size={15} className="pointer-events-none" />
      </span>
      <Button label={t.restore} action={() => void useMiniStore.getState().setMini(false)}>
        <Maximize2 />
      </Button>
    </>
  )
}
function Toolbar({ mini }: { mini: boolean }) {
  const s = useVideoStore()
  const signed = s.owner.startsWith("mid:")
  return (
    <header className="gv-tools">
      {s.screen !== "home" && (
        <Button label={t.back} action={back}>
          <ArrowLeft />
        </Button>
      )}
      {!mini && <h1>{t.nav}</h1>}
      <form
        onSubmit={e => {
          e.preventDefault()
          search(s.query)
        }}
      >
        <Search size={17} />
        <input
          aria-label={t.placeholder}
          placeholder={t.placeholder}
          value={s.query}
          maxLength={200}
          onKeyDown={e => {
            if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault()
          }}
          onChange={e => patch({ query: e.target.value })}
        />
        <button type="submit">{t.search}</button>
      </form>
      <Button label={t.history} action={() => home("history")}>
        <History />
        {!mini && t.history}
      </Button>
      <Button label={signed ? t.logout : t.login} action={() => (signed ? void logout() : login())}>
        <UserRound />
        {!mini && (signed ? s.owner.slice(4) : t.login)}
      </Button>
      {mini && <Restore />}
    </header>
  )
}
function Tile({ entry, erase = false }: { entry: Entry; erase?: boolean }) {
  const url = poster(entry.cover)
  return (
    <article className="gv-tile">
      <button type="button" className="gv-open" onClick={() => play(entry.bvid, entry.page, entry)}>
        <div className="gv-pic">
          <MonitorPlay size={30} />
          {url && (
            <img
              src={url}
              loading="lazy"
              alt=""
              referrerPolicy="no-referrer"
              onError={e => {
                e.currentTarget.hidden = true
              }}
            />
          )}
          <span>{entry.ended ? t.completed : clock(entry.duration)}</span>
          {entry.duration > 0 && (
            <i style={{ width: Math.min(100, (100 * entry.position) / entry.duration) + "%" }} />
          )}
        </div>
        <strong title={entry.title}>{entry.title}</strong>
        <div className="gv-caption">
          <span>
            {t.ongoing} P{entry.page} · {clock(entry.position)}
          </span>{" "}
          {entry.part || entry.author}
        </div>
      </button>
      {erase && (
        <Button label={t.remove} action={() => void remove(entry)}>
          <X />
        </Button>
      )}
    </article>
  )
}
function Catalog() {
  const s = useVideoStore()
  const ref = useRef<HTMLDivElement>(null)
  const archive = s.screen === "history"
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || s.generation !== useVideoStore.getState().generation) return
    node.scrollTop = useVideoStore.getState().scroll
  }, [s.generation])
  const latest = s.history.filter(row => !row.ended).slice(0, 4)
  const rows = archive ? s.history : s.history.filter(row => !latest.includes(row)).slice(0, 12)
  return (
    <div
      className="gv-catalog"
      ref={ref}
      onScroll={e => {
        patch({ scroll: e.currentTarget.scrollTop })
      }}
    >
      {s.screen === "home" && latest.length > 0 && (
        <>
          <h2>
            <CirclePlay />
            {t.continue}
          </h2>
          <div className="gv-grid">
            {latest.map(row => (
              <Tile key={row.bvid} entry={row} />
            ))}
          </div>
        </>
      )}
      {(archive || rows.length > 0) && (
        <div className="gv-row">
          <h2>{archive ? t.history : t.recent}</h2>
          {archive && rows.length > 0 && (
            <Button
              label={t.clear}
              action={() => {
                if (window.confirm(t.confirm)) void remove(null)
              }}
            >
              <Trash2 />
              {t.clear}
            </Button>
          )}
        </div>
      )}
      {archive && <p className="gv-muted">{t.private}</p>}
      {rows.length ? (
        <div className="gv-grid">
          {rows.map(row => (
            <Tile key={row.bvid} entry={row} erase={archive} />
          ))}
        </div>
      ) : (
        (archive || !latest.length) && (
          <div className="gv-empty">
            <Clapperboard size={38} />
            <h2>{archive ? t.empty : t.emptySearch}</h2>
            <p>{t.emptyHint}</p>
          </div>
        )
      )}
      {archive && s.more && (
        <Button label={t.more} action={() => void refresh(true)}>
          {t.more}
        </Button>
      )}
    </div>
  )
}
function Parts() {
  const { media, selected } = useVideoStore()
  return (
    <aside className="gv-parts">
      <h2>
        <ListVideo />
        {t.parts} {media?.parts.length || 1}
      </h2>
      {media?.parts.length ? (
        media.parts.map(p => (
          <button
            key={p.page}
            type="button"
            className="gv-episode"
            aria-current={media.page === p.page}
            onClick={() => play(selected, p.page)}
          >
            <span>P{p.page}</span>
            {p.part}
          </button>
        ))
      ) : (
        <p className="gv-muted">{t.single}</p>
      )}
    </aside>
  )
}
function SeekIcon({ seconds }: { seconds: 5 | 15 }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="gv-seek">
      <g
        transform={seconds === 15 ? "translate(24 0) scale(-1 1)" : undefined}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 13a9 9 0 0 0-15.7-6L3 9m0-5v5h5" />
      </g>
      <text x="12" y="21" textAnchor="middle" fontSize="13" fontWeight="650" fill="currentColor">
        {seconds}
      </text>
    </svg>
  )
}
function Controls({ mini }: { mini: boolean }) {
  const { media: v, fullscreen, drawer, partsHidden } = useVideoStore()
  const next = v?.parts.find(part => part.page === v.page + 1)
  const speeds = [1, 1.25, 1.5, 1.75, 2, 0.75]
  return (
    <div className="gv-controls">
      {mini && (
        <Button label={t.back} action={back}>
          <ArrowLeft />
        </Button>
      )}
      <Button label={t.rewind} action={() => control("skip", -5)}>
        <SeekIcon seconds={5} />
      </Button>
      <Button label={v?.paused ? t.play : t.pause} action={() => control("play")}>
        {v?.paused ? <Play /> : <Pause />}
      </Button>
      <Button label={t.forward} action={() => control("skip", 15)}>
        <SeekIcon seconds={15} />
      </Button>
      <Button
        label={t.nextEpisode}
        disabled={!next}
        action={() => {
          if (v && next) play(v.bvid, next.page)
        }}
      >
        <SkipForward strokeWidth={2.4} />
      </Button>
      <span>{clock(v?.position ?? 0)}</span>
      <input
        className="min-w-0 flex-1"
        aria-label={t.timeline}
        type="range"
        min={0}
        max={v?.duration || 1}
        step={1}
        value={v?.position ?? 0}
        onChange={e => control("seek", Number(e.target.value))}
      />
      <span>{clock(v?.duration ?? 0)}</span>
      <Button
        label={t.rate}
        action={() =>
          control("speed", speeds[(speeds.indexOf(v?.rate ?? 1) + 1) % speeds.length] ?? 1)
        }
      >
        {v?.rate ?? 1}×
      </Button>
      {!fullscreen && (
        <Button
          label={t.parts}
          action={() => patch(mini ? { drawer: !drawer } : { partsHidden: !partsHidden })}
        >
          <ListVideo />
        </Button>
      )}
      {mini ? (
        <Restore />
      ) : (
        <>
          {!fullscreen && (
            <Button label={t.mini} action={() => void useMiniStore.getState().setMini(true)}>
              <PictureInPicture2 />
            </Button>
          )}
          <Button label={fullscreen ? t.exitFull : t.fullscreen} action={() => full(!fullscreen)}>
            {fullscreen ? <Minimize /> : <Maximize />}
          </Button>
        </>
      )}
    </div>
  )
}
function Watch({ mini }: { mini: boolean }) {
  const s = useVideoStore()
  return (
    <>
      {!mini && !s.fullscreen && (
        <header className="gv-tools">
          <Button label={t.back} action={back}>
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate">{s.media?.title || s.selected}</h1>
            <p className="gv-caption">
              {s.media?.author} {s.media?.part}
            </p>
          </div>
          <Button label={t.history} action={() => home("history")}>
            <History />
            {t.history}
          </Button>
        </header>
      )}
      <div className="gv-watch">
        <div className="gv-center">
          {mini && s.drawer ? (
            <Parts />
          ) : (
            <div className="gv-frame">
              <SiteSlot />
            </div>
          )}
          <Controls mini={mini} />
        </div>
        {!mini && !s.fullscreen && !s.partsHidden && (s.media?.parts.length ?? 0) > 1 && <Parts />}
      </div>
    </>
  )
}
export function VideoPage() {
  const s = useVideoStore()
  const mini = useMiniStore(m => m.mini)
  return (
    <div className={mini ? "gv gv-mini" : "gv"}>
      {s.screen !== "watch" && <Toolbar mini={mini} />}
      {s.notice && (
        <div role="status" className="gv-note">
          {s.notice === t.resume ? (
            <Button action={manualResume} label={t.resume}>
              {t.resume}
            </Button>
          ) : (
            s.notice
          )}
        </div>
      )}
      {s.error ? (
        <div role="alert" className="gv-empty">
          <p>{s.error}</p>
          <div className="gv-row">
            <Button label={t.back} action={back}>
              <CornerUpLeft />
              {t.back}
            </Button>
            <Button label={t.retry} action={retry}>
              <RefreshCw />
              {t.retry}
            </Button>
            {mini && s.screen === "watch" && <Restore />}
          </div>
        </div>
      ) : s.screen === "watch" ? (
        <Watch mini={mini} />
      ) : s.screen === "login" || s.screen === "web" ? (
        <>
          {s.screen === "login" && <p className="gv-note">{t.loginHint}</p>}
          <div className="min-h-0 flex-1">
            <SiteSlot />
          </div>
        </>
      ) : (
        <Catalog />
      )}
    </div>
  )
}

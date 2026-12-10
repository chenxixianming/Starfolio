// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Circle, CircleCheck } from "lucide-react"
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react"
import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { Panel } from "@/components/Panel"
import { iconTone } from "@/components/RarityChip"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { serverDate, serverDay } from "@/domain/gameTime"
import { lookup } from "@/domain/names"
import {
  challengeNotices,
  followedBy,
  type NoticeRank,
  type ShownNotice,
  shownNotices,
  timelineDays,
  timelineRows,
} from "@/domain/notices"
import { itemOf, poolOf } from "@/domain/wishes"
import { NoticeDialog } from "@/features/tasks/NoticeDialog"
import { formatCountdown } from "@/features/tasks/taskText"
import { type TaskBoard, useTaskBoard } from "@/features/tasks/useTaskBoard"
import { text } from "@/i18n"
import { noticeImage } from "@/lib/backend/notices"
import { cn } from "@/lib/cn"
import { formatDateTime, formatTime } from "@/lib/format"
import { useNoticeStore, useNotices } from "@/stores/noticeStore"
import { ExpeditionRow } from "./ExpeditionRow"

const t = text.home.notices
const DAY = 86_400_000
const DAY_WIDTH = 40
const AXIS_HEIGHT = 56
const BAR_HEIGHT = 30
const ROW_GAP = 10
/** A chronicled wish's five-stars past this many are left out of its bar. */
const MAX_FIVES = 6

type CardProps = { uid: number | null; now: number; takenAt: number; account: Account | undefined }

/**
 * The wishes and events the game's announcement board lists, on a timeline of
 * days with a line at now; a bar opens its notice. Events on the account's
 * to-do say whether they are done. Read when the home page shows, and again
 * every few hours.
 */
export function NoticesCard({ uid, now, takenAt, account }: CardProps) {
  const notices = useNotices(uid)
  const fetchedAt = useNoticeStore(s => s.fetchedAt)
  const failed = useNoticeStore(s => s.failed)
  const [reset, setReset] = useState(0)
  const commissionsAtFour = useNoticeStore(s => s.commissionsAtFour)
  const shown = shownNotices(
    notices,
    now,
    challengeNotices(account, now, takenAt, commissionsAtFour),
  )
  return (
    <Panel aria-label={t.title} className="min-w-0 gap-2">
      <CardHeader title={t.title}>
        {fetchedAt !== null && (
          <Tip content={t.source} className="tabular text-[12px] text-muted">
            {failed ? t.stale(formatDateTime(fetchedAt)) : t.readAt(formatDateTime(fetchedAt))}
          </Tip>
        )}
        {shown.length > 0 && (
          <Tip content={t.resetView} className="flex">
            <Button
              variant="outline"
              onPress={() => setReset(n => n + 1)}
              className="btn-s min-w-0 flex-none px-2.5 text-[12px]"
            >
              {t.reset}
            </Button>
          </Tip>
        )}
      </CardHeader>
      {account && <ExpeditionRow expeditions={account.tasks?.expeditions} now={now} />}
      {shown.length === 0 ? (
        <EmptyLine>{fetchedAt === null ? (failed ? t.failed : t.reading) : t.none}</EmptyLine>
      ) : account ? (
        <BoardTimeline notices={shown} now={now} account={account} uid={uid} reset={reset} />
      ) : (
        <Timeline notices={shown} now={now} board={null} reset={reset} />
      )}
    </Panel>
  )
}

const x = (ms: number, from: number) => ((ms - from) / DAY) * DAY_WIDTH

type BoardProps = {
  notices: ShownNotice[]
  now: number
  account: Account
  uid: number | null
  reset: number
}

function BoardTimeline({ account, uid, ...rest }: BoardProps) {
  const board = useTaskBoard(account, uid, rest.now)
  return <Timeline {...rest} board={board} />
}

type TimelineProps = {
  notices: ShownNotice[]
  now: number
  board: TaskBoard | null
  reset: number
}

/** The to-do rows of an event's notice. */
const rowsOf = (board: TaskBoard | null, id: number | null) =>
  board?.rows.filter(r => r.kind === "event" && r.notice?.id === id) ?? []

/** Whether a notice is done: its rows all done, or a period's own record. */
const doneOf = (board: TaskBoard | null, notice: ShownNotice) => {
  const rows = rowsOf(board, notice.id)
  return rows.length > 0 ? rows.every(row => row.done) : notice.done
}

/** Where the notice's bar goes: unfinished, half done, then done. */
const rankOf = (board: TaskBoard | null, notice: ShownNotice): NoticeRank => {
  if (doneOf(board, notice) === true) return 2
  return notice.half ? 1 : 0
}

function Timeline({ notices, now, board, reset }: TimelineProps) {
  const [opened, setOpened] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const { from, days } = timelineDays(notices, now)
  const rows = timelineRows(
    notices,
    notice => rankOf(board, notice),
    notice => rankOf(board, notice) === 2 && notice.challenge === "commissions",
  )
  const nowX = x(now, from)
  const nowXRef = useRef(nowX)
  nowXRef.current = nowX
  const moved = useRef(false)
  // A new show (the shell keeps pages mounted but freezes them) or a press on
  // the reset button starts from the default again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset re-arms the default
  useLayoutEffect(() => {
    moved.current = false
  }, [reset])
  // Opens with now a quarter into the visible width, once the card has a
  // width and the timeline its final range: the first layout may still be
  // zero-width, and the notices load after the periods added here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new range or reset moves it
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    const place = () => {
      if (moved.current || element.clientWidth === 0) return
      element.scrollLeft = nowXRef.current - element.clientWidth / 4
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    const frame = requestAnimationFrame(place)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [from, days, reset])
  const { dragged, ...dragToScroll } = useDragToScroll(scroller, () => {
    moved.current = true
  })
  const height = AXIS_HEIGHT + rows.length * (BAR_HEIGHT + ROW_GAP)
  return (
    <>
      <div
        ref={scroller}
        {...dragToScroll}
        className="-mx-1 cursor-grab select-none overflow-x-auto px-1 pb-2 active:cursor-grabbing"
      >
        <div className="relative" style={{ width: days * DAY_WIDTH, height }}>
          {Array.from({ length: days }, (_, i) => {
            const date = serverDate(from + i * DAY)
            const weekday = (new Date(from + i * DAY + 8 * 3_600_000).getUTCDay() + 6) % 7
            return (
              <div
                key={date.day + date.month * 100}
                className="absolute top-0 bottom-0"
                style={{ left: i * DAY_WIDTH, width: DAY_WIDTH }}
              >
                <span
                  className={cn(
                    "absolute inset-x-0 top-[22px] text-center text-[11px] text-muted",
                    weekday >= 5 && "text-foreground/70",
                  )}
                >
                  {t.weekdays[weekday]}
                </span>
                <span
                  className={cn(
                    "tabular absolute inset-x-0 top-[36px] text-center text-[12px]",
                    serverDay(from + i * DAY) === serverDay(now) && "font-semibold text-accent",
                  )}
                >
                  {date.day}
                </span>
                <span
                  aria-hidden
                  className="absolute top-[56px] bottom-0 left-0 w-px bg-(--separator)"
                />
              </div>
            )
          })}
          {months(from, days).map(m => (
            <div
              key={m.first}
              className="absolute top-0 h-[18px] border-(--separator) border-l pr-2"
              style={{ left: m.first * DAY_WIDTH, width: m.count * DAY_WIDTH }}
            >
              <span className="sticky left-0 inline-block whitespace-nowrap px-2 font-semibold text-[12px] text-accent leading-[18px]">
                {t.month(m.month)}
              </span>
            </div>
          ))}
          {rows.map((row, r) =>
            row.map((notice, i) => (
              <TimelineBar
                key={notice.id}
                notice={notice}
                next={row[i + 1]}
                now={now}
                left={x(notice.start, from)}
                width={x(notice.end, from) - x(notice.start, from)}
                top={AXIS_HEIGHT + r * (BAR_HEIGHT + ROW_GAP)}
                done={doneOf(board, notice)}
                half={notice.half}
                onOpen={() => dragged() || setOpened(notice.id)}
              />
            )),
          )}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 w-px bg-accent"
            style={{ left: nowX, top: AXIS_HEIGHT - 4 }}
          />
          <span
            className="tabular -translate-x-1/2 absolute rounded-full bg-accent px-1.5 font-semibold text-[11px] text-accent-foreground"
            style={{ left: nowX, top: -2 }}
          >
            {formatTime(now)}
          </span>
        </div>
      </div>
      <NoticeDialog
        notice={notices.find(n => n.id === opened) ?? null}
        rows={rowsOf(board, opened)}
        now={now}
        editable={board?.editable}
        onToggle={row => board?.toggle(row)}
        onToggleJudging={row => board?.toggleJudging(row)}
        onClose={() => setOpened(null)}
      />
    </>
  )
}

/** Past this many pixels a press is a drag, and opens nothing. */
const DRAG = 4

/**
 * Dragging with the mouse moves the timeline sideways, as its scroll bar
 * does; `dragged` says whether the last press moved it.
 */
function useDragToScroll(scroller: React.RefObject<HTMLDivElement | null>, onDrag: () => void) {
  const from = useRef<{ x: number; left: number } | null>(null)
  const moved = useRef(false)
  return {
    dragged: () => moved.current,
    onPointerDown: (e: PointerEvent) => {
      moved.current = false
      if (e.pointerType !== "mouse" || e.button !== 0 || !scroller.current) return
      from.current = { x: e.clientX, left: scroller.current.scrollLeft }
    },
    onPointerMove: (e: PointerEvent) => {
      const start = from.current
      if (!start || !scroller.current) return
      if (!moved.current && Math.abs(e.clientX - start.x) > DRAG) {
        moved.current = true
        onDrag()
        // Captured only once it is a drag, so a click still reaches the bar.
        scroller.current.setPointerCapture(e.pointerId)
      }
      if (moved.current) scroller.current.scrollLeft = start.left - (e.clientX - start.x)
    },
    onPointerUp: () => {
      from.current = null
    },
    onPointerCancel: () => {
      from.current = null
    },
  }
}

/** The months the days fall in: each one's first day, by index, and how many of its days are shown. */
function months(from: number, days: number) {
  const out: { month: number; first: number; count: number }[] = []
  for (let i = 0; i < days; i++) {
    const { month } = serverDate(from + i * DAY)
    const last = out.at(-1)
    if (last?.month === month) last.count++
    else out.push({ month, first: i, count: 1 })
  }
  return out
}

type BarProps = {
  notice: ShownNotice
  next: ShownNotice | undefined
  now: number
  left: number
  width: number
  top: number
  /** Whether the period is done; none when nothing judges it. */
  done?: boolean
  /** Whether the period is half done, as the weekly bosses at 2 of 3. */
  half?: boolean
  onOpen: () => void
}

/**
 * One wish or event from its start to its end; its name keeps in view while
 * the bar scrolls past. The time left follows the bar, or the time until it
 * starts leads it. An event on the to-do is marked done or not, a period
 * by the account's own record.
 */
function TimelineBar({ notice, next, now, left, width, top, done, half, onOpen }: BarProps) {
  const started = notice.start <= now
  const pool = notice.banner ? poolOf(notice.banner.type) : undefined
  // A day is too narrow for the label inside; the commissions' goes to its left.
  const commissions = notice.challenge === "commissions"
  const tip = [
    pool ? `${t.wish(text.wishes.pools[pool])} · ${notice.label}` : notice.label,
    notice.detail,
    t.period(formatDateTime(notice.start), formatDateTime(notice.end)),
    done === true ? t.done : half ? t.half : done === false ? t.notDone : undefined,
    t.open,
  ]
    .filter(Boolean)
    .join("\n")
  const countdown = started
    ? followedBy(notice, next)
      ? null
      : t.endsIn(formatCountdown(notice.end - now))
    : t.startsIn(formatCountdown(notice.start - now))
  return (
    <>
      {commissions && (
        <span
          className="pointer-events-none absolute -translate-x-full whitespace-nowrap rounded-[4px] bg-surface px-1 font-semibold text-[12px] text-muted leading-[18px]"
          style={{ left: left - 6, top: top + (BAR_HEIGHT - 18) / 2 }}
        >
          {notice.label}
        </span>
      )}
      <Tip
        as="div"
        role="button"
        tabIndex={0}
        aria-label={notice.label}
        content={tip}
        onClick={onOpen}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onOpen()
          }
        }}
        className={cn(
          "absolute flex cursor-pointer items-center overflow-clip rounded-[8px] border transition-[border-color] duration-150 ease-(--ease-out-soft) hover:border-(--field-border) focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none",
          notice.wish
            ? "border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-accent-soft hover:border-accent"
            : notice.challenge
              ? "border-border bg-(--accent-soft)"
              : "border-border bg-surface-secondary",
        )}
        style={{ left, width, top, height: BAR_HEIGHT }}
      >
        {notice.image && <Strip image={notice.image} wish={notice.wish} />}
        <span className="sticky left-0 flex min-w-0 items-center gap-1.5 px-2.5">
          {(done !== undefined || half) &&
            (done ? (
              <CircleCheck aria-hidden size={14} className="flex-none text-(--ok)" />
            ) : half ? (
              <CircleCheck aria-hidden size={14} className="flex-none text-(--warn)" />
            ) : (
              <Circle aria-hidden size={14} className="flex-none text-muted" />
            ))}
          {!commissions && (
            <span className={cn("truncate font-semibold text-[13px]", done && "text-muted")}>
              {notice.label}
            </span>
          )}
          {notice.banner && <UpIcons fives={notice.banner.up5} />}
        </span>
      </Tip>
      {countdown && (
        <span
          className={cn(
            "tabular absolute whitespace-nowrap rounded-full bg-surface-secondary px-2 text-[11px] text-muted leading-[20px]",
            !started && "-translate-x-full",
          )}
          style={{
            left: started ? left + width + 6 : left - 6,
            top: top + (BAR_HEIGHT - 20) / 2,
          }}
        >
          {countdown}
        </span>
      )}
    </>
  )
}

/** A strip of the notice's banner at the bar's end, fading out to the left. */
function Strip({ image, wish }: { image: string; wish: boolean }) {
  return (
    <span
      aria-hidden
      style={{ backgroundImage: `url("${noticeImage(image)}")` }}
      className={cn(
        "pointer-events-none absolute inset-y-0 right-0 w-full max-w-[200px] bg-no-repeat [mask-image:linear-gradient(to_left,black_50%,transparent_90%)]",
        wish
          ? "bg-[length:auto_420%] bg-[position:100%_18%]"
          : "bg-[length:auto_420%] bg-[position:85%_8%]",
      )}
    />
  )
}

function UpIcons({ fives }: { fives: readonly number[] }) {
  return (
    <span className="flex flex-none items-center gap-1">
      {fives.slice(0, MAX_FIVES).map(id => {
        const item = itemOf(id)
        const { name, icon } = item
          ? lookup(item.kind, item.key)
          : { name: String(id), icon: undefined }
        return (
          <GameIcon
            key={id}
            icon={icon}
            label={name}
            className={cn(iconTone(5), "size-[22px] rounded-[5px] text-[10px]")}
          />
        )
      })}
    </span>
  )
}

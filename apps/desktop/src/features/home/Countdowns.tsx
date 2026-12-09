// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { versionSpan } from "@/domain/calendar"
import { currentWelkin, formatDuration, projectResin, RESIN_CAP } from "@/domain/daily"
import { nextDailyReset, nextWeeklyReset, serverMonthDay } from "@/domain/gameTime"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { formatDateTime, formatTime } from "@/lib/format"

const h = text.home

/** The daily and weekly resets, the next version, and the resin and Welkin left, for the home header. */
export function Countdowns({
  now,
  account,
  takenAt,
}: {
  now: number
  account?: Account
  takenAt?: number
}) {
  const version = versionSpan(now)
  const welkin = account?.tasks?.welkin
  const welkinNow =
    welkin && takenAt !== undefined ? currentWelkin(welkin.days, takenAt, now) : undefined
  const resin = account?.tasks?.resin
  const resinNow = resin ? projectResin(resin, now) : undefined
  const resinNote =
    resinNow === undefined
      ? undefined
      : resinNow.value >= RESIN_CAP
        ? text.daily.resinFull
        : resinNow.fullAt !== undefined
          ? text.daily.resinFullIn(formatDuration(resinNow.fullAt - now))
          : undefined
  return (
    <div className="flex flex-wrap items-start justify-center gap-x-8 gap-y-2">
      {welkinNow && (
        <Stat
          label={text.daily.welkin}
          value={welkinNow.days > 0 ? text.daily.welkinDays(welkinNow.days) : text.daily.welkinNone}
          tip={
            welkinNow.days > 0
              ? `${text.daily.welkinUntil(serverMonthDay(welkinNow.endsAt))}\n${text.daily.welkinGuess(formatTime(nextDailyReset(now)))}`
              : undefined
          }
        />
      )}
      {resinNow && (
        <Stat
          label={text.daily.resin}
          value={`${resinNow.value} / ${RESIN_CAP}`}
          note={resinNote}
        />
      )}
      <Countdown label={h.dailyReset} at={nextDailyReset(now)} now={now} />
      <Countdown label={h.weeklyReset} at={nextWeeklyReset(now)} now={now} />
      <Countdown
        label={h.versionUpdate}
        at={version.end}
        now={now}
        tip={h.versionTip(formatDateTime(version.end))}
      />
    </div>
  )
}

type StatProps = { label: string; value: string; note?: string; tip?: string }

function Stat({ label, value, note, tip }: StatProps) {
  return (
    <Tip as="div" content={tip} className="flex flex-col items-end">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="tabular font-semibold text-[22px] leading-tight">{value}</span>
      {note && <span className="text-[11px] text-muted leading-tight">{note}</span>}
    </Tip>
  )
}

type CountdownProps = { label: string; at: number; now: number; tip?: string }

function Countdown({ label, at, now, tip }: CountdownProps) {
  return (
    <Tip as="div" content={tip ?? formatDateTime(at)} className="flex flex-col items-end">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="tabular font-semibold text-[22px] leading-tight">
        {formatCountdown(at - now)}
      </span>
    </Tip>
  )
}

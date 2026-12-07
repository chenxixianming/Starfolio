// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Tip } from "@/components/Tip"
import { versionSpan } from "@/domain/calendar"
import { nextDailyReset, nextWeeklyReset } from "@/domain/gameTime"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { formatDateTime } from "@/lib/format"

const h = text.home

/** The daily and weekly resets and the next version, for the home header. */
export function Countdowns({ now }: { now: number }) {
  const version = versionSpan(now)
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-2">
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

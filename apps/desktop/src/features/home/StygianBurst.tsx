// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { Timer } from "lucide-react"
import { useEffect, useState } from "react"
import type { Account } from "@/domain/account"
import { calendarBurst } from "@/domain/calendar"
import type { Zone } from "@/domain/gameTime"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import type { GameNotice } from "@/lib/backend/notices"
import { formatMonthDay, formatTime } from "@/lib/format"

type Props = { account: Account; notices: readonly GameNotice[]; now: number; zone: Zone }

const shortDate = (at: number) => `${formatMonthDay(at)} ${formatTime(at)}`

/** A short-lived row above the timeline. The full event keeps its own bar. */
export function StygianBurst({ account, notices, now, zone }: Props) {
  const burst = calendarBurst(account, notices, now, zone)
  // The overview ticks once a minute, not necessarily on the reset boundary.
  const end = burst?.end
  const [expired, setExpired] = useState<number>()
  useEffect(() => {
    if (end === undefined || end - now > 60_000) return
    const timer = setTimeout(() => setExpired(end), end - now)
    return () => clearTimeout(timer)
  }, [end, now])
  if (!burst || burst.end === expired) return null
  const t = text.resinPlan.burst
  const left = burst.end - now
  const hours = Math.floor(left / 3_600_000)
  const remaining =
    hours >= 24
      ? text.daily.duration.days(Math.floor(hours / 24), hours % 24)
      : formatCountdown(left)
  return (
    <section
      aria-label={t.title}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface-secondary/50 px-3 py-2 text-[12px]"
    >
      <span className="flex items-center gap-2 font-semibold text-[13px]">
        <Timer aria-hidden size={16} className="text-accent" />
        {text.challenges.stygian} · {t.title}
      </span>
      <span className="tabular rounded-full bg-accent-soft px-2 font-medium text-[12px] text-accent-soft-foreground leading-[22px]">
        {t.left(remaining)}
      </span>
      <span className="tabular ml-auto text-muted">
        {text.home.notices.period(shortDate(burst.start), shortDate(burst.end - 1))}
      </span>
    </section>
  )
}

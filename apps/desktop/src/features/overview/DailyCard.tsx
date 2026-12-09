// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { ReactNode } from "react"
import { CardHeader } from "@/components/CardHeader"
import { DoneBadge } from "@/components/DoneBadge"
import { GameIcon } from "@/components/GameIcon"
import { Panel } from "@/components/Panel"
import { Tip } from "@/components/Tip"
import type { Account, Tasks } from "@/domain/account"
import { lookup } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime, formatMonthDay, formatTime } from "@/lib/format"
import { useNow } from "@/lib/useNow"

const t = text.daily

const FADE = "transition-colors duration-200 motion-reduce:transition-none"

type CardProps = { account: Account; takenAt: number }

const monthDayTime = (ms: number) => `${formatMonthDay(ms)} ${formatTime(ms)}`

/** The expedition dispatch, the last row of the daily card after the other counters moved. */
export function DailyCard({ account, takenAt }: CardProps) {
  const now = useNow()
  return (
    <Panel aria-label={t.title} className="min-w-0 gap-0 px-[18px] pt-3.5 pb-2">
      <CardHeader title={t.title}>
        <span className="tabular text-[12px] text-muted">{t.asOf(monthDayTime(takenAt))}</span>
      </CardHeader>
      <div className="grid grid-cols-[minmax(76px,max-content)_minmax(0,1fr)_auto] gap-x-3.5">
        <Expeditions expeditions={account.tasks?.expeditions} now={now} />
      </div>
    </Panel>
  )
}

type RowProps = {
  label: string
  value?: ReactNode
  /** Hover text for the whole row. */
  tip?: string
  className?: string
  children: ReactNode
}

function Row({ label, value, tip, className, children }: RowProps) {
  return (
    <Tip
      as="div"
      content={tip}
      className={cn(
        "col-span-full grid min-h-[46px] grid-cols-subgrid items-center border-(--separator) border-t py-1.5 text-[13px]",
        className,
      )}
    >
      <span className="whitespace-nowrap text-muted">{label}</span>
      {children}
      <span className="tabular col-start-3 whitespace-nowrap text-right font-semibold">
        {value}
      </span>
    </Tip>
  )
}

function Missing({ label, tip }: { label: string; tip?: string }) {
  return (
    <Row label={label} tip={tip}>
      <span className="text-muted">{text.snapshot.notRead}</span>
    </Row>
  )
}

function Expeditions({ expeditions, now }: { expeditions: Tasks["expeditions"]; now: number }) {
  if (!expeditions) return <Missing label={t.expeditions} />
  const done = expeditions.filter(e => e.doneAt <= now).length
  return (
    <Row
      label={t.expeditions}
      value={expeditions.length > 0 ? t.expeditionsDone(done, expeditions.length) : undefined}
      className="py-2"
    >
      {expeditions.length > 0 ? (
        <span className="flex min-w-0 flex-wrap gap-2.5">
          {expeditions.map(e => (
            <Expedition key={`${e.character}-${e.doneAt}`} {...e} now={now} />
          ))}
        </span>
      ) : (
        <span className="text-muted">{t.noExpeditions}</span>
      )}
    </Row>
  )
}

type ExpeditionProps = { character?: string; doneAt: number; now: number }

function Expedition({ character, doneAt, now }: ExpeditionProps) {
  const done = doneAt <= now
  const entry = character === undefined ? undefined : lookup("characters", character)
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className="relative">
        <GameIcon
          icon={entry?.icon}
          label={entry?.name ?? ""}
          className={cn(
            "size-[30px] rounded-full border-2 bg-surface-secondary text-[12px]",
            FADE,
            done ? "border-(--ok)" : "border-border",
          )}
        />
        {done && <DoneBadge />}
      </span>
      <Tip
        content={formatDateTime(doneAt)}
        className={cn(
          "tabular whitespace-nowrap text-[10px]",
          done ? "text-(--accent-text)" : "text-muted",
        )}
      >
        {done ? t.expeditionDone : formatTime(doneAt)}
      </Tip>
    </span>
  )
}

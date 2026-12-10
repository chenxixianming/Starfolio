// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Circle, CircleCheck } from "lucide-react"
import type { ReactNode } from "react"
import { CardHeader } from "@/components/CardHeader"
import { GameIcon } from "@/components/GameIcon"
import { Panel } from "@/components/Panel"
import { Tip } from "@/components/Tip"
import type { Account, Tasks } from "@/domain/account"
import { lookup } from "@/domain/names"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime, formatMonthDay, formatTime } from "@/lib/format"
import { useNow } from "@/lib/useNow"

const t = text.daily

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
      <div className="grid grid-cols-[minmax(76px,max-content)_minmax(0,1fr)] gap-x-3.5">
        <Expeditions expeditions={account.tasks?.expeditions} now={now} />
      </div>
    </Panel>
  )
}

type RowProps = {
  label: string
  /** A mark before the label, as the expeditions' state. */
  status?: ReactNode
  /** Hover text for the whole row. */
  tip?: string
  className?: string
  children: ReactNode
}

function Row({ label, status, tip, className, children }: RowProps) {
  return (
    <Tip
      as="div"
      content={tip}
      className={cn(
        "col-span-full grid min-h-[46px] grid-cols-subgrid items-center border-(--separator) border-t py-1.5 text-[13px]",
        className,
      )}
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap text-muted">
        {status}
        {label}
      </span>
      {children}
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
  if (expeditions.length === 0) {
    return (
      <Row label={t.expeditions} className="py-2">
        <span className="text-muted">{t.noExpeditions}</span>
      </Row>
    )
  }
  const allDone = expeditions.every(expedition => expedition.doneAt <= now)
  const finishesAt = Math.max(...expeditions.map(expedition => expedition.doneAt))
  return (
    <Row
      label={t.expeditions}
      status={
        allDone ? (
          <Circle aria-hidden size={14} className="flex-none text-muted" />
        ) : (
          <CircleCheck aria-hidden size={14} className="flex-none text-(--ok)" />
        )
      }
      className="py-2"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex min-w-0 gap-2.5">
          {expeditions.map(expedition => (
            <Expedition
              key={`${expedition.character}-${expedition.doneAt}`}
              doneAt={expedition.doneAt}
              character={expedition.character}
            />
          ))}
        </span>
        <span className="tabular whitespace-nowrap rounded-full bg-surface-secondary px-2 text-[11px] text-muted leading-[20px]">
          {allDone ? t.expeditionsClaim : t.expeditionsFinishIn(formatCountdown(finishesAt - now))}
        </span>
      </span>
    </Row>
  )
}

type ExpeditionProps = { character?: string; doneAt: number }

function Expedition({ character, doneAt }: ExpeditionProps) {
  const entry = character === undefined ? undefined : lookup("characters", character)
  return (
    <Tip content={formatDateTime(doneAt)} className="flex">
      <GameIcon
        icon={entry?.icon}
        label={entry?.name ?? ""}
        className="size-[30px] rounded-full border-2 border-border bg-surface-secondary text-[12px]"
      />
    </Tip>
  )
}

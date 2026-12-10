// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Circle, CircleCheck } from "lucide-react"
import type { ReactNode } from "react"
import { GameIcon } from "@/components/GameIcon"
import { Tip } from "@/components/Tip"
import type { Tasks } from "@/domain/account"
import { lookup } from "@/domain/names"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime } from "@/lib/format"

const t = text.daily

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
        "grid min-h-[46px] grid-cols-[minmax(76px,max-content)_minmax(0,1fr)] items-center gap-x-3.5 border-(--separator) border-t py-1.5 text-[13px]",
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

export function ExpeditionRow({
  expeditions,
  now,
}: {
  expeditions: Tasks["expeditions"]
  now: number
}) {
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

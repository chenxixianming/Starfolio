// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Circle, CircleCheck } from "lucide-react"
import type { ReactNode } from "react"
import { GameIcon } from "@/components/GameIcon"
import { Tip } from "@/components/Tip"
import type { Tasks } from "@/domain/account"
import { currentCommissions } from "@/domain/daily"
import { nextDailyReset } from "@/domain/gameTime"
import { lookup } from "@/domain/names"
import { formatCountdown } from "@/features/tasks/taskText"
import { text } from "@/i18n"
import { formatDateTime } from "@/lib/format"

const t = text.daily

type RowProps = {
  label: string
  done?: boolean
  /** Hover text for the whole row. */
  tip?: string
  children: ReactNode
}

function Row({ label, done, tip, children }: RowProps) {
  return (
    <Tip
      as="div"
      content={tip}
      className="flex min-h-[46px] items-center gap-3 @max-[680px]:gap-2 whitespace-nowrap py-2"
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap text-muted">
        {done !== undefined &&
          (done ? (
            <CircleCheck aria-hidden size={14} className="flex-none text-(--ok)" />
          ) : (
            <Circle aria-hidden size={14} className="flex-none text-muted" />
          ))}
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

type DailyProps = { tasks: Tasks | undefined; takenAt: number; now: number }

export function DailyRows({ tasks, takenAt, now }: DailyProps) {
  const commissions = tasks?.commissions
  return (
    <div className="@container flex flex-wrap items-center gap-x-[2em] border-(--separator) border-t text-[13px]">
      {commissions ? (
        <CommissionRow {...currentCommissions(commissions, takenAt, now)} now={now} />
      ) : (
        <Missing label={t.commissions} />
      )}
      <ExpeditionRow expeditions={tasks?.expeditions} now={now} />
    </div>
  )
}

function CommissionRow({
  finished,
  total,
  claimed,
  now,
}: NonNullable<Tasks["commissions"]> & { now: number }) {
  const unknown = finished >= total && claimed === undefined
  let status: string
  if (claimed) status = t.commissionsClaimed
  else if (finished < total) status = t.commissionsLeft(total - finished)
  else status = unknown ? t.commissionsClaimUnknown : t.commissionsClaimable
  return (
    <Row
      label={t.commissions}
      done={unknown ? undefined : claimed === true}
      tip={text.home.notices.endsIn(formatCountdown(nextDailyReset(now) - now))}
    >
      <span className="tabular flex items-center gap-2">
        {text.tasks.detail.count(finished, total)}
        <span className="whitespace-nowrap rounded-full bg-surface-secondary px-2 text-[11px] text-muted leading-[20px]">
          {status}
        </span>
      </span>
    </Row>
  )
}

function ExpeditionRow({ expeditions, now }: { expeditions: Tasks["expeditions"]; now: number }) {
  if (!expeditions) return <Missing label={t.expeditions} />
  if (expeditions.length === 0) {
    return (
      <Row label={t.expeditions}>
        <span className="text-muted">{t.noExpeditions}</span>
      </Row>
    )
  }
  const allDone = expeditions.every(expedition => expedition.doneAt <= now)
  const finishesAt = Math.max(...expeditions.map(expedition => expedition.doneAt))
  return (
    <Row label={t.expeditions} done={!allDone}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex min-w-0 gap-2.5 @max-[680px]:gap-0.5">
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
        className="size-[30px] @max-[680px]:size-6 rounded-full border-2 border-border bg-surface-secondary text-[12px]"
      />
    </Tip>
  )
}

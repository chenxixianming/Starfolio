// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { Circle, CircleCheck } from "lucide-react"
import type { Tasks } from "@/domain/account"
import { text } from "@/i18n"

export function ExpeditionRow({
  expeditions,
  now,
}: {
  expeditions: Tasks["expeditions"]
  now: number
}) {
  const active = expeditions !== undefined && expeditions.length > 0
  const done = active && expeditions.every(expedition => expedition.doneAt <= now)
  const status = !expeditions
    ? text.snapshot.notRead
    : !active
      ? text.daily.noExpeditions
      : done
        ? text.daily.expeditionsComplete
        : text.daily.expeditionsIncomplete
  return (
    <div className="flex items-center justify-between gap-2 border-(--separator) border-b pb-2 text-[13px]">
      <span className="font-semibold">{text.daily.expeditions}</span>
      <span className="flex items-center gap-1.5 text-muted">
        {active &&
          (done ? (
            <CircleCheck aria-hidden size={14} className="text-(--ok)" />
          ) : (
            <Circle aria-hidden size={14} />
          ))}
        {status}
      </span>
    </div>
  )
}

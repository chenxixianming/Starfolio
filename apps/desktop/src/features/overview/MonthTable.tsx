// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, Popover } from "@heroui/react"
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { Panel } from "@/components/Panel"
import { text } from "@/i18n"
import type { Snapshot } from "@/lib/backend"
import { cn } from "@/lib/cn"
import { formatAmount, formatNumber } from "@/lib/format"
import { monthBounds, monthGains } from "./month"

const t = text.month

/** The Primogems and Mora gained in one month, with a month picker for earlier ones. */
export function MonthTable({ snapshots, now }: { snapshots: Snapshot[]; now: number }) {
  const bounds = useMemo(() => monthBounds(snapshots, now), [snapshots, now])
  /** null follows the newest month. */
  const [picked, setPicked] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  if (!bounds) return null
  const month = Math.min(Math.max(picked ?? bounds.last, bounds.first), bounds.last)
  const gain = monthGains(snapshots, month)
  const label = (value: number) => t.label(Math.floor(value / 12), (value % 12) + 1)
  const months = Array.from({ length: bounds.last - bounds.first + 1 }, (_, i) => bounds.last - i)

  return (
    <Panel aria-label={t.title} className="gap-3 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-[15px]">{t.title}</h2>
        <div className="flex items-center gap-1">
          <StepButton
            label={t.previous}
            disabled={month <= bounds.first}
            onClick={() => setPicked(month - 1)}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </StepButton>
          <Popover isOpen={open} onOpenChange={setOpen}>
            <Button
              variant="outline"
              aria-label={t.choose}
              className="btn-s min-w-0 gap-1 px-2 text-[13px]"
            >
              {label(month)}
              <ChevronDown aria-hidden className="size-3.5" />
            </Button>
            <Popover.Content
              placement="bottom end"
              offset={6}
              className="pop max-h-[320px] w-[210px] overflow-y-auto"
            >
              <Popover.Dialog
                aria-label={t.choose}
                className="pop-pad flex flex-col gap-0.5 p-2 text-[13px] outline-none"
              >
                {months.map(value => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setPicked(value)
                      setOpen(false)
                    }}
                    className={cn(
                      "h-8 cursor-pointer rounded-[6px] px-2 text-left transition-colors hover:bg-default/60 focus-visible:outline-2 focus-visible:outline-(--focus)",
                      value === month && "bg-(--accent-soft) font-medium text-(--accent-text)",
                    )}
                  >
                    {label(value)}
                  </button>
                ))}
              </Popover.Dialog>
            </Popover.Content>
          </Popover>
          <StepButton
            label={t.next}
            disabled={month >= bounds.last}
            onClick={() => setPicked(month + 1)}
          >
            <ChevronRight aria-hidden className="size-4" />
          </StepButton>
        </div>
      </div>
      <p className="-mt-1 text-[12px] text-muted">{t.note}</p>
      <div className="grid grid-cols-2 gap-3 text-[13px]">
        <Gain
          label={t.primogems}
          value={gain.primogemsKnown ? `+${formatNumber(gain.primogems)}` : t.none}
          known={gain.primogemsKnown}
        />
        <Gain
          label={t.mora}
          value={gain.moraKnown ? `+${formatAmount(gain.mora)}` : t.none}
          known={gain.moraKnown}
        />
      </div>
    </Panel>
  )
}

type GainProps = { label: string; value: string; known: boolean }

function Gain({ label, value, known }: GainProps) {
  return (
    <div className="glass-inset flex flex-col gap-1 rounded-[8px] bg-surface-secondary px-3 py-2.5">
      <span className="text-[12px] text-muted">{label}</span>
      <span
        className={cn(
          "tabular font-semibold text-[22px] leading-tight",
          known ? "text-(--ok)" : "text-muted",
        )}
      >
        {value}
      </span>
    </div>
  )
}

type StepProps = {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}

function StepButton({ label, disabled, onClick, children }: StepProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-muted transition-[color,background-color,opacity] duration-150 enabled:hover:bg-default/60 enabled:hover:text-foreground disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none"
    >
      {children}
    </button>
  )
}

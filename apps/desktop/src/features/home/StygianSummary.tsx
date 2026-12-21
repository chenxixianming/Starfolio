// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { GameIcon } from "@/components/GameIcon"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { currentStygian } from "@/domain/challenges"
import { STYGIAN_SEASONS, type StygianSeason } from "@/domain/overviewData"
import { text } from "@/i18n"
import { formatDateTime } from "@/lib/format"

const t = text.challenges

function Enemies({ season }: { season: StygianSeason }) {
  if (!season.enemies?.length) return null
  return (
    <ul className="flex items-center gap-1" aria-label={season.name}>
      {season.enemies.map(({ icon, name }) => (
        <li key={icon}>
          <GameIcon icon={icon} label={name} className="size-8 rounded-md bg-surface-secondary" />
        </li>
      ))}
    </ul>
  )
}

/** Between seasons, the next lineup has no score yet. Keep the previous result in history. */
export function StygianSummary({ account, now }: { account: Account; now: number }) {
  const records = account.endgame?.stygian
  const { season, opens, end, record } = currentStygian(
    records,
    STYGIAN_SEASONS,
    now,
    account.events,
  )
  const next = opens !== undefined ? season : STYGIAN_SEASONS.find(s => s.begin === season?.next)
  const won = record?.fights.filter(f => f.done).length ?? 0
  const result = record
    ? [
        t.best,
        t.stygianDifficulty(record.difficulty),
        t.stygianNote(won, record.fights.length),
      ].join(" · ")
    : records
      ? t.notStarted
      : t.stygianMissing
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-surface-secondary/50 px-3 py-2 text-[12px]"
      aria-label={t.stygian}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <span className="font-semibold text-[13px]">{t.stygian}</span>
        {opens !== undefined ? (
          <span className="text-muted">
            {t.closed} · {t.opensAt(formatDateTime(opens))}
          </span>
        ) : (
          <>
            {season && (
              <>
                <Tip content={end ? t.endsAt(formatDateTime(end)) : t.unknownEnd} tabIndex={0}>
                  {season.name}
                </Tip>
                <Enemies season={season} />
              </>
            )}
            <span className="text-muted tabular">{result}</span>
          </>
        )}
      </div>
      {next && (
        <div className="flex items-center gap-2.5">
          <Tip content={t.opensAt(formatDateTime(next.begin))} className="text-muted" tabIndex={0}>
            {t.nextSeason(next.name)}
          </Tip>
          <Enemies season={next} />
        </div>
      )}
    </section>
  )
}

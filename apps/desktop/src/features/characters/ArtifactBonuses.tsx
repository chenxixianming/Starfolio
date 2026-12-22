// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import { formatStat } from "@/domain/builds"
import { type Artifact, SLOTS } from "@/domain/good"
import { text } from "@/i18n"
import { artifactBonuses, artifactStatName } from "./artifacts"

const t = text.characterDetail

/** The bonuses tab shows amounts, independent of the character's scoring weights. */
export function ArtifactBonuses({ artifacts }: { artifacts: readonly Artifact[] }) {
  const { rows, incomplete } = artifactBonuses(artifacts)
  return (
    <Panel aria-label={t.bonusesTitle} className="gap-2 px-4 py-4">
      <CardHeader title={t.bonusesTitle}>
        <span className="tabular text-[12px] text-muted">
          {text.artifacts.equippedSummary(String(artifacts.length), String(SLOTS.length))}
        </span>
      </CardHeader>
      {artifacts.length === 0 && (
        <EmptyLine className="px-0">{text.characters.noArtifacts}</EmptyLine>
      )}
      {rows.length > 0 && (
        <table aria-label={t.bonusesTitle} className="tabular w-full text-right text-[13px]">
          <thead>
            <tr className="text-[12px] text-muted">
              <th scope="col" className="pb-1.5 text-left font-normal">
                {t.rollsStat}
              </th>
              <th scope="col" className="w-1/5 pb-1.5 font-normal">
                {t.bonusesMain}
              </th>
              <th scope="col" className="w-1/5 pb-1.5 font-normal">
                {t.bonusesSub}
              </th>
              <th scope="col" className="w-1/5 pb-1.5 font-normal">
                {t.rollsTotal}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, main, sub, total }) => (
              <tr key={key} className="border-(--separator) border-t hover:bg-default/40">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {artifactStatName(key)}
                </th>
                <td className="py-1.5">{amount(key, main)}</td>
                <td className="py-1.5">{amount(key, sub)}</td>
                <td className="py-1.5 font-semibold text-(--accent-text)">
                  {t.statBonus(formatStat(key, total))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {incomplete && <p className="text-[12px] text-(--warn)">{t.bonusesPartial}</p>}
      {rows.length > 0 && <p className="text-[12px] text-muted">{t.bonusesNote}</p>}
    </Panel>
  )
}

function amount(key: string, value: number) {
  return value === 0 ? (
    <span className="text-muted">{text.number.missing}</span>
  ) : (
    formatStat(key, value)
  )
}

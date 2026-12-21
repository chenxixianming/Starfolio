// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * The quests page's data: the Archon Quests' and story quests' acts, the world quests and the
 * hangouts from the table `cargo xtask gen-data` builds, and which of them an account has done.
 */

import { collection as data } from "@/domain/gameData"
import { text } from "@/i18n"
import type { Account } from "./account"
import { type AchievementInfo, achievementInfo, inSnapshot } from "./achievements"
import { type NoteFilters, questNoteKey } from "./collectionNotes"
import { uidRegion } from "./gameClient"
import { lookup } from "./names"

export const QUEST_KINDS = ["archon", "story", "world", "hangout"] as const
export type QuestKind = (typeof QUEST_KINDS)[number]

type QuestEvent = { id: number; start?: number; end?: number }
type RequirementInfo = {
  id: number
  title: string
  hangout?: boolean
  commissionCity?: number
  event?: QuestEvent
}

export type QuestInfo = {
  kind: QuestKind
  act?: string
  title: string
  /** A city of the overview's cities; missing for hangouts and a few world quests. */
  city?: number
  /** Main quest ids that finish it; none for a hangout. */
  quests: number[]
  /** Optional activities that can show progress but never gate completion. */
  progressOnly?: number[]
  parts?: string[]
  wait?: string
  achievements?: number[]
  archived?: boolean
  /** A hangout's chapter id. */
  hangout?: number
  /** The series it belongs to with other entries of its kind, such as "Chapter I". */
  series?: string
  /** The game's summary of its first quest. */
  desc?: string
  /** Its chapter's icon in the game's quest menu, a white glyph. */
  icon: string
  /** The first quest of the world quests it is a choice between, one of which an account can do. */
  choice?: number
  /** One of the named characters suffices unless the quest needs all of them. */
  character?: { keys: string[]; all?: boolean; level?: number; friendship?: number }
  prerequisites?: RequirementInfo[][]
  variants?: { id: number; alternatives: number[] }[]
  closedBy?: { id: number; title: string }
  expired?: boolean
}

const isKind = (kind: string): kind is QuestKind => QUEST_KINDS.some(k => k === kind)

// A missing introduction can be inferred from a specific completed quest.
// Identical titles alone say nothing about progress (e.g. the two Pursuits).
const INTRO_FOLLOW_UP = new Map([
  [71048, 71044], // Going straight to Muning bypasses both Chasm introductions.
  [73024, 73001], // Woodland Encounter precedes The Children of Vimara Village.
  [73246, 73013], // A Delicacy for Nara closes An Unwavering Culinary Dream.
])

export const QUESTS: QuestInfo[] = data.quests.flatMap(q => {
  if (!isKind(q.kind)) return []
  const info: QuestInfo = { ...q, kind: q.kind }
  if (q.quests.length === 1 && INTRO_FOLLOW_UP.has(q.quests[0] ?? 0))
    info.act = text.questPage.introduction
  return [info]
})

const variants = new Map(
  QUESTS.flatMap(q => q.variants?.map(v => [v.id, v.alternatives] as const) ?? []),
)
function hasStep(ids: ReadonlySet<number> | undefined, id: number) {
  return ids?.has(id) || variants.get(id)?.some(other => ids?.has(other))
}

export type QuestStatus = "done" | "progress" | "todo" | "upcoming" | "missed" | "unavailable"

export type QuestRequirement = RequirementInfo & { status?: QuestStatus }

export type CharacterStatus = "eligible" | "missing" | "insufficient" | "unknown"
type QuestCharacter = {
  key: string
  name: string
  owned?: boolean
  level?: number
  friendship?: number
}

export type QuestPart = { id: number; name: string; status: "done" | "progress" | "todo" }
export type QuestAchievement = { info: AchievementInfo; done?: boolean }
export type QuestRow = {
  parts?: QuestPart[]
  achievements?: QuestAchievement[]
  info: QuestInfo
  /** Missing for a hangout when the snapshot has no hangouts. */
  status?: QuestStatus
  /** Main quests finished of all, or a hangout's endings claimed of all; total 0 when unknown. */
  done: number
  total: number
  /** Its choice's status: done when one of the quests is, under way when one is. */
  chosen?: QuestStatus
  /** Independent of the quest's status and of progress on its prerequisites. */
  character?: { members: QuestCharacter[]; status: CharacterStatus }
  /** One alternative in each group is enough. */
  prerequisites?: QuestRequirement[][]
  blockedBy?: string
  opensAt?: number
  eventEnded?: boolean
}

function characterChecks(account: Account) {
  const levels = new Map(account.characters.map(c => [c.key, c.level]))
  const hasRoster = levels.size > 0 || account.characterInfo.size > 0
  return (rule: NonNullable<QuestInfo["character"]>): NonNullable<QuestRow["character"]> => {
    const members = rule.keys.map(
      (key): QuestCharacter => ({
        key,
        name: lookup("characters", key).name,
        owned: hasRoster ? levels.has(key) || account.characterInfo.has(key) : undefined,
        level: levels.get(key) || undefined,
        friendship: account.characterInfo.get(key)?.friendship || undefined,
      }),
    )
    const states = members.map(({ owned, level, friendship }): CharacterStatus => {
      if (owned === undefined) return "unknown"
      if (!owned) return "missing"
      if (
        (rule.level && level && level < rule.level) ||
        (rule.friendship && friendship && friendship < rule.friendship)
      )
        return "insufficient"
      if ((rule.level && !level) || (rule.friendship && !friendship)) return "unknown"
      return "eligible"
    })
    // For alternatives, report the closest usable character. For joint
    // requirements, a missing member takes priority over training another.
    const priority: CharacterStatus[] = rule.all
      ? ["missing", "insufficient", "unknown", "eligible"]
      : ["eligible", "unknown", "insufficient", "missing"]
    return { members, status: priority.find(s => states.includes(s)) ?? "unknown" }
  }
}

export type QuestView = {
  /** Includes retired entries so existing notes and prerequisites still resolve. */
  rows: QuestRow[]
  /** The unfiltered list, without retired entries. */
  catalog: QuestRow[]
  /** Done of all, by kind; hangouts missing when the snapshot has none. */
  kinds: Partial<Record<QuestKind, { done: number; total: number }>>
  /** All hangout endings claimed of all. */
  endings?: { claimed: number; total: number }
  /** The next event boundary at which this account's view can change. */
  refreshAt?: number
}

function eventPeriod(account: Account, event: QuestEvent) {
  const live = account.events?.find(e => e.id === event.id && e.start > 0 && e.end > e.start)
  if (live) return live
  if (!event.start || !event.end || event.end <= event.start) return
  // The same wall-clock schedule runs in UTC-5, UTC+1 or UTC+8.
  const region = uidRegion(account.player?.uid ?? null)
  const shift = (region === "os_usa" ? 13 : region === "os_euro" ? 7 : 0) * 3_600_000
  return { start: event.start + shift, end: event.end + shift }
}

// Repeat counts and dialog choices aren't part of a parent quest snapshot.
// Some achievements are positive evidence that the required route was taken.
const COMMISSION_PROOF = new Map([
  [22016, 84531],
  [72812, 84538],
  [73803, 84547],
])
const SPECIAL_COMMISSIONS = new Set([22016, 22050, 72803, 72804, 73104, 73800, 73803, 74118])

// Sightseeing With Friends shares its introduction with a separate encounter
// in Bayda Harbor. Every later event quest requires the introduction (73708).
const SHROOM_EVENT = {
  id: 5312,
  start: Date.parse("2026-03-16T10:00:00+08:00"),
  end: Date.parse("2026-03-26T04:00:00+08:00"),
  followUps: [73709, 73711, 73713, 73712, 73714, 73710],
}

/**
 * An act or world quest is done when all its main quests are, under way when one is done or
 * accepted; a hangout act is done when all its endings are claimed, under way when one is.
 * A choice counts once, done when one of its quests is. Undefined when the snapshot has no quest
 * list.
 */
export function questView(account: Account, now = Date.now()): QuestView | undefined {
  const finished = account.collections?.quests
  if (!finished) return undefined
  const active = account.collections?.activeQuests
  const endings = account.collections?.hangoutEndings
  const completed = (id: number) => {
    if (hasStep(finished, id)) return true
    if (id === 73355 && !hasStep(active, id))
      return SHROOM_EVENT.followUps.some(step => finished.has(step) || active?.has(step))
    const followUp = INTRO_FOLLOW_UP.get(id)
    return followUp !== undefined && !hasStep(active, id) && finished.has(followUp)
  }
  const given = (info: QuestInfo) => {
    const state = account.achievements
    const achievements = info.achievements?.flatMap((id): QuestAchievement[] => {
      const known = achievementInfo(id)
      if (!known || (state && !inSnapshot(state, id))) return []
      return [{ info: known, ...(state ? { done: state.done.has(id) } : {}) }]
    })
    return achievements?.length ? { achievements } : {}
  }
  const checkCharacter = characterChecks(account)
  const rows = QUESTS.map((info): QuestRow => {
    if (info.kind === "hangout") {
      if (!endings) return { info, done: 0, total: 0 }
      const { claimed, total } = endings.get(info.hangout ?? 0) ?? { claimed: 0, total: 0 }
      const status = total > 0 && claimed === total ? "done" : claimed > 0 ? "progress" : "todo"
      return { info, status, done: claimed, total }
    }
    const done = info.quests.filter(completed).length
    const total = info.quests.length
    const started =
      done > 0 ||
      info.quests.some(id => hasStep(active, id)) ||
      info.progressOnly?.some(id => finished.has(id) || active?.has(id))
    return {
      info,
      status: done === total ? "done" : started ? "progress" : "todo",
      done,
      total,
      ...given(info),
      ...(info.parts && {
        parts: info.parts.map((name, i): QuestPart => {
          const id = info.quests[i] ?? 0
          return {
            id,
            name,
            status: completed(id) ? "done" : hasStep(active, id) ? "progress" : "todo",
          }
        }),
      }),
      ...(info.character && { character: checkCharacter(info.character) }),
    }
  })
  const byId = new Map(rows.flatMap(row => row.info.quests.map(id => [id, row] as const)))
  const hangouts = new Map(rows.filter(row => row.info.hangout).map(row => [row.info.hangout, row]))
  let refreshAt: number | undefined
  const reunion = byId.get(73355)
  if (reunion?.status === "todo") {
    const period = eventPeriod(account, SHROOM_EVENT)
    if (period && now >= period.end) {
      // Old event IDs can disappear. Only the event route is known to be closed.
      reunion.status = "unavailable"
      reunion.eventEnded = true
      reunion.info = {
        ...reunion.info,
        act: text.questPage.shroomEvent,
        desc: text.questPage.shroomEventEnded,
      }
    } else if (period) refreshAt = period.end
  }
  // This introduction closes even when it was accepted before the final act.
  const intro = byId.get(76125)
  if (intro && intro.status !== "done" && finished.has(6016)) {
    intro.status = "missed"
    intro.blockedBy = byId.get(6016)?.info.title
  }
  const ownsSpindle = account.weapons?.some(weapon => weapon.key === "CinnabarSpindle")
  for (const id of [70802, 70803]) {
    const row = byId.get(id)
    if (row?.status === "todo" && ownsSpindle) row.status = "missed"
  }
  const late = byId.get(75169)
  if (late?.status === "todo" && finished.has(75148)) {
    late.status = "missed"
    late.blockedBy = byId.get(75148)?.info.title
  }
  // Other accepted quests and completed quests take precedence over a later cutoff.
  const firstAct = byId.get(352)
  const pastFirst =
    finished.has(311) ||
    firstAct?.status === "done" ||
    finished.has(370) ||
    active?.has(370) ||
    finished.has(396)
  for (const row of rows) {
    if (row.status !== "todo") continue
    const cutoff = row.info.closedBy
    if (row.info.expired) row.status = "missed"
    else if (cutoff && (cutoff.id === 311 ? pastFirst : finished.has(cutoff.id))) {
      row.status = "missed"
      row.blockedBy = cutoff.title
    }
  }
  const choices = new Map<number, QuestRow[]>()
  for (const r of rows)
    if (r.info.choice) choices.set(r.info.choice, [...(choices.get(r.info.choice) ?? []), r])
  for (const members of choices.values()) {
    const statuses = members.map(r => r.status)
    const chosen = statuses.includes("done")
      ? "done"
      : statuses.includes("progress")
        ? "progress"
        : "todo"
    const taken = members.find(r => r.status === "done")
    for (const r of members) {
      r.chosen = chosen
      if (taken && r.status === "todo") {
        r.status =
          r.info.quests[0] === 20601 || r.info.quests[0] === 20602 ? "missed" : "unavailable"
        r.blockedBy = taken.info.title
      }
    }
  }
  // A prerequisite may be a single step of a larger act. Its completion
  // must come from that exact ID, even when the act itself is still in progress.
  function requirementStatus(row: QuestRow, requirement: RequirementInfo): QuestStatus | undefined {
    const { id, hangout, commissionCity, event } = requirement
    if (hangout) return hangouts.get(id)?.status
    if (id === 311) return pastFirst ? "done" : firstAct?.status
    if (commissionCity) {
      const parent = row.info.quests[0] ?? 0
      const proof = COMMISSION_PROOF.get(parent)
      if (proof && account.achievements?.done.has(proof)) return "done"
      if (finished?.has(id)) return SPECIAL_COMMISSIONS.has(parent) ? "progress" : "done"
      // A missing repeatable commission does not prove it was never done.
      return active?.has(id) ? "progress" : undefined
    }
    if (completed(id)) return "done"
    if (hasStep(active, id)) return "progress"
    const period = event && eventPeriod(account, event)
    if (period) {
      const { start, end } = period
      if (now >= end) return "missed"
      refreshAt = Math.min(refreshAt ?? Infinity, now < start ? start : end)
      if (now < start) return "upcoming"
    }
    const status = byId.get(id)?.status
    return status === "missed" || status === "unavailable" || status === "upcoming"
      ? status
      : "todo"
  }
  // Resolve predecessors before their dependants, even when the table is
  // ordered by region or a later quest has a lower ID.
  const resolved = new Set<QuestRow>()
  function resolve(row: QuestRow) {
    if (resolved.has(row)) return
    resolved.add(row)
    row.prerequisites = row.info.prerequisites?.map(group =>
      group.map(q => {
        // Starting the follow-up also proves a mandatory commission, even
        // when the repeatable quest has already vanished from the snapshot.
        if (
          q.commissionCity &&
          group.length === 1 &&
          (row.status === "progress" || row.status === "done")
        )
          return { ...q, status: "done" as const }
        const previous = byId.get(q.id)
        if (previous) resolve(previous)
        return { ...q, status: requirementStatus(row, q) }
      }),
    )
    if (row.status !== "todo") return
    for (const group of row.prerequisites ?? []) {
      if (
        !group.every(
          q => q.status === "missed" || q.status === "unavailable" || q.status === "upcoming",
        )
      )
        continue
      const openings = group.flatMap(q => {
        if (q.status !== "upcoming") return []
        const start = q.event ? eventPeriod(account, q.event)?.start : byId.get(q.id)?.opensAt
        return start === undefined ? [] : [start]
      })
      if (openings.length) {
        row.status = "upcoming"
        row.opensAt = Math.max(row.opensAt ?? 0, Math.min(...openings))
        continue
      }
      const blocker = group[0]
      if (!blocker) continue
      const previous = byId.get(blocker.id)
      row.status = group.some(q => q.status === "missed") ? "missed" : "unavailable"
      row.opensAt = undefined
      row.eventEnded = !!blocker.event || previous?.eventEnded || previous?.info.expired
      row.blockedBy = previous?.blockedBy
      break
    }
  }
  for (const row of rows) resolve(row)
  const catalog = rows.filter(row => !row.info.archived)
  const kinds: QuestView["kinds"] = {}
  for (const kind of QUEST_KINDS) {
    if (kind === "hangout" && !endings) continue
    // A choice by its first quest.
    const of = catalog.filter(
      r => r.info.kind === kind && (!r.info.choice || r.info.choice === r.info.quests[0]),
    )
    kinds[kind] = {
      done: of.filter(r => (r.chosen ?? r.status) === "done").length,
      total: of.length,
    }
  }
  return { rows, catalog, kinds, endings: account.collections?.hangouts, refreshAt }
}

export type QuestFilters = NoteFilters & {
  kind: "all" | "character" | QuestKind
  /** An optional shortcut to one group of pending character quests. */
  pendingGroup?: CharacterStatus
  /** A city id, "other" for none, or "all". */
  city: string | readonly string[]
  status: "all" | QuestStatus | readonly QuestStatus[]
  query: string
}

/** The notes view also lets a player recover a note on a quest retired from progress. */
export function questCatalog(view: QuestView, { onlyNoted, notes }: NoteFilters) {
  if (!onlyNoted || !notes?.size) return view.catalog
  return view.rows.filter(r => !r.info.archived || notes.has(questNoteKey(r.info)))
}

/** The rows the table shows for a kind, a city, a status and a search in the names and summary. */
export function listedQuests(
  view: QuestView,
  { kind, pendingGroup, city, status, query, notes, onlyNoted }: QuestFilters,
) {
  const q = query.trim().toLowerCase()
  const cities = typeof city === "string" ? (city === "all" ? [] : [city]) : city
  const states = typeof status === "string" ? (status === "all" ? [] : [status]) : status
  return questCatalog(view, { onlyNoted, notes }).filter(
    r =>
      (kind === "all" || r.info.kind === kind || (kind === "character" && r.character)) &&
      (!pendingGroup || (r.status === "todo" && r.character?.status === pendingGroup)) &&
      (cities.length === 0 || cities.includes(String(r.info.city ?? "other"))) &&
      (states.length === 0 || (r.status && states.includes(r.status))) &&
      (!onlyNoted || notes?.has(questNoteKey(r.info))) &&
      (q === "" ||
        notes?.get(questNoteKey(r.info))?.toLowerCase().includes(q) ||
        r.character?.members.some(
          m => m.name.toLowerCase().includes(q) || m.key.toLowerCase().includes(q),
        ) ||
        [r.info.series, r.info.act, r.info.title, r.info.desc, ...(r.info.parts ?? [])].some(text =>
          text?.toLowerCase().includes(q),
        )),
  )
}

/** A series or a choice with the entries of it the table lists, or an entry of neither. */
export type QuestItem = {
  key: string
  kind: QuestKind
  /** Missing for an entry of no series. */
  series?: string
  /** True for the world quests of a choice, which has no progress. */
  choice?: boolean
  /** The entries listed; a series' others are left out by the filters. */
  rows: QuestRow[]
  /** The city all its entries share. */
  city?: number
  /** For a series, made of its entries' as one entry's is of its quests. */
  status?: QuestStatus
  /** A series' entries done of all; an entry's quests or endings. */
  done: number
  total: number
}

/** The listed rows, each series' and each choice's together where its first listed entry is. */
export function questItems(view: QuestView, filters: QuestFilters): QuestItem[] {
  // Members of one series or choice can need different characters or stats.
  // Keep them separate when grouping by their character requirements.
  const separate = filters.kind === "character"
  const members = new Map<string, QuestRow[]>()
  for (const r of separate ? [] : questCatalog(view, filters)) {
    if (!r.info.series) continue
    const key = `${r.info.kind}:${r.info.series}`
    members.set(key, [...(members.get(key) ?? []), r])
  }
  const items = new Map<string, QuestItem>()
  for (const r of listedQuests(view, filters)) {
    if (r.info.choice && !separate) {
      const key = `choice-${r.info.choice}`
      const item = items.get(key)
      if (item) item.rows.push(r)
      else {
        const all = view.rows.filter(m => m.info.choice === r.info.choice)
        const cities = new Set(all.map(m => m.info.city))
        items.set(key, {
          key,
          kind: r.info.kind,
          choice: true,
          rows: [r],
          ...(cities.size === 1 ? { city: r.info.city } : {}),
          status: r.chosen,
          done: 0,
          total: 0,
        })
      }
      continue
    }
    const all = r.info.series ? members.get(`${r.info.kind}:${r.info.series}`) : undefined
    if (!all) {
      const key = `${r.info.kind}-${r.info.hangout ?? r.info.quests[0]}`
      items.set(key, {
        key,
        kind: r.info.kind,
        rows: [r],
        city: r.info.city,
        status: r.status,
        done: r.done,
        total: r.total,
      })
      continue
    }
    const key = `${r.info.kind}:${r.info.series}`
    const item = items.get(key)
    if (item) {
      item.rows.push(r)
      continue
    }
    const cities = new Set(all.map(m => m.info.city))
    const done = all.filter(m => m.status === "done").length
    const status = seriesStatus(all)
    items.set(key, {
      key,
      kind: r.info.kind,
      series: r.info.series,
      rows: [r],
      ...(cities.size === 1 ? { city: all[0]?.info.city } : {}),
      status,
      done,
      total: all.length,
    })
  }
  return [...items.values()]
}

export type CharacterGroup = CharacterStatus | Exclude<QuestStatus, "todo">

/** Only pending quests are split by the roster. In particular a closed
 * alternative stays unavailable even if its character is missing. */
export function characterGroups(items: readonly QuestItem[]) {
  const groups = new Map<CharacterGroup, QuestRow[]>()
  for (const item of items) {
    for (const row of item.rows) {
      if (!row.character || !row.status) continue
      const key = row.status === "todo" ? row.character.status : row.status
      const group = groups.get(key)
      if (group) group.push(row)
      else groups.set(key, [row])
    }
  }
  return groups
}

function seriesStatus(all: QuestRow[]): QuestStatus | undefined {
  const pending = all.filter(row => row.status !== "done")
  if (pending.some(row => !row.status)) return
  if (!pending.length) return "done"
  if (pending.every(row => row.status === "upcoming")) return "upcoming"
  if (pending.every(row => row.status === "missed" || row.status === "unavailable"))
    return pending.some(row => row.status === "missed") ? "missed" : "unavailable"
  return pending.length < all.length || pending.some(row => row.status === "progress")
    ? "progress"
    : "todo"
}

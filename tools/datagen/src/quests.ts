// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Game } from "./agdItems.ts"
import { listedAchievement, triggerQuests } from "./collection.ts"
import { type QuestNeed, questNeeds, questSeries, teaParties } from "./manual.ts"
import { type CharacterRequirement, characterQuests, TEA_GUIDE } from "./questCharacters.ts"
import { CLOSED_BY, EVENT_WINDOWS, questOverrides, VARIANTS } from "./questRules.ts"
import { list, num, plain, type Raw } from "./tables.ts"

export type QuestKind = "archon" | "story" | "world" | "hangout"
type Requirement = {
  id: number
  title: string
  hangout?: boolean
  commissionCity?: number
  event?: { id: number; start?: number; end?: number }
}
/**
 * An act of an Archon Quest, a story quest or a hangout, a chapter of a world quest series, or a
 * world quest of its own: what it is called, its city and the main quests that finish it.
 */
type QuestEntry = {
  kind: QuestKind
  /** The act's number, such as "Chapter I: Act I"; missing for world quests without one. */
  act?: string
  title: string
  /** A city id of the overview's cities. */
  city?: number
  /** Main quest ids; a hangout's are never marked finished, so it has none. */
  quests: number[]
  /** Optional activities that can show progress but never gate completion. */
  progressOnly?: number[]
  parts?: string[]
  archived?: boolean
  wait?: QuestNeed["wait"]
  achievements?: number[]
  /** The hangout's chapter id, which the export's hangout endings are keyed by. */
  hangout?: number
  /** The series it belongs to with other entries of its kind, such as "Chapter I". */
  series?: string
  /** The game's summary of its first quest. */
  desc?: string
  /** Its chapter's icon in the game's quest menu, or its city's for a world quest of no chapter. */
  icon: string
  /** The first main quest of the world quests it is a choice between, one of which an account can do. */
  choice?: number
  /** Direct quest requirements. Each group needs one of its alternatives. */
  prerequisites?: Requirement[][]
  character?: CharacterRequirement
  variants?: { id: number; alternatives: number[] }[]
  closedBy?: { id: number; title: string }
  /** An old event quest still listed as a normal world quest. */
  expired?: boolean
}
export type Quests = { quests: QuestEntry[]; questRulesVersion: number }

/** ChapterExcelConfigData's style field, an obfuscated name that changes between versions. */
const REPLAYED = "GHLBEJALIGG"
const TAGGED_MINIMUM: Record<string, number> = {
  MAINQUEST_TAG_FLOWERLAND: 17,
  MAINQUEST_TAG_SNEZ_QUEEN: 19,
  MAINQUEST_TAG_THESPIA: 26,
}
/** Sandrone's tea parties, as of 7.3. */
const TEA_PARTY_MINIMUM = 16
/** World quests that only MainQuestExcelConfigData's series field puts together, as of 7.3. */
const LINKED_SERIES_MINIMUM = 9
/** Entries with achievements; 239 as of 7.3. */
const LINKED_MINIMUM = 230
/** Titles of quests that are not played: tests, unreleased and unreferenced ones. */
const MEETING_POINT_ORDER = [
  76650, 76654, 76651, 76655, 76652, 76657, 76671, 76672, 76673, 76674, 76675, 76677, 76177, 76681,
  77137, 77187, 77650, 77652, 77671, 77672, 77677, 77227, 77678, 77241, 77226, 77251,
]

/** Some names have two spaces before the act. */
const STYLE = "HBFFDCCKNMK"
const STYLES: Record<string, QuestKind> = {
  CHAPTER_STYLE_TYPE_AQ: "archon",
  CHAPTER_STYLE_TYPE_PERSONALLINE: "story",
  // Natlan's tribal chronicles, which the game types as story quests.
  CHAPTER_STYLE_TYPE_TRIBAL: "story",
  CHAPTER_STYLE_TYPE_COOP_QUEST: "hangout",
}
/** Counts as of 7.2; fewer means a field moved or the format changed. */
const MINIMUM: Record<QuestKind, number> = { archon: 53, story: 80, world: 550, hangout: 19 }
/** Titles of quests that are not played: tests, unreleased and unreferenced ones. */
const UNUSED = /test|\u6d4b\u8bd5|\$UNRELEASED|\u65e0\u5f15\u7528|\u5e9f\u5f03/i
/** Tags of world quests that are not story: events, reputation requests, guides, anecdotes. */
const LEFT_OUT_TAGS = new Set([
  "MAINQUEST_TAG_ACTIVITY",
  "MAINQUEST_TAG_REPUTATION",
  "MAINQUEST_TAG_GUIDE",
  "MAINQUEST_TAG_ANECDOTE",
])
/**
 * World quest id blocks of time-limited events that carry no event id: 40000-49999 (Lantern Rite
 * and other events) and 79000-79999 (the summer islands, such as the Golden Apple Archipelago).
 */
const LIMITED_BLOCKS = [40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 79]
/**
 * The city of a world quest without one in the chapter table, by its id's block: every chapter
 * that names a city agrees with its first quest's block, but for a few that start elsewhere.
 */
const BLOCK_CITIES: Record<number, number> = {
  20: 1,
  21: 2,
  22: 3,
  70: 1,
  71: 2,
  72: 3,
  73: 4,
  74: 5,
  75: 6,
  76: 7,
  77: 8,
}
const CITIES = 8
/** The overview's cities' chapter icons, by city id. */
const CITY_ICONS = [
  "Mengde",
  "Liyue",
  "Inazuma",
  "Sumeru",
  "Fontaine",
  "Natlan",
  "NodKrai",
  "Snezhnaya",
]
const cityIcon = (city: number | undefined) =>
  `UI_ChapterIcon_${(city && CITY_ICONS[city - 1]) || "Common"}`
const KIND_ORDER: QuestKind[] = ["archon", "story", "world", "hangout"]
/**
 * World quests listed on their own that no one can play or that repeat another: unplayed ones
 * (310, 423, 73044, 73046), steps of 418 (419, 420, 422), a second id of a chapter's quest (73248)
 * and second and third ids of 74259 (74260, 74261).
 */
const DROPPED = new Set([310, 419, 420, 422, 423, 73044, 73046, 73248, 74260, 74261])
/** World quests of which an account can only do one: a missable one and the one replacing it, branches and endings. */
const CHOICES = [
  [20601, 70816],
  [20602, 20603],
  [70102, 75197],
  [72184, 72185],
  [76047, 76139, 76153],
  [76126, 76138], // Chance Commission or Research Spillover
]
/**
 * Cities of world quest entries, by their lowest quest id, that the game's tables give wrong or
 * none, from the wiki. The Temple of Space, in the sky over Mondstadt, counts as Mondstadt.
 */
const QUEST_CITIES: Record<number, number> = {
  418: 1,
  467: 1,
  469: 1,
  470: 1,
  13028: 4,
  23035: 4,
  70050: 2,
  70066: 2,
  70652: 2,
  70814: 2,
  70815: 2,
  70822: 2,
  70823: 2,
  71012: 1,
  76096: 1,
  76148: 1,
  76182: 5,
  76210: 1,
  [TEA_GUIDE]: 5,
  76225: 5,
}

// Lost Riches, Lantern Rite Tales and Moonlight Merriment. These old world
// quests have no activityId, so the usual limited-event filter misses them.
const EXPIRED = new Set([
  70652, 71033, 71815, 71816, 71817, 71818, 71819, 71820, 71821, 71822, 71823, 71824, 71500, 70501,
])

// Both FmtQuestRelate tables use the same field in 7.3.
const REQUIRED = "MBMBIAELMGP"

async function addPrerequisites(
  g: Game,
  entries: QuestEntry[],
  main: Map<number, Raw>,
  characters: Map<string, number>,
) {
  const [quests, chapters, hangouts, daily, overrides, characterRules] = await Promise.all([
    g.table("MainQuestFmtQuestRelateExcelConfigData.json"),
    g.table("ChapterFmtQuestRelateExcelConfigData.json"),
    g.table("CoopChapterExcelConfigData.json"),
    g.table("DailyTaskExcelConfigData.json"),
    questOverrides(g),
    characterQuests(g, characters),
  ])
  const relations = (rows: Raw[], key: string) => {
    if (!rows.some(r => Array.isArray(r[REQUIRED]))) throw new Error(`${key} quest relations moved`)
    return new Map(
      rows.map(r => {
        const ids = r[REQUIRED] ?? []
        if (!Array.isArray(ids) || !ids.every(Number.isInteger))
          throw new Error("invalid quest IDs")
        return [num(r, key), ids as number[]]
      }),
    )
  }
  const byMain = relations(quests, "mainQuestID")
  const byChapter = relations(chapters, "chapterID")
  const byId = new Map(entries.flatMap(e => e.quests.map(id => [id, e] as const)))
  for (const [id, alternatives] of VARIANTS) {
    const entry = byId.get(id)
    if (!entry || alternatives.some(other => !main.has(other) || byId.has(other)))
      throw new Error(`invalid quest variants for ${id}`)
    entry.variants = [...(entry.variants ?? []), { id, alternatives }]
  }
  const coop = new Map(hangouts.map(r => [num(r, "id"), r]))
  const commissions = new Map(daily.map(r => [num(r, "id"), r]))
  const requirement = (id: number): Requirement | undefined => {
    const step = main.get(id)
    if (!step) return
    // 311 is the hidden marker for finishing the three temples in Act I.
    const owner = byId.get(id === 311 ? 352 : id)
    const title = id === 311 ? owner?.title : tidy(plain(g.text(step.titleTextMapHash)))
    if (
      !title ||
      (id !== 311 && (UNUSED.test(g.chs(step.titleTextMapHash)) || title.includes("$HIDDEN")))
    )
      return
    const label = owner && owner.title !== title ? [owner.title, title].join(" · ") : title
    const result: Requirement = { id, title: label }
    if (step.type === "IQ") {
      const task = commissions.get(num(step, "taskID"))
      if (!task) throw new Error(`unknown commission for quest ${id}`)
      result.commissionCity = num(task, "cityId")
    }
    if (step.type === "EQ" && typeof step.activityId === "number")
      result.event = { id: step.activityId, ...EVENT_WINDOWS.get(step.activityId) }
    return result
  }
  for (const id of [...overrides.keys(), ...CLOSED_BY.keys(), ...characterRules.keys()]) {
    if (byId.get(id)?.quests[0] !== id) throw new Error(`missing quest entry for rule ${id}`)
  }
  for (const entry of entries) {
    const first = entry.quests[0]
    const chapter = entry.hangout ?? (first && main.get(first)?.chapterId)
    const ids = new Set(typeof chapter === "number" ? byChapter.get(chapter) : undefined)
    // Use the entry points of an act, never a step gated by another step
    // in the same act. Such a step is not a condition for starting the act.
    for (const id of entry.quests) {
      const needs = byMain.get(id) ?? []
      if (!needs.some(need => entry.quests.includes(need))) for (const need of needs) ids.add(need)
    }
    const needs: Requirement[][] = []
    const override = first === undefined ? undefined : overrides.get(first)
    const rule = first === undefined ? undefined : characterRules.get(first)
    if (rule) entry.character = rule.character
    const groups = new Set<number | number[]>(override ?? ids)
    for (const id of rule?.after ?? []) groups.add(id)
    for (const group of groups) {
      const alternatives = Array.isArray(group) ? group : [group]
      const found = alternatives.flatMap(id =>
        entry.quests.includes(id) ? [] : (requirement(id) ?? []),
      )
      if (
        (override || (typeof group === "number" && rule?.after.includes(group))) &&
        found.length !== alternatives.length
      )
        throw new Error(`missing prerequisite for ${first}: ${alternatives}`)
      if (found.length) needs.push(found)
    }
    const cutoff = first && CLOSED_BY.get(first)
    if (cutoff) {
      const blocker = requirement(cutoff)
      if (!blocker) throw new Error(`unknown cutoff ${cutoff}`)
      entry.closedBy = blocker
    }
    if (entry.hangout) {
      const conditions = coop.get(entry.hangout)?.unlockCond ?? []
      for (const c of list(conditions, "hangout conditions")) {
        if (c.condType !== "COOP_COND_CHAPTER_END_ALL_FINISH" || !Array.isArray(c.args)) continue
        const [id] = c.args
        const previous = entries.find(e => e.hangout && e.hangout === id)
        if (previous?.hangout)
          needs.push([{ id: previous.hangout, title: previous.title, hangout: true }])
      }
    }
    if (needs.length) entry.prerequisites = needs
    if (first && EXPIRED.has(first)) entry.expired = true
  }
}

/** Some names have two spaces before the act. */
const tidy = (name: string) => name.replace(/\s+/g, " ").trim()

/** An act's number after its series' name in Chinese: first act, prelude, finale, part two and so on. */
const ACT_NUMBER =
  /[\s\u00b7]*(\u7b2c[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341]+[\u5e55\u7ae0]|\u5e8f[\u5e55\u7ae0\u66f2\u594f]|\u5e55\u95f4|\u7ec8\u7ae0|\u5c3e\u58f0|\u5176[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341]+)$/
const DIGITS = "\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d"
/** A Chinese number up to ninety-nine. */
const chineseNumber = (text: string) => {
  const [tens = "", ones = ""] = text.includes("\u5341") ? text.split("\u5341") : ["", text]
  const digit = (d: string, none: number) => (d ? DIGITS.indexOf(d) + 1 : none)
  return digit(tens, text.includes("\u5341") ? 1 : 0) * 10 + digit(ones, 0)
}
/** Where an act comes in its series by its Chinese number: undefined for an interlude. */
function actRank(act: string) {
  const number = ACT_NUMBER.exec(act)?.[1] ?? ""
  if (number.startsWith("\u5e8f")) return 0
  if (number === "\u7ec8\u7ae0") return 100
  if (number === "\u5c3e\u58f0") return 101
  const counted = /^[\u7b2c\u5176](.+?)[\u5e55\u7ae0]?$/.exec(number)?.[1]
  return counted ? chineseNumber(counted) : undefined
}

/** Where an English act or title goes on past its series' name, as in "Leroy: Dying Flash". */
const SEPARATOR = /:| - | \(/g

/** The English series name in an act, up to its last separator, or in a title, up to its first. */
const englishSeries = (e: QuestEntry) => {
  const name = e.act ?? e.title
  const at = [...name.matchAll(SEPARATOR)].map(m => m.index)
  return name.slice(0, (e.act ? at.at(-1) : at[0]) ?? name.length).trim()
}

/**
 * Names the series of entries of one kind, grouped by their Chinese act without its number or a
 * world quest's Chinese title before its middle dot: in English, by the name most of them give.
 */
function nameSeries(entries: QuestEntry[], chinese: Map<QuestEntry, string>, inChinese: boolean) {
  const groups = new Map<string, QuestEntry[]>()
  for (const e of entries) {
    const name = chinese.get(e)
    if (!name) continue
    const key = `${e.kind}:${name}`
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  for (const [key, members] of groups) {
    if (members.length < 2) continue
    const counts = new Map<string, number>()
    for (const e of members) counts.set(englishSeries(e), (counts.get(englishSeries(e)) ?? 0) + 1)
    const [english = ""] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))
    const series = inChinese ? key.slice(key.indexOf(":") + 1) : english
    if (!series) throw new Error(`no name for the series of "${members[0]?.title}"`)
    for (const e of members) e.series = series
  }
}

/**
 * Puts each series' entries in their acts' order, in the places they take in the list, where all
 * the acts have a number: world quest chapters come in id order, which a finale can come early in.
 */
function nameLinked(entries: QuestEntry[], mainById: Map<number, Raw>) {
  const groups = new Map<unknown, QuestEntry[]>()
  for (const e of entries) {
    const link = mainById.get(e.quests[0] ?? 0)?.series
    if (e.kind !== "world" || e.series || !link) continue
    groups.set(link, [...(groups.get(link) ?? []), e])
  }
  const linked = [...groups.values()].filter(members => members.length > 1)
  for (const members of linked) for (const e of members) e.series = members[0]?.title
  const found = linked.flat().length
  if (found < LINKED_SERIES_MINIMUM)
    throw new Error(`only ${found} linked world quests, expected ${LINKED_SERIES_MINIMUM}`)
}

/**
 * Puts each series' entries in their ranks' order, in the places they take in the list, where all
 * of them have one: world quest chapters come in id order, which a finale can come early in.
 */
function orderSeries(entries: QuestEntry[], rankOf: (e: QuestEntry) => number | undefined) {
  const places = new Map<string, number[]>()
  entries.forEach((e, i) => {
    if (e.series)
      places.set(`${e.kind}:${e.series}`, [...(places.get(`${e.kind}:${e.series}`) ?? []), i])
  })
  for (const at of places.values()) {
    const ranked = at.map(i => ({
      e: entries[i] as QuestEntry,
      rank: rankOf(entries[i] as QuestEntry),
    }))
    if (ranked.some(r => r.rank === undefined)) continue
    ranked.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    at.forEach((i, n) => {
      entries[i] = (ranked[n] as { e: QuestEntry }).e
    })
  }
}

/**
 * The Archon Quests' and story quests' acts from ChapterExcelConfigData's style, in the table's
 * order; then the world quests, in id order, one entry per chapter where they have one; then the
 * hangouts. Hidden, unplayed, repeatable and time-limited quests are left out.
 */
export async function buildQuests(g: Game, characters: Map<string, number>): Promise<Quests> {
  const [mainQuests, chapters, achievements, moonTasks] = await Promise.all([
    g.table("MainQuestExcelConfigData.json"),
    g.table("ChapterExcelConfigData.json"),
    g.table("AchievementExcelConfigData.json"),
    g.table("FlowerLandReputationTaskExcelConfigData.json"),
  ])
  if (!chapters.some(row => STYLE in row)) throw new Error("ChapterExcelConfigData's style moved")
  if (!mainQuests.some(row => row[REPLAYED] === true))
    throw new Error("MainQuestExcelConfigData's mark of replayed quests moved")
  const played = (row: Raw) => {
    const title = g.chs(row.titleTextMapHash)
    return row.showType !== "QUEST_HIDDEN" && title !== "" && !UNUSED.test(title) && !row.repeatable
  }
  const byChapter = new Map<number, Raw[]>()
  for (const row of mainQuests) {
    if (row.chapterId === undefined || !played(row)) continue
    const id = num(row, "chapterId")
    byChapter.set(id, [...(byChapter.get(id) ?? []), row])
  }
  const mainById = new Map(mainQuests.map(row => [num(row, "id"), row]))
  const describe = (id: number | undefined) => {
    const hash = id === undefined ? undefined : mainById.get(id)?.descTextMapHash
    const desc = typeof hash === "number" ? tidy(plain(g.text(hash))) : ""
    return desc ? { desc } : {}
  }
  const chinese = new Map<QuestEntry, string>()
  const acts = new Map<QuestEntry, string>()
  const seriesKey = (kind: QuestKind, act: string, title: string) =>
    act
      ? act.replace(ACT_NUMBER, "")
      : kind === "world" && title.includes("\u00b7")
        ? title.split("\u00b7")[0]
        : ""
  const city = (row: Raw, ids: number[]) => {
    const set = QUEST_CITIES[Math.min(...ids)]
    if (set !== undefined) return set
    const id = typeof row.cityId === "number" ? row.cityId : undefined
    if (id !== undefined && id >= 1 && id <= CITIES) return id
    return BLOCK_CITIES[Math.floor(Math.min(...ids) / 1000)]
  }
  const entry = (kind: QuestKind, chapter: Raw, ids: number[]): QuestEntry => {
    const act = tidy(g.text(chapter.chapterNumTextMapHash))
    const title = tidy(g.text(chapter.chapterTitleTextMapHash))
    if (!title) throw new Error(`quest chapter ${chapter.id} has no title`)
    const where = kind === "hangout" ? undefined : city(chapter, ids)
    const begin = ids.includes(Number(chapter.beginQuestId)) ? Number(chapter.beginQuestId) : ids[0]
    const made: QuestEntry = {
      kind,
      ...(act ? { act } : {}),
      title,
      ...(where ? { city: where } : {}),
      quests: kind === "hangout" ? [] : ids,
      ...(kind === "hangout" ? { hangout: num(chapter, "id") } : {}),
      ...describe(begin),
      icon:
        typeof chapter.chapterIcon === "string" && !/^$|_None$/.test(chapter.chapterIcon)
          ? chapter.chapterIcon
          : cityIcon(where),
    }
    const actChinese = tidy(g.chs(chapter.chapterNumTextMapHash))
    const key = seriesKey(kind, actChinese, tidy(g.chs(chapter.chapterTitleTextMapHash)))
    if (key) chinese.set(made, key)
    if (actChinese) acts.set(made, actChinese)
    return made
  }

  const unused = (chapter: Raw) => UNUSED.test(g.chs(chapter.chapterTitleTextMapHash))
  const entries: QuestEntry[] = []
  for (const chapter of chapters) {
    if (unused(chapter)) continue
    const kind = STYLES[String(chapter[STYLE])]
    const ids = (byChapter.get(num(chapter, "id")) ?? []).map(row => num(row, "id"))
    if (kind && ids.length > 0) entries.push(entry(kind, chapter, ids))
  }

  const world = (row: Raw) =>
    row.type === "WQ" &&
    played(row) &&
    (row.activityId === undefined || row.mainQuestTag === "MAINQUEST_TAG_RESIDENT_ACTIVITY") &&
    // Sandrone's playable introduction grants the tea table required for every invitation.
    (row.id === TEA_GUIDE || !LEFT_OUT_TAGS.has(String(row.mainQuestTag))) &&
    !LIMITED_BLOCKS.includes(Math.floor(num(row, "id") / 1000))
  const chapterById = new Map(chapters.map(row => [num(row, "id"), row]))
  const worldEntries: { first: number; entry: QuestEntry }[] = []
  const series = new Map<number, number[]>()
  for (const row of mainQuests) {
    if (!world(row)) continue
    const id = num(row, "id")
    if (id === 71049) continue // The alternate introduction to The Chasm.
    const chapter = row.chapterId === undefined ? undefined : chapterById.get(num(row, "chapterId"))
    if (chapter && chapter.activityId === undefined) {
      series.set(num(chapter, "id"), [...(series.get(num(chapter, "id")) ?? []), id])
      continue
    }
    if (chapter) continue
    const where = QUEST_CITIES[id] ?? BLOCK_CITIES[Math.floor(id / 1000)]
    const title = tidy(g.text(row.titleTextMapHash))
    const made: QuestEntry = {
      kind: "world",
      title,
      ...(where ? { city: where } : {}),
      quests: [id],
      ...describe(id),
      icon: cityIcon(where),
    }
    const key = seriesKey("world", "", tidy(g.chs(row.titleTextMapHash)))
    if (key) chinese.set(made, key)
    if (!DROPPED.has(id)) worldEntries.push({ first: id, entry: made })
  }
  // Some single-quest chapters (e.g. Palace Maid's Discipline) repeat the
  // series title. Their individual names are in the main quest table.
  const sharedTitles = new Map<string, { item: QuestEntry; title: string }[]>()
  for (const [id, ids] of series) {
    const chapter = chapterById.get(id)
    if (!chapter || unused(chapter)) continue
    // A world quest in an Archon act's chapter, such as an interlude's epilogue, is the act's.
    if (STYLES[String(chapter[STYLE])]) continue
    const first = Math.min(...ids)
    const item = entry("world", chapter, ids)
    // Theater schedules are replayable. The parent quest ends after one ending.
    if (id === 10284) {
      if (first !== 77000) throw new Error("missing theater quest")
      item.progressOnly = ids.filter(step => step !== 77000)
      item.quests = [77000]
    }
    worldEntries.push({ first, entry: item })
    const quest = mainById.get(first)
    if (
      ids.length === 1 &&
      !item.act &&
      !chinese.has(item) &&
      typeof quest?.series === "number" &&
      quest.series > 0
    ) {
      const key = `${quest.series}:${tidy(g.chs(chapter.chapterTitleTextMapHash))}`
      const title = tidy(g.text(quest.titleTextMapHash))
      sharedTitles.set(key, [...(sharedTitles.get(key) ?? []), { item, title }])
    }
  }
  for (const group of sharedTitles.values()) {
    if (group.length < 2) continue
    const seriesTitle = group[0]?.item.title
    for (const { item, title } of group) {
      if (!title) throw new Error(`missing quest title in ${seriesTitle}`)
      item.series = seriesTitle
      item.title = title
    }
  }
  worldEntries.sort((a, b) => a.first - b.first)
  entries.push(...worldEntries.map(({ entry }) => entry))
  const orders: Record<string, number[]> = {
    MAINQUEST_TAG_FLOWERLAND: moonTasks.map(row => Math.floor(num(row, "startQuestId") / 100)),
    MAINQUEST_TAG_THESPIA: MEETING_POINT_ORDER,
  }
  const ranks = new Map<QuestEntry, number>()
  for (const [tag, name] of Object.entries(questSeries)) {
    const tagged = worldEntries.filter(({ first }) => mainById.get(first)?.mainQuestTag === tag)
    if (tagged.length < (TAGGED_MINIMUM[tag] ?? 0))
      throw new Error(`only ${tagged.length} quests of ${tag}, expected ${TAGGED_MINIMUM[tag]}`)
    const order = orders[tag] ?? []
    for (const { first, entry } of tagged) {
      entry.series = g.manual(name)
      // The tag wins over the title.
      chinese.delete(entry)
      // Those the order does not know, or all where there is none, stay in id order at the end.
      const at = order.indexOf(first)
      ranks.set(entry, at < 0 ? order.length : at)
    }
  }
  const unknownHost = teaParties.needs.characters?.find(key => !characters.has(key))
  if (unknownHost) throw new Error(`tea parties need ${unknownHost}, not a character`)
  const tea = worldEntries.filter(({ first }) => {
    const shown = mainById.get(first)?.specialShowRewardId
    return Array.isArray(shown) && shown.some(s => s?.id === teaParties.item)
  })
  if (tea.length < TEA_PARTY_MINIMUM)
    throw new Error(`only ${tea.length} tea parties, expected ${TEA_PARTY_MINIMUM}`)
  for (const { entry } of tea) {
    if (entry.series) throw new Error(`tea party "${entry.title}" is in another series`)
    entry.series = g.manual(teaParties.series)

    chinese.delete(entry)
  }
  nameSeries(entries, chinese, g.text === g.chs)
  nameLinked(entries, mainById)
  entries.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  orderSeries(entries, e => ranks.get(e) ?? actRank(acts.get(e) ?? ""))

  const single = new Map(entries.flatMap(e => (e.quests.length === 1 ? [[e.quests[0], e]] : [])))
  for (const id of DROPPED)
    if (!mainById.has(id) || single.has(id)) throw new Error(`world quest ${id} is not dropped`)
  const firsts = new Set(entries.flatMap(e => (e.kind === "world" ? [Math.min(...e.quests)] : [])))
  for (const id of Object.keys(QUEST_CITIES).map(Number))
    if (!firsts.has(id)) throw new Error(`world quest ${id} of a city does not start an entry`)
  for (const ids of CHOICES) {
    const members = ids.map(id => single.get(id))
    const [first] = members
    // The block-guessed city is wrong for some branches; the first quest's holds for them all.
    for (const e of members) {
      if (!e || !first || e.series)
        throw new Error(`world quest choice ${ids} is not single quests`)
      e.choice = ids[0]
      if (first.city) e.city = first.city
      e.icon = first.icon
    }
  }

  for (const kind of Object.keys(MINIMUM) as QuestKind[]) {
    const found = entries.filter(e => e.kind === kind).length
    if (found < MINIMUM[kind])
      throw new Error(`only ${found} ${kind} quests, expected ${MINIMUM[kind]}`)
  }
  await addPrerequisites(g, entries, mainById, characters)
  // Keep IDs and original notes addressable, but not in the collectible total.
  const nonStory = new Set([73246, 76083, 76084, 76085, 76086, 76678])
  for (const e of entries) {
    const first = e.quests[0]
    if (!first) continue
    if (nonStory.has(first) || mainById.get(first)?.[REPLAYED] === true) e.archived = true
    if (e.quests.length > 1)
      e.parts = e.quests.map(id => tidy(g.text(mainById.get(id)?.titleTextMapHash)))
    const needs = questNeeds[first]
    if (needs?.wait) e.wait = needs.wait
    if (!e.character && needs?.characters)
      e.character = {
        keys: needs.characters,
        all: !needs.any,
        level: needs.level,
        friendship: needs.friendship,
      }
  }
  const given = achievements
    .filter(listedAchievement)
    .map(row => ({ id: num(row, "id"), quests: triggerQuests(row) }))
  for (const e of entries) {
    const ids = given.filter(a => a.quests.some(id => e.quests.includes(id))).map(a => a.id)
    if (ids.length > 0) e.achievements = ids
  }
  const linked = entries.filter(e => e.achievements).length
  if (linked < LINKED_MINIMUM)
    throw new Error(`only ${linked} quests with achievements, expected ${LINKED_MINIMUM}`)

  return { quests: entries, questRulesVersion: 4 }
}

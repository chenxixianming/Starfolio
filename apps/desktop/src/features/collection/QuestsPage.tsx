// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronRight, Split } from "lucide-react"
import { useEffect, useId, useMemo, useState } from "react"
import { Bar } from "@/components/Bar"
import { CheckboxField } from "@/components/CheckboxField"
import { ColumnHeader } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine, EmptyState } from "@/components/EmptyState"
import { FilterChip } from "@/components/FilterChip"
import { Fold } from "@/components/Fold"
import { GlyphIcon } from "@/components/GlyphIcon"
import { Panel } from "@/components/Panel"
import { RollingNumber } from "@/components/RollingNumber"
import { SearchBox } from "@/components/SearchBox"
import { ShownCount } from "@/components/ShownCount"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { questNoteKey } from "@/domain/collectionNotes"
import { CITIES } from "@/domain/overviewData"
import {
  type CharacterGroup,
  characterGroups,
  listedQuests,
  QUEST_KINDS,
  type QuestItem,
  type QuestRow,
  type QuestStatus,
  type QuestView,
  questCatalog,
  questItems,
  questView,
} from "@/domain/quests"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime, formatNumber } from "@/lib/format"
import { navigate } from "@/lib/route"
import { type SortValues, sortRows } from "@/lib/sortRows"
import { useCurrentAccount } from "@/stores/accountStore"
import { useAchievementListStore } from "@/stores/achievementListStore"
import { type QuestSortKey, useQuestListStore } from "@/stores/questListStore"
import { CollectionNotes, NoteButton, NotePreview, useCollectionNotes } from "./CollectionNotes"
import { GuideSearchButton } from "./GuideSearchButton"
import { AccountNotices, BackLink, PARTS } from "./parts"

const t = text.questPage
const PENDING = ["eligible", "missing", "insufficient", "unknown"] as const
const STATUSES: QuestStatus[] = ["todo", "upcoming", "progress", "done", "missed", "unavailable"]
const SORT_VALUES: SortValues<QuestItem, QuestSortKey> = {
  name: i => i.series ?? i.rows[0]?.info.title,
  city: i => i.city,
  progress: i => (i.total > 0 ? i.done / i.total : undefined),
  status: i => (i.status ? STATUSES.indexOf(i.status) : undefined),
}
/** Arrow, name, city, progress and status. */
const GRID = "grid grid-cols-[14px_minmax(0,1fr)_96px_72px_96px] items-center gap-x-3"
const STATUS_TONES: Record<QuestStatus, string> = {
  done: "text-(--ok)",
  progress: "text-(--warn)",
  todo: "text-muted",
  upcoming: "text-(--accent-text)",
  missed: "text-(--warn)",
  unavailable: "text-muted",
}
const cityName = (id: number | undefined) =>
  CITIES.find(city => city.id === id)?.name ?? text.number.missing

/** The Archon Quests, story quests, world quests and hangouts, and which the account has done. */
export function QuestsPage() {
  const { snapshot, account } = useCurrentAccount()
  const [now, setNow] = useState(Date.now)
  const view = useMemo(() => (account ? questView(account, now) : undefined), [account, now])
  const refreshAt = view?.refreshAt
  useEffect(() => {
    if (refreshAt === undefined) return
    // A hidden page can resume after the deadline. Longer delays overflow
    // the browser's signed 32-bit timer, so wake early for distant events.
    const refresh = () => setNow(Date.now())
    const resume = () => {
      if (Date.now() >= refreshAt) refresh()
    }
    const wakeAt = Math.min(refreshAt, now + 2_147_483_647)
    const timer = setTimeout(refresh, Math.max(0, wakeAt - Date.now()))
    window.addEventListener("focus", resume)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("focus", resume)
    }
  }, [refreshAt, now])
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 p-6">
      <BackLink />
      <div className="flex flex-col gap-0.5">
        <h1 className="font-semibold text-[20px] leading-[1.3]">{t.title}</h1>
        {snapshot && view && (
          <span className="text-[12px] text-muted tabular">
            {[
              t.summary(view.catalog.length),
              text.characters.snapshotAt(formatDateTime(snapshot.takenAt)),
            ].join(" · ")}
          </span>
        )}
      </div>
      <AccountNotices />
      {account && !view && <EmptyState>{t.notRead}</EmptyState>}
      {view && <Stats view={view} />}
      {view && (
        <CollectionNotes>
          <Toolbar view={view} />
          <Table view={view} />
        </CollectionNotes>
      )}
    </div>
  )
}

function Stats({ view }: { view: QuestView }) {
  return (
    <Panel
      aria-label={t.stats}
      className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 p-4"
    >
      {QUEST_KINDS.map(kind => {
        const of = view.kinds[kind]
        return (
          <div key={kind} className="flex flex-col gap-1.5">
            <span className="text-[12px] text-muted">{t.kinds[kind]}</span>
            {of ? (
              <>
                <span className="font-semibold text-[20px] tabular">
                  <RollingNumber value={of.done} />{" "}
                  <span className="font-normal text-[14px] text-muted">
                    / {formatNumber(of.total)}
                  </span>
                </span>
                <Bar value={of.total > 0 ? of.done / of.total : 0} className="h-1.5" />
                {kind === "hangout" && view.endings && (
                  <span className="text-[12px] text-muted tabular">
                    {t.endings(view.endings.claimed, view.endings.total)}
                  </span>
                )}
              </>
            ) : (
              <span className="font-semibold text-[20px]">{t.hangoutsNotRead}</span>
            )}
          </div>
        )
      })}
    </Panel>
  )
}

function Toolbar({ view }: { view: QuestView }) {
  const kind = useQuestListStore(s => s.kind)
  const pendingGroup = useQuestListStore(s => s.pendingGroup)
  const city = useQuestListStore(s => s.city)
  const status = useQuestListStore(s => s.status)
  const query = useQuestListStore(s => s.query)
  const onlyNoted = useQuestListStore(s => s.onlyNoted)
  const notes = useCollectionNotes()
  const { setKind, setPendingGroup, setQuery, setOnlyNoted } = useQuestListStore.getState()
  const catalog = questCatalog(view, { onlyNoted, notes })
  const characterCount = catalog.filter(r => r.character).length
  const filters = { kind, city, status, query, notes, onlyNoted }
  const pending =
    kind === "character" && (status.length === 0 || status.includes("todo"))
      ? listedQuests(view, { ...filters, status: "todo" })
      : undefined
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <fieldset aria-label={t.kindLabel} className="flex flex-wrap gap-1.5">
        <FilterChip pressed={kind === "all"} onPress={() => setKind("all")}>
          {t.all}
        </FilterChip>
        {QUEST_KINDS.map(k => {
          const of = view.kinds[k]
          return (
            <FilterChip key={k} pressed={kind === k} onPress={() => setKind(k)}>
              {t.kinds[k]}
              {of && <span className="tabular opacity-70">{t.progress(of.done, of.total)}</span>}
            </FilterChip>
          )
        })}
        <FilterChip pressed={kind === "character"} onPress={() => setKind("character")}>
          {t.character.label}
          <span className="tabular opacity-70">{formatNumber(characterCount)}</span>
        </FilterChip>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} label={t.search} onChange={setQuery} />
        <CheckboxField
          checked={onlyNoted}
          label={text.collection.notes.only}
          onChange={setOnlyNoted}
        />
        <ShownCount
          shown={listedQuests(view, { ...filters, pendingGroup }).length}
          total={kind === "character" ? characterCount : catalog.length}
          format={t.shown}
        />
      </div>
      {pending && (
        <fieldset
          aria-label={t.character.groupLabel}
          className="flex w-full flex-wrap items-center gap-1.5"
        >
          <span className="mr-1.5 text-[12px] text-muted">{t.status.todo}</span>
          {PENDING.map(group => {
            const count = pending.filter(r => r.character?.status === group).length
            if (group === "unknown" && !count && group !== pendingGroup) return null
            return (
              <FilterChip
                key={group}
                pressed={group === pendingGroup}
                onPress={() => setPendingGroup(group === pendingGroup ? undefined : group)}
              >
                {t.character[group]}
                <span className="tabular opacity-70">{formatNumber(count)}</span>
              </FilterChip>
            )
          })}
        </fieldset>
      )}
    </div>
  )
}

function Table({ view }: { view: QuestView }) {
  const kind = useQuestListStore(s => s.kind)
  const pendingGroup = useQuestListStore(s => s.pendingGroup)
  const city = useQuestListStore(s => s.city)
  const status = useQuestListStore(s => s.status)
  const query = useQuestListStore(s => s.query)
  const sort = useQuestListStore(s => s.sort)
  const open = useQuestListStore(s => s.open)
  const onlyNoted = useQuestListStore(s => s.onlyNoted)
  const notes = useCollectionNotes()
  const items = useMemo(
    () =>
      sortRows(
        questItems(view, { kind, pendingGroup, city, status, query, notes, onlyNoted }),
        sort,
        SORT_VALUES,
      ),
    [view, kind, pendingGroup, city, status, query, sort, notes, onlyNoted],
  )
  const store = useQuestListStore.getState()
  const sortBy = (key: QuestSortKey) => ({ key, sort, onSort: store.setSort })
  const cities = [
    ...CITIES.map(c => ({ value: String(c.id), label: c.name })),
    { value: "other", label: t.other },
  ]
  const statuses = [...STATUSES.map(value => ({ value, label: t.status[value] ?? value }))]
  const searching = query.trim() !== ""
  return (
    <Panel className="gap-0 p-2 text-[13px]">
      <div className={cn(GRID, "px-2.5")}>
        <ColumnHeader
          asDiv
          label={t.columns.name}
          className="col-span-2 px-0"
          sortBy={sortBy("name")}
        />
        <ColumnHeader
          asDiv
          label={t.columns.city}
          className="px-0"
          sortBy={sortBy("city")}
          filterBy={{ picks: city, all: t.all, options: cities, onPick: store.setCity }}
        />
        <ColumnHeader
          asDiv
          end
          label={t.columns.progress}
          className="px-0"
          sortBy={{ ...sortBy("progress"), firstDesc: true }}
        />
        <ColumnHeader
          asDiv
          end
          label={t.columns.status}
          className="px-0"
          sortBy={sortBy("status")}
          filterBy={{
            picks: status,
            all: t.all,
            options: statuses,
            onPick: store.setStatus,
          }}
        />
      </div>
      {kind === "character" ? (
        <CharacterSections
          items={items}
          expand={searching || onlyNoted || status.length > 0 || city.length > 0}
          statusSort={sort?.key === "status"}
        />
      ) : (
        items.map(item =>
          item.series ? (
            <SeriesLines
              key={item.key}
              item={item}
              tagged={kind === "all"}
              opened={searching || onlyNoted || open.has(item.key)}
              onToggle={() => store.toggle(item.key)}
            />
          ) : item.choice ? (
            <ChoiceLines key={item.key} item={item} tagged={kind === "all"} />
          ) : (
            item.rows[0] && <QuestLine key={item.key} row={item.rows[0]} tagged={kind === "all"} />
          ),
        )
      )}
      {items.length === 0 && (
        <EmptyLine
          action={<ClearFilters onPress={store.reset} />}
          className="border-border border-t px-2.5"
        >
          {t.noMatch}
        </EmptyLine>
      )}
    </Panel>
  )
}

const GROUP_ORDER: CharacterGroup[] = [
  ...PENDING,
  "progress",
  "upcoming",
  "done",
  "missed",
  "unavailable",
]

export function CharacterSections({
  items,
  expand,
  statusSort,
}: {
  items: readonly QuestItem[]
  expand: boolean
  statusSort?: boolean
}) {
  const groups = characterGroups(items)
  const order = statusSort ? [...groups.keys()] : GROUP_ORDER
  return (
    <>
      {groups.has("eligible") && (
        <p className="border-border border-t px-2.5 py-2 text-[12px] text-muted">
          {t.character.hint}
        </p>
      )}
      {order.map(group => {
        const rows = groups.get(group)
        if (!rows) return null
        const folded =
          !expand && (group === "done" || group === "missed" || group === "unavailable")
        return (
          <CharacterSection
            key={group + String(folded)}
            group={group}
            rows={rows}
            folded={folded}
          />
        )
      })}
    </>
  )
}

function CharacterSection({
  group,
  rows,
  folded,
}: {
  group: CharacterGroup
  rows: QuestRow[]
  folded: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(!folded)
  const label =
    group === "eligible" || group === "missing" || group === "insufficient" || group === "unknown"
      ? t.character[group]
      : t.status[group]
  return (
    <section className="border-border border-t">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(value => !value)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] bg-surface-secondary px-2.5 py-2 text-left font-medium hover:bg-default/60"
      >
        <ChevronRight
          aria-hidden
          className={cn("mg-fold-arrow size-3.5 text-muted", open && "rotate-90")}
        />
        {label}
        <Tag tone={group === "eligible" ? "ok" : "default"} className="tabular">
          {formatNumber(rows.length)}
        </Tag>
      </button>
      <Fold id={id} open={open}>
        {rows.map(row => (
          <QuestLine key={questNoteKey(row.info)} row={row} />
        ))}
      </Fold>
    </section>
  )
}

type SeriesProps = { item: QuestItem; tagged: boolean; opened: boolean; onToggle: () => void }

/** A series' line, which opens to the entries of it the filters keep. */
function SeriesLines({ item, tagged, opened, onToggle }: SeriesProps) {
  const id = useId()
  const notes = useCollectionNotes()
  const noted = item.rows.filter(row => notes.has(questNoteKey(row.info))).length
  return (
    <div className="border-border border-t">
      <button
        type="button"
        aria-expanded={opened}
        aria-controls={id}
        onClick={onToggle}
        className={cn(
          GRID,
          "w-full cursor-pointer rounded-[8px] px-2.5 py-2 text-left transition-colors duration-200 ease-[ease] hover:bg-default/60 motion-reduce:transition-none",
          item.status === "done" && "text-muted",
        )}
      >
        <ChevronRight
          aria-hidden
          className={cn("mg-fold-arrow size-3.5 text-muted", opened && "rotate-90")}
        />
        <span className="flex min-w-0 items-center gap-2.5 font-medium">
          {item.rows[0] && <ChapterIcon icon={item.rows[0].info.icon} />}
          {item.series}
          {tagged && <KindTag kind={item.kind} />}
          {noted > 0 && <Tag tone="accent">{text.collection.notes.count(noted)}</Tag>}
        </span>
        <Cells item={item} />
      </button>
      <Fold open={opened} id={id}>
        {item.rows.map(row => (
          <QuestLine key={row.info.hangout ?? row.info.quests[0]} row={row} nested />
        ))}
      </Fold>
    </div>
  )
}

/** A choice's line, its quests always shown under it, one of which counts as all. */
function ChoiceLines({ item, tagged }: { item: QuestItem; tagged: boolean }) {
  return (
    <div className="border-border border-t">
      <div className={cn(GRID, "px-2.5 py-2", item.status === "done" && "text-muted")}>
        <Split aria-hidden className="size-3.5 text-muted" />
        <span className="min-w-0 font-medium">
          {t.choice}
          {tagged && <KindTag kind={item.kind} />}
        </span>
        <Cells item={item} />
      </div>
      {item.rows.map(row => (
        <QuestLine key={row.info.quests[0]} row={row} nested choice />
      ))}
    </div>
  )
}

type LineProps = { row: QuestRow; tagged?: boolean; nested?: boolean; choice?: boolean }

/** The title, guide and known quest conditions for one entry. */
export function QuestLine({ row, tagged = false, nested = false, choice = false }: LineProps) {
  const { info } = row
  const note = { id: questNoteKey(info), title: info.title, detail: info.act ?? info.series }
  const passed = row.status === "missed" || row.status === "unavailable"
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const needs = row.prerequisites
  const met = needs?.filter(group => group.some(q => q.status === "done")).length ?? 0
  const hint = t.hints[info.quests[0] ?? 0]
  const reason =
    row.status === "upcoming" && row.opensAt
      ? t.opensAt(formatDateTime(row.opensAt))
      : info.expired || row.eventEnded
        ? t.expired
        : row.blockedBy && t.blockedBy(row.blockedBy)
  return (
    <div
      className={cn(
        GRID,
        "border-border border-t px-2.5 py-1.5",
        (row.status === "done" || passed) && "text-muted",
      )}
    >
      <span />
      <span
        className={cn(
          "flex min-w-0 items-center gap-2.5",
          nested && "pl-4",
          choice && "ml-1 border-muted/50 border-l border-dashed pl-3",
        )}
      >
        <ChapterIcon icon={info.icon} />
        <span className="flex min-w-0 flex-col">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className={cn("min-w-0", passed && "line-through")}>
              {info.act && <span className="mr-2 text-muted">{info.act}</span>}
              {info.title}
              {tagged && <KindTag kind={info.kind} />}
            </span>
            <GuideSearchButton title={info.title} />
            <NoteButton {...note} />
            {info.wait && (
              <Tip content={t.waitTip[info.wait]} tabIndex={0}>
                <Tag>{t.wait[info.wait]}</Tag>
              </Tip>
            )}
            {row.achievements && (
              <Tip content={t.openAchievements}>
                <button
                  type="button"
                  className="cursor-pointer text-(--accent-text) text-[12px] hover:underline"
                  onClick={() => {
                    useAchievementListStore.getState().find(info.title)
                    navigate("collection", PARTS.achievements)
                  }}
                >
                  {row.achievements[0]?.done === undefined
                    ? t.achievementCount(row.achievements.length)
                    : t.achievements(
                        row.achievements.filter(a => a.done).length,
                        row.achievements.length,
                      )}
                </button>
              </Tip>
            )}
            {needs && needs.length > 0 && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={id}
                aria-label={t.requirementLabel(info.title)}
                onClick={() => setExpanded(open => !open)}
                className="flex flex-none cursor-pointer items-center gap-1 whitespace-nowrap rounded-[5px] px-1 py-0.5 text-(--accent-text) text-[12px] tabular hover:bg-default/60"
              >
                <ChevronRight
                  aria-hidden
                  className={cn("mg-fold-arrow size-3", expanded && "rotate-90")}
                />
                {t.prerequisites} {t.progress(met, needs.length)}
              </button>
            )}
          </span>
          {row.character && <CharacterConditions row={row} />}
          {row.parts && row.parts.length > 1 && (
            <details className="mt-0.5 text-[12px]">
              <summary className="cursor-pointer text-(--accent-text)">
                {t.parts(info.title)} · {t.progress(row.done, row.total)}
              </summary>
              <ol className="mt-1 space-y-1 border-l border-border pl-3">
                {row.parts.map(part => (
                  <li
                    key={part.id}
                    className={cn(
                      "flex items-baseline gap-2",
                      part.status === "done" ? "text-muted" : "text-foreground",
                    )}
                  >
                    <span className="shrink-0 tabular">{t.status[part.status]}</span>
                    <span>{part.name || String(part.id)}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
          {info.desc && (
            <Tip content={info.desc} className="block truncate text-[12px] text-muted">
              {info.desc}
            </Tip>
          )}
          <NotePreview {...note} />
        </span>
      </span>
      <Cells
        item={{
          key: "",
          kind: info.kind,
          rows: [row],
          city: info.city,
          status: row.status,
          done: row.done,
          total: info.kind === "hangout" || row.total > 1 ? row.total : 0,
        }}
        reason={reason}
      />
      {needs && needs.length > 0 && (
        <div className="col-start-2 col-end-[-1]">
          <Fold
            id={id}
            open={expanded}
            className="flex flex-col gap-1.5 rounded-lg bg-surface-secondary px-3 py-2 text-[12px]"
          >
            {needs.map(group => (
              <div key={group[0]?.id}>
                {group.length > 1 && (
                  <span className="text-muted">
                    {group[0]?.commissionCity ? t.commissionGroup : t.anyOf}
                  </span>
                )}
                {group.map(q => (
                  <div key={q.id} className="flex items-center justify-between gap-3 py-0.5">
                    <span className="text-foreground">
                      {q.commissionCity && (
                        <Tag className="mr-2">{t.commission(cityName(q.commissionCity))}</Tag>
                      )}
                      {q.title}
                      {q.commissionCity && t.commissionVariants[q.id]}
                    </span>
                    <span className={cn("flex-none", q.status && STATUS_TONES[q.status])}>
                      {q.status
                        ? t.status[q.status]
                        : q.commissionCity
                          ? t.commissionUnknown
                          : t.statusNotRead}
                    </span>
                  </div>
                ))}
              </div>
            ))}
            {hint && <span>{hint}</span>}
            {needs.some(group => group.some(q => q.commissionCity)) && (
              <span className="text-muted">{t.commissionHistory}</span>
            )}
            <span className="text-muted">{t.conditions}</span>
          </Fold>
        </div>
      )}
    </div>
  )
}

function CharacterConditions({ row }: { row: QuestRow }) {
  const { character, info, status } = row
  const rule = info.character
  if (!character || !rule) return null
  const c = t.character
  const pending = status === "todo"
  const names = character.members.map(member => {
    const details = [member.name]
    if (pending && member.owned === false) details.push(c.notOwned)
    if (pending && member.owned && character.members.length > 1) details.push(c.owned)
    const metric = (value: number | undefined, required: number) =>
      pending && member.owned ? `${value ?? "?"}/${required}` : `≥ ${required}`
    if (rule.level) details.push(c.level(metric(member.level, rule.level)))
    if (rule.friendship) details.push(c.friendship(metric(member.friendship, rule.friendship)))
    return details.join(" · ")
  })
  const hint = pending && character.status === "eligible" && c.triggers[info.quests[0] ?? 0]
  return (
    <span className="flex flex-wrap items-center gap-1.5 py-0.5 text-[12px] text-muted tabular">
      <Tag tone={pending && character.status === "insufficient" ? "warn" : "accent"}>{c.label}</Tag>
      {names.join(rule.all ? c.and : c.or)}
      {pending && character.status === "unknown" && <span>{c.unknown}</span>}
      {info.choice && <Tag>{t.choice}</Tag>}
      {hint && <span>{hint}</span>}
    </span>
  )
}

/** The game's quest menu icon of the entry's chapter, in the text color. */
function ChapterIcon({ icon }: { icon: string }) {
  return <GlyphIcon icon={icon} className="size-6 opacity-80" />
}

function KindTag({ kind }: { kind: QuestItem["kind"] }) {
  return <Tag className="ml-2 align-middle">{t.kinds[kind]}</Tag>
}

/** City, progress and status; no progress for an entry of one quest or a choice. */
function Cells({ item, reason }: { item: QuestItem; reason?: string }) {
  const { city, status, done, total } = item
  const hangout = item.kind === "hangout" && !item.series
  return (
    <>
      <span className="whitespace-nowrap">{cityName(city)}</span>
      <span className="whitespace-nowrap text-right tabular">
        {total > 0
          ? `${formatNumber(done)} / ${formatNumber(total)}`
          : hangout
            ? text.number.missing
            : ""}
      </span>
      <span
        className={cn("whitespace-nowrap text-right", status ? STATUS_TONES[status] : "text-muted")}
      >
        {status === "unavailable" || status === "missed" || status === "upcoming" ? (
          <Tip content={reason}>
            <Tag
              aria-description={reason}
              tone={status === "missed" ? "warn" : status === "upcoming" ? "accent" : "default"}
            >
              {t.status[status]}
            </Tag>
          </Tip>
        ) : status ? (
          t.status[status]
        ) : (
          t.statusNotRead
        )}
      </span>
    </>
  )
}

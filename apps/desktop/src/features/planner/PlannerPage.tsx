// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { Notice } from "@/components/Notice"
import { moveGoal, replaceCustom, replaceCustomWeapon } from "@/domain/planEdits"
import { domainDay } from "@/domain/planner"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime } from "@/lib/format"
import { motionAllowed } from "@/lib/motion"
import { useRoute } from "@/lib/route"
import { useDragOrder } from "@/lib/useDragOrder"
import { useNow } from "@/lib/useNow"
import { useMiniStore } from "@/stores/miniStore"
import { usePlannerStore } from "@/stores/plannerStore"
import { AddGoal, type Adding } from "./AddGoal"
import { type NewGoal, wieldedWeapon } from "./addOptions"
import { GoalCard } from "./GoalCard"
import { GoalEditor } from "./GoalEditor"
import { PlannerSettings } from "./PlannerSettings"
import { SummaryPanel, TodayPanel } from "./SidePanels"
import { UpgradePanel } from "./UpgradePanel"
import { usePlannerCards } from "./usePlannerCards"

const t = text.planner
/** How long a card jumped to keeps its outline; the fade is in index.css. */
const FLASH_MS = 1600

/**
 * #/planner/<goal id>, from the upgrade panel: once the cards are there, scrolls
 * that goal's card into view, focuses it and outlines it a moment, then drops the id from
 * the address so the same jump works again. Returns the goal outlined.
 */
function useJump(ready: boolean) {
  const route = useRoute()
  const target = route.page === "planner" ? route.param : undefined
  const [flash, setFlash] = useState<string>()
  useEffect(() => {
    if (!ready || target === undefined) return
    // Replaced, not pushed, so going back skips the jump.
    location.replace("#/planner")
    const card = [...document.querySelectorAll<HTMLElement>("[data-goal]")].find(
      el => el.dataset.goal === target,
    )
    if (!card) return
    card.scrollIntoView({ block: "center", behavior: motionAllowed() ? "smooth" : "auto" })
    card.focus({ preventScroll: true })
    setFlash(target)
  }, [ready, target])
  useEffect(() => {
    if (flash === undefined) return
    const timer = setTimeout(() => setFlash(undefined), FLASH_MS)
    return () => clearTimeout(timer)
  }, [flash])
  return flash
}

/** Goals for raising characters and weapons, against the current account's bag. */
export function PlannerPage() {
  const mini = useMiniStore(s => s.mini)
  const { snapshot, account, uid, plan, ready, failed, cards, totals } = usePlannerCards()
  const day = domainDay(useNow())
  const error = usePlannerStore(s => s.error)
  const saveError = usePlannerStore(s => s.saveError)
  const flash = useJump(ready)
  const drag = useDragOrder((from, to) =>
    usePlannerStore.getState().change(p => moveGoal(p, from, to)),
  )
  const [adding, setAdding] = useState<Adding | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  /** The goals just added, the one being edited first, which cancelling takes out again. */
  const [added, setAdded] = useState<readonly string[]>([])
  /** A newly added character's equipped weapon, offered in its editor. */
  const [newWeapon, setNewWeapon] = useState<NewGoal | null>(null)
  const [withWeapon, setWithWeapon] = useState(false)
  const when = snapshot && (snapshot.live ? t.live : formatDateTime(snapshot.takenAt))
  return (
    <div className={cn("flex flex-col gap-4", mini ? "p-2" : "p-6")}>
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex flex-1 flex-col">
          <h1 className={cn("font-semibold leading-[1.3]", mini ? "text-[12pt]" : "text-[20px]")}>
            {t.title}
          </h1>
          {!mini && account && ready && when && (
            <span className="text-[12px] text-muted tabular">
              {t.subtitle(when, plan.goals.length, plan.goals.filter(goal => goal.off).length)}
            </span>
          )}
        </div>
        {account && ready && !mini && (
          <div className="flex flex-wrap items-center gap-2">
            <PlannerSettings plan={plan} />
            <Button variant="primary" onPress={() => setAdding({ kind: "character" })}>
              <Plus aria-hidden size={15} />
              {t.addCharacter}
            </Button>
            <Button variant="secondary" onPress={() => setAdding({ kind: "weapon" })}>
              <Plus aria-hidden size={15} />
              {t.addWeapon}
            </Button>
          </div>
        )}
      </header>
      {!snapshot && <Notice title={t.noAccount} detail={t.noAccountDetail} />}
      {snapshot && uid === null && <Notice title={t.noUid} detail={t.noUidDetail} />}
      {failed && <Notice tone="err" title={t.loadFailed} detail={error ?? ""} />}
      {saveError && <Notice tone="err" title={t.saveFailed} detail={saveError} />}
      {account && ready && (
        <div
          className={cn(
            "items-start gap-4",
            mini ? "flex flex-col" : "grid grid-cols-1 lg:grid-cols-[304px_1fr]",
          )}
        >
          {/* Under the cards in a narrow window, where they would push the cards out of view. */}
          {!mini && (
            <div className="order-last flex flex-col gap-4 lg:order-first">
              {cards.length > 0 && <UpgradePanel cards={cards} />}
              <TodayPanel totals={totals} day={day} />
              <SummaryPanel totals={totals} order={plan.summaryOrder} />
            </div>
          )}
          {cards.length === 0 ? (
            <Notice title={t.empty} detail={t.emptyDetail} />
          ) : (
            <div
              className={cn(
                "grid gap-4",
                mini
                  ? cards.length === 1
                    ? "grid-cols-1"
                    : "grid-cols-2"
                  : "grid-cols-[repeat(auto-fill,minmax(360px,1fr))]",
              )}
            >
              {cards.map((card, index) => (
                <GoalCard
                  key={card.goal.id}
                  card={card}
                  compact={mini}
                  flash={card.goal.id === flash}
                  totals={totals}
                  day={day}
                  drag={
                    cards.length > 1
                      ? {
                          item: drag.item(index),
                          handle: drag.handle(index),
                          rearrange: drag.rearrange,
                        }
                      : undefined
                  }
                  onEdit={() => {
                    setAdded([])
                    setNewWeapon(null)
                    setWithWeapon(false)
                    setEditing(card.goal.id)
                  }}
                  onReplace={() =>
                    setAdding({
                      kind: card.goal.kind === "customWeapon" ? "weapon" : "character",
                      replacing: card.goal.id,
                    })
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
      {account && ready && (
        <AddGoal
          adding={adding}
          account={account}
          plan={plan}
          onClose={() => setAdding(null)}
          onAdd={goal => {
            setAdding(null)
            const { change } = usePlannerStore.getState()
            const replacing = adding?.replacing
            if (replacing !== undefined) {
              if (goal.kind === "character") change(p => replaceCustom(p, replacing, goal.key))
              if (goal.kind === "weapon") {
                change(p => replaceCustomWeapon(p, replacing, goal, account))
              }
              return
            }
            const id = crypto.randomUUID()
            change(p => ({ ...p, goals: [...p.goals, { ...goal, id }] }))
            const weapon =
              goal.kind === "character" ? (wieldedWeapon(account, plan, goal.key) ?? null) : null
            setNewWeapon(weapon)
            setWithWeapon(weapon !== null)
            setAdded([id])
            setEditing(id)
          }}
        />
      )}
      <GoalEditor
        card={cards.find(card => card.goal.id === editing)}
        weapon={newWeapon ?? undefined}
        withWeapon={withWeapon}
        onWithWeapon={setWithWeapon}
        onDone={() => {
          if (newWeapon && withWeapon) {
            const weapon = { ...newWeapon, id: crypto.randomUUID() }
            usePlannerStore.getState().change(p => ({ ...p, goals: [...p.goals, weapon] }))
          }
          setEditing(null)
          setNewWeapon(null)
          setWithWeapon(false)
          setAdded([])
        }}
        onClose={() => {
          setEditing(null)
          setNewWeapon(null)
          setWithWeapon(false)
          setAdded([])
        }}
        onCancel={
          editing !== null && added[0] === editing
            ? () => {
                const out = new Set(added)
                usePlannerStore
                  .getState()
                  .change(p => ({ ...p, goals: p.goals.filter(g => !out.has(g.id)) }))
                setEditing(null)
                setNewWeapon(null)
                setWithWeapon(false)
                setAdded([])
              }
            : undefined
        }
      />
    </div>
  )
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { Maximize2, UserRound } from "lucide-react"
import { type ReactNode, useEffect } from "react"
import { ProfileAvatar } from "@/components/ProfileAvatar"
import type { Tone } from "@/components/StatusDot"
import { useShownAccount } from "@/features/accounts/AccountSwitcher"
import { useSyncSide } from "@/features/sync/SyncCard"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { receiver } from "@/lib/platform"
import { navigate, type PageKey, usePage } from "@/lib/route"
import { useAccountStore } from "@/stores/accountStore"
import { useMiniStore } from "@/stores/miniStore"
import { NAV_ICONS } from "./AppShell"
import { PAGES } from "./route"

/** The right side is the 1280×800 layout, scaled to 640×400. */
const VIRTUAL_WIDTH = 1280
const VIRTUAL_HEIGHT = 800
const MINI_HEIGHT = 400
const SCALE = MINI_HEIGHT / VIRTUAL_HEIGHT

const DOT: Record<Tone, string> = {
  ok: "bg-(--ok)",
  warn: "bg-(--warn)",
  bad: "bg-(--err)",
  idle: "bg-(--off)",
}

const NAV_PAGES = receiver ? PAGES.filter(page => page.key !== "video") : PAGES

type Props = { pages: Record<PageKey, ReactNode> }

/**
 * The small always-on-top window: an icon-only side rail on the left, and
 * the current page laid out as in the 1920×1080 main window and scaled down
 * on the right.
 */
export function MiniShell({ pages }: Props) {
  const page = usePage()
  // Decorum's fixed drag strip is 32 px tall and above the page. In the
  // normal window the title bar covers it; here the rail's first icon must
  // stay clickable, so hide it while the small shell is mounted.
  useEffect(() => {
    document.documentElement.dataset.mini = ""
    return () => {
      delete document.documentElement.dataset.mini
    }
  }, [])
  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-background">
      <MiniRail page={page} />
      <div className="relative min-w-0 flex-1 overflow-hidden">
        {page === "planner" ? (
          // The planner has its own 640×400 mini layout and normal-sized type.
          <section className="h-full overflow-auto">{pages[page]}</section>
        ) : page === "video" ? (
          // Guides lay out their own 640×360 picture and 640×40 controls.
          <section className="h-full overflow-hidden">{pages[page]}</section>
        ) : (
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              width: VIRTUAL_WIDTH,
              height: VIRTUAL_HEIGHT,
              transform: `scale(${SCALE})`,
            }}
          >
            <section className="h-full overflow-auto">{pages[page]}</section>
          </div>
        )}
        {page !== "video" && (
          <>
            {/* A narrow strip for dragging; the page stays clickable below it. */}
            <span
              data-tauri-drag-region=""
              aria-hidden
              className="absolute inset-x-0 top-0 z-10 h-4"
            />
            <button
              type="button"
              onClick={() => void useMiniStore.getState().setMini(false)}
              title={text.settings.restoreWindow}
              aria-label={text.settings.restoreWindow}
              className="absolute top-1 right-1 z-[200] flex size-6 cursor-pointer items-center justify-center rounded-[5px] bg-surface/85 text-muted shadow-sm backdrop-blur-sm hover:text-foreground"
            >
              <Maximize2 aria-hidden size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** The icons, the account's picture and auto sync's state dot. */
function MiniRail({ page }: { page: PageKey }) {
  const shown = useShownAccount()
  const faces = useAccountStore(s => s.faces)
  const { side } = useSyncSide(shown?.group.uid ?? null)
  const face = shown ? faces[shown.group.token] : undefined
  return (
    <nav
      aria-label={text.nav.label}
      className="flex w-[50px] flex-none flex-col items-center gap-0.5 overflow-hidden border-border border-r bg-surface px-1 py-1"
    >
      {NAV_PAGES.map(p => {
        const Icon = NAV_ICONS[p.key]
        const active = p.key === page
        return (
          <button
            key={p.key}
            type="button"
            title={p.label}
            aria-label={p.label}
            aria-current={active ? "page" : undefined}
            onClick={() => navigate(p.key)}
            className={cn(
              "flex size-6 flex-none cursor-pointer items-center justify-center rounded-[5px] transition-colors",
              active
                ? "bg-(--accent-soft) text-foreground"
                : "text-muted hover:bg-default/60 hover:text-foreground",
            )}
          >
            <Icon size={14} aria-hidden />
          </button>
        )
      })}
      <span className="min-h-1 flex-1" />
      <span
        title={shown?.name ?? text.accounts.none}
        className="relative mb-0.5 flex size-8 flex-none items-center justify-center"
      >
        {shown ? (
          <ProfileAvatar
            picture={face?.picture}
            frame={face?.frame}
            label={shown.name}
            size="small"
          />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-default text-muted">
            <UserRound aria-hidden size={15} />
          </span>
        )}
        <span
          aria-hidden
          className={cn(
            "absolute -right-px -bottom-px size-2.5 rounded-full shadow-[0_0_0_2px_var(--surface)]",
            DOT[side?.tone ?? "idle"],
          )}
        />
      </span>
    </nav>
  )
}

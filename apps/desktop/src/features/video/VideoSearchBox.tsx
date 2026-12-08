// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Search } from "lucide-react"
import { type FormEvent, useEffect, useRef, useState } from "react"
import { videoText } from "@/i18n/zh/video"
import { cn } from "@/lib/cn"

type Props = {
  initial: string
  busy?: boolean
  compact?: boolean
  onSearch: (keyword: string) => void
}

/** The local search box. Enter submits; Chinese IME composition does not. */
export function VideoSearchBox({ initial, busy = false, compact = false, onSearch }: Props) {
  const [value, setValue] = useState(initial)
  const composing = useRef(false)

  useEffect(() => {
    setValue(initial)
  }, [initial])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (composing.current || busy) return
    const keyword = value.trim()
    if (!keyword) return
    onSearch(keyword)
  }

  return (
    <form
      onSubmit={submit}
      className={cn("flex min-w-0 flex-1 items-center gap-2", compact && "gap-1.5")}
    >
      <label className="relative flex min-w-0 flex-1 items-center">
        <Search
          size={compact ? 13 : 15}
          aria-hidden
          className="pointer-events-none absolute left-2.5 text-muted"
        />
        <input
          type="search"
          value={value}
          onChange={event => setValue(event.target.value)}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          placeholder={videoText.searchPlaceholder}
          aria-label={videoText.searchPlaceholder}
          className={cn(
            "w-full min-w-0 rounded-[7px] border border-border bg-surface pl-8 text-foreground outline-none transition-colors placeholder:text-muted focus:border-accent",
            compact ? "h-7 pr-2 text-[12px]" : "h-9 pr-3 text-sm",
          )}
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className={cn(
          "flex flex-none cursor-pointer items-center justify-center rounded-[7px] bg-accent font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-50",
          compact ? "h-7 px-2 text-[12px]" : "h-9 px-3 text-sm",
        )}
      >
        {videoText.search}
      </button>
    </form>
  )
}

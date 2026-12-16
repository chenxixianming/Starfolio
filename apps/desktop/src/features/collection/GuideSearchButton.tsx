// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { toast } from "@heroui/react"
import { Search } from "lucide-react"
import { useTip } from "@/components/Tip"
import { openGuideSearch } from "@/features/video/openGuide"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"

const t = text.collection

export function GuideSearchButton({ title, keyword = title }: { title: string; keyword?: string }) {
  const label = t.searchVideo(title)
  const tip = useTip<HTMLButtonElement>(label)
  return (
    <button
      {...tip.props}
      type="button"
      aria-label={label}
      onClick={() => {
        openGuideSearch(keyword).catch((error: unknown) => {
          toast(t.searchFailed, {
            description: toBackendError(error).message,
            variant: "danger",
            timeout: 0,
          })
        })
      }}
      className="flex size-5 flex-none cursor-pointer items-center justify-center self-center rounded-[5px] text-muted transition-colors duration-150 hover:bg-default/60 hover:text-foreground motion-reduce:transition-none"
    >
      <Search size={13} aria-hidden />
      {tip.bubble}
    </button>
  )
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { text } from "@/i18n"
import { videoText } from "@/i18n/zh/video"
import type { PageKey } from "@/lib/route"

/** The side menu, in order. `divider` puts a line above the item. */
export const PAGES: { key: PageKey; label: string; divider?: true }[] = [
  { key: "overview", label: text.nav.home },
  { key: "characters", label: text.nav.characters },
  { key: "weapons", label: text.nav.weapons },
  { key: "artifacts", label: text.nav.artifacts },
  { key: "materials", label: text.nav.materials },
  { key: "collection", label: text.nav.collection },
  { key: "wishes", label: text.wishes.nav },
  { key: "gear", label: text.nav.gear },
  { key: "planner", label: text.nav.planner },
  { key: "video", label: videoText.nav },
  { key: "settings", label: text.nav.settings, divider: true },
  { key: "about", label: text.nav.about },
]

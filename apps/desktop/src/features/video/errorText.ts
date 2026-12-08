// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { videoText } from "@/i18n/zh/video"

const errors: Record<string, string> = videoText.errors

/** Chinese wording for a stable Rust error code. */
export function videoErrorText(code: string | null | undefined): string | null {
  if (!code) return null
  return errors[code] ?? videoText.errors.generic
}

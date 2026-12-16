// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { text } from "@/i18n"
import { RecordingRow } from "./RecordingRow"

it("shows the privacy notice and folder while waiting for the recording setting", () => {
  const html = renderToStaticMarkup(<RecordingRow />)
  const toggle = html.match(/<button[^>]*role="switch"[^>]*>/)?.[0]
  expect(toggle).toContain('aria-checked="false"')
  expect(toggle).toContain("disabled")
  expect(html).toContain(text.settings.recordHint)
  expect(html).toContain(text.settings.recordFolder)
  expect(html).not.toContain(text.settings.recording.recording)
})

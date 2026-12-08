// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/platform", () => ({ receiver: true }))
vi.stubGlobal("location", { hash: "" })
vi.stubGlobal("addEventListener", () => {})
const { parseRoute } = await import("./route")

describe("parseRoute on the receiver", () => {
  it("does not open the Windows-only Guides page", () => {
    expect(parseRoute("#/video")).toEqual({ page: "overview" })
    expect(parseRoute("#/video/BV1vjkXzhEKC")).toEqual({ page: "overview" })
    expect(parseRoute("#/settings")).toEqual({ page: "settings" })
  })
})

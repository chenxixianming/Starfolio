// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { invoke } from "@tauri-apps/api/core"
import { beforeEach, expect, it, vi } from "vitest"
import { enter, leave, patch, useVideoStore } from "./videoStore"

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => null) }))

beforeEach(() => {
  vi.clearAllMocks()
  patch({ ...useVideoStore.getInitialState(), owner: "guest" })
})

it("keeps the search document and page when returning to Guides", () => {
  patch({ screen: "web", term: "route", page: 3 })
  leave()
  enter()
  expect(useVideoStore.getState()).toMatchObject({ screen: "web", term: "route", page: 3 })
  expect(invoke).not.toHaveBeenCalled()
})

it("suspends and restores the same player without navigating", () => {
  const state = { screen: "watch", selected: "BV1234567890", partsHidden: true } as const
  patch(state)
  leave()
  enter()
  expect(useVideoStore.getState()).toMatchObject(state)
  expect(vi.mocked(invoke).mock.calls.map(([, args]) => args)).toEqual([
    { request: { op: "control", action: "suspend", value: 0 } },
    { request: { op: "control", action: "restore", value: 0 } },
  ])
})

it("honors a new search from another feature instead of restoring the previous video", () => {
  patch({ screen: "watch" })
  leave()
  patch({ pending: "new search" })
  enter()
  expect(useVideoStore.getState()).toMatchObject({ screen: "web", term: "new search", pending: "" })
  expect(invoke).toHaveBeenLastCalledWith("guide", {
    request: { op: "search", keyword: "new search", page: 1 },
  })
})

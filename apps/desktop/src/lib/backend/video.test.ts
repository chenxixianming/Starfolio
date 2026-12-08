// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { parseVideoHistoryRow, parseVideoStatus } from "./video"

const status = {
  generation: 3,
  view: "watch",
  identity: { state: "signedIn", mid: "42", name: "traveler", avatar: null },
  search: { query: "guide", page: 1 },
  current: {
    bvid: "BV1vjkXzhEKC",
    part: 2,
    cid: "123",
    title: "guide",
    author: "author",
    cover: null,
    durationMs: 100_000,
    completed: false,
  },
  parts: [{ cid: "123", page: 2, title: "part 2", durationMs: 100_000 }],
  playback: {
    bvid: "BV1vjkXzhEKC",
    part: 2,
    cid: "123",
    title: "guide",
    author: "author",
    cover: null,
    position: 90,
    duration: 100,
    paused: false,
    ended: false,
    rate: 1,
    volume: 1,
    completed: false,
  },
  resumeBlocked: null,
  error: null,
  historyError: null,
}

const row = {
  bvid: "BV1vjkXzhEKC",
  partKey: "cid:123",
  cid: "123",
  pageNo: 2,
  title: "guide",
  partTitle: "part 2",
  author: "author",
  coverUrl: null,
  positionMs: 90_000,
  durationMs: 100_000,
  completed: false,
  watchedAtMs: 1_700_000_000_000,
}

describe("video IPC parsers", () => {
  it("reads the status the Rust side sends", () => {
    const parsed = parseVideoStatus(status)
    expect(parsed.generation).toBe(3)
    expect(parsed.identity.state).toBe("signedIn")
    expect(parsed.current?.part).toBe(2)
    expect(parsed.playback?.position).toBe(90)
    expect(parsed.parts[0]?.cid).toBe("123")
  })

  it("rejects unknown views and malformed nested values", () => {
    expect(() => parseVideoStatus({ ...status, view: "nowhere" })).toThrow()
    expect(() => parseVideoStatus({ ...status, parts: [{ page: "2" }] })).toThrow()
    expect(() =>
      parseVideoStatus({ ...status, playback: { ...status.playback, paused: 1 } }),
    ).toThrow()
    expect(() => parseVideoStatus({ ...status, identity: { state: "signedIn" } })).toThrow()
  })

  it("reads a history row", () => {
    expect(parseVideoHistoryRow(row)).toEqual(row)
    expect(() => parseVideoHistoryRow({ ...row, positionMs: "90" })).toThrow()
    expect(() => parseVideoHistoryRow({ ...row, completed: null })).toThrow()
  })
})

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { describe, expect, it } from "vitest"
import { parseInvitation, parseLink } from "./devices"

describe("device pairing", () => {
  const key = "a".repeat(43)
  const address = "192.168.1.2:24880"

  it("parses a pasted invitation without losing the selected UID", () => {
    expect(parseInvitation(`  ${address}#123#${key}\n`)).toEqual({ address, uid: 123, secret: key })
  })

  it("rejects incomplete invitations and ambiguous account IDs", () => {
    for (const input of ["", "123456", "a#12#short", `a#0#${key}`, `a#1e2#${key}`, `a#1#${key}#`]) {
      expect(parseInvitation(input)).toBeNull()
    }
  })

  it("accepts only the supported intervals and connection states", () => {
    const value = { address, phase: "retry", uid: 123, updated: null, seconds: 5 }
    expect(parseLink(value)).toEqual(value)
    expect(() => parseLink({ ...value, seconds: 0 })).toThrow()
    expect(() => parseLink({ ...value, phase: "invalid" })).toThrow()
  })
})

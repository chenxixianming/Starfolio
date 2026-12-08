// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { describe, expect, it } from "vitest"
import {
  actionForVk,
  DEFAULT_VIDEO_KEYS,
  isSupportedVk,
  keyLabel,
  VIDEO_KEY_ACTIONS,
  videoKeysActive,
  vkFromEvent,
  withKey,
} from "./videoKeys"

describe("videoKeys", () => {
  it("starts with four distinct, supported keys", () => {
    const values = VIDEO_KEY_ACTIONS.map(action => DEFAULT_VIDEO_KEYS[action])
    expect(new Set(values).size).toBe(values.length)
    expect(values.every(isSupportedVk)).toBe(true)
    expect(values.map(keyLabel)).toEqual(["Caps Lock", "\u2190", "\u2192", "\u2193"])
  })

  it("maps physical key codes to Windows virtual keys", () => {
    expect(vkFromEvent({ code: "CapsLock" })).toBe(0x14)
    expect(vkFromEvent({ code: "ArrowLeft" })).toBe(0x25)
    expect(vkFromEvent({ code: "ArrowRight" })).toBe(0x27)
    expect(vkFromEvent({ code: "ArrowDown" })).toBe(0x28)
    expect(vkFromEvent({ code: "KeyA" })).toBe(0x41)
    expect(vkFromEvent({ code: "Digit5" })).toBe(0x35)
    expect(vkFromEvent({ code: "F12" })).toBe(0x7b)
    expect(vkFromEvent({ code: "Unidentified" })).toBeNull()
  })

  it("finds the action a key is bound to", () => {
    expect(actionForVk(DEFAULT_VIDEO_KEYS, 0x14)).toBe("toggle")
    expect(actionForVk(DEFAULT_VIDEO_KEYS, 0x25)).toBe("backward")
    expect(actionForVk(DEFAULT_VIDEO_KEYS, 0x27)).toBe("forward")
    expect(actionForVk(DEFAULT_VIDEO_KEYS, 0x28)).toBe("next")
    expect(actionForVk(DEFAULT_VIDEO_KEYS, 0x41)).toBeNull()
  })

  it("moves a reused key's old action to the replaced key", () => {
    const keys = withKey(DEFAULT_VIDEO_KEYS, "next", 0x14)
    expect(keys.next).toBe(0x14)
    expect(keys.toggle).toBe(0x28)
    expect(new Set(Object.values(keys)).size).toBe(4)
    expect(DEFAULT_VIDEO_KEYS.next).toBe(0x28)
  })

  it("rejects keys outside the offered set", () => {
    expect(isSupportedVk(0x14)).toBe(true)
    expect(isSupportedVk(0x07)).toBe(false)
    expect(keyLabel(0x07)).toBe("?")
  })

  it("acts only while the game is connected and the guide video is in front", () => {
    const ready = {
      connected: true,
      guidePage: true,
      watching: true,
      loaded: true,
      error: "",
      hidden: false,
    }
    expect(videoKeysActive(ready)).toBe(true)
    for (const key of ["connected", "guidePage", "watching", "loaded"] as const) {
      expect(videoKeysActive({ ...ready, [key]: false })).toBe(false)
    }
    expect(videoKeysActive({ ...ready, error: "host" })).toBe(false)
    expect(videoKeysActive({ ...ready, hidden: true })).toBe(false)
  })
})

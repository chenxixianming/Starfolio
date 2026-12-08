// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { create } from "zustand"
import { isRecord } from "@/lib/backend/shared"
import { readStored, writeStored } from "@/lib/storage"
import {
  DEFAULT_VIDEO_KEYS,
  isSupportedVk,
  VIDEO_KEY_ACTIONS,
  type VideoKeyAction,
  type VideoKeyBindings,
  withKey,
} from "@/lib/videoKeys"

const KEYS_KEY = "starfolio:video:keys"
const ENABLED_KEY = "starfolio:video:keysEnabled"

function readKeys(): VideoKeyBindings {
  const raw = readStored(KEYS_KEY)
  if (!raw) return DEFAULT_VIDEO_KEYS
  try {
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value)) return DEFAULT_VIDEO_KEYS
    const keys = { ...DEFAULT_VIDEO_KEYS }
    const used = new Set<number>()
    for (const action of VIDEO_KEY_ACTIONS) {
      const vk = value[action]
      if (typeof vk !== "number" || !isSupportedVk(vk) || used.has(vk)) return DEFAULT_VIDEO_KEYS
      keys[action] = vk
      used.add(vk)
    }
    return keys
  } catch {
    return DEFAULT_VIDEO_KEYS
  }
}

type VideoKeyState = {
  keys: VideoKeyBindings
  enabled: boolean
  setKey: (action: VideoKeyAction, vk: number) => void
  setEnabled: (enabled: boolean) => void
  reset: () => void
}

export const useVideoKeysStore = create<VideoKeyState>((set, get) => ({
  keys: readKeys(),
  enabled: readStored(ENABLED_KEY) !== "off",

  setKey(action, vk) {
    if (!isSupportedVk(vk) || get().keys[action] === vk) return
    const keys = withKey(get().keys, action, vk)
    writeStored(KEYS_KEY, JSON.stringify(keys))
    set({ keys })
  },

  setEnabled(enabled) {
    writeStored(ENABLED_KEY, enabled ? "on" : "off")
    set({ enabled })
  },

  reset() {
    writeStored(KEYS_KEY, JSON.stringify(DEFAULT_VIDEO_KEYS))
    set({ keys: DEFAULT_VIDEO_KEYS })
  },
}))

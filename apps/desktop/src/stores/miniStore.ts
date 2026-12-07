// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { create } from "zustand"
import { call, toBackendError } from "@/lib/backend/shared"

type MiniState = {
  mini: boolean
  busy: boolean
  error: string | null
  setMini: (on: boolean) => Promise<void>
  toggle: () => Promise<void>
}

/** Whether the window is the small always-on-top layout. */
export const useMiniStore = create<MiniState>((set, get) => ({
  mini: false,
  busy: false,
  error: null,

  async setMini(on) {
    if (get().busy || get().mini === on) return
    set({ busy: true, error: null })
    try {
      await call("set_mini", { on })
      set({ mini: on })
    } catch (error) {
      set({ error: toBackendError(error).message })
    } finally {
      set({ busy: false })
    }
  },

  toggle() {
    return get().setMini(!get().mini)
  },
}))

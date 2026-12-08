// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import {
  type VideoHistoryRow,
  type VideoPlayback,
  type VideoStatus,
  type VideoView,
  videoBack,
  videoErrorCode,
  videoHistoryClear,
  videoHistoryList,
  videoHistoryRemove,
  videoLogin,
  videoLogout,
  videoOpen,
  videoSearch,
  videoStatus,
} from "@/lib/backend/video"

type VideoState = {
  status: VideoStatus | null
  view: VideoView
  query: string
  page: number
  /** A collection action asked for this search; the page consumes it. */
  pendingSearch: string | null
  /** The current results came from a collection shortcut, so Back leaves Guides. */
  fromCollection: boolean
  history: VideoHistoryRow[]
  historyLoading: boolean
  historyError: string | null
  error: string | null
  fullscreen: boolean
  busy: boolean
  initialized: boolean
  setStatus: (status: VideoStatus) => void
  setPlayback: (playback: VideoPlayback) => void
  hydrate: () => Promise<void>
  search: (keyword?: string) => Promise<void>
  open: (bvid: string, part?: number) => Promise<void>
  openFromCollection: (keyword: string) => void
  consumePending: () => Promise<void>
  back: () => Promise<void>
  showHome: () => void
  showHistory: () => Promise<void>
  loadHistory: () => Promise<void>
  login: () => Promise<void>
  logout: () => Promise<void>
  removeHistory: (row: VideoHistoryRow) => Promise<void>
  removeHistoryGroup: (rows: VideoHistoryRow[]) => Promise<void>
  clearHistory: () => Promise<void>
  setFullscreen: (on: boolean) => void
  setError: (code: string | null) => void
  retry: () => Promise<void>
}

/**
 * The guide session outlives the AppShell/MiniShell swap. The native child
 * lives in Rust; this store keeps the local view, query and history across a
 * normal/mini transition.
 */
export const useVideoStore = create<VideoState>((set, get) => ({
  status: null,
  view: "home",
  query: "",
  page: 1,
  pendingSearch: null,
  fromCollection: false,
  history: [],
  historyLoading: false,
  historyError: null,
  error: null,
  fullscreen: false,
  busy: false,
  initialized: false,

  setStatus(status) {
    const previous = get().status
    if (previous && status.generation < previous.generation) return
    const currentView = get().view
    const localView = currentView === "home" || currentView === "history"
    set({
      status,
      view: localView ? currentView : status.view,
      error: status.error ?? get().error,
      historyError: status.historyError,
      initialized: true,
    })
    const changedAccount = previous === null || previous.identity.mid !== status.identity.mid
    if (changedAccount && status.identity.state !== "unknown") {
      set({ history: [] })
      void get().loadHistory()
    }
  },

  setPlayback(playback) {
    const status = get().status
    if (!status) return
    set({
      status: {
        ...status,
        playback,
        current: status.current
          ? {
              ...status.current,
              title: playback.title || status.current.title,
              author: playback.author || status.current.author,
              cid: playback.cid ?? status.current.cid,
            }
          : status.current,
      },
    })
  },

  async hydrate() {
    try {
      const status = await videoStatus()
      get().setStatus(status)
    } catch (error) {
      set({ error: videoErrorCode(error), initialized: true })
    }
  },

  async search(keyword) {
    const value = (keyword ?? get().query).trim()
    if (!value) {
      set({ error: "INVALID_INPUT" })
      return
    }
    if (get().busy) return
    set({
      busy: true,
      error: null,
      fullscreen: false,
      view: "results",
      query: value,
      page: 1,
      pendingSearch: null,
    })
    try {
      const status = await videoSearch(value, 1)
      get().setStatus(status)
    } catch (error) {
      set({ error: videoErrorCode(error) })
    } finally {
      set({ busy: false })
    }
  },

  async open(bvid, part) {
    if (get().busy) return
    set({ busy: true, error: null, view: "watch" })
    try {
      const status = await videoOpen(bvid, part)
      get().setStatus(status)
      set({ view: "watch" })
    } catch (error) {
      set({ error: videoErrorCode(error) })
    } finally {
      set({ busy: false })
    }
  },

  openFromCollection(keyword) {
    const value = keyword.trim()
    if (!value) return
    set({
      pendingSearch: value,
      query: value,
      page: 1,
      view: "results",
      fromCollection: true,
      error: null,
      fullscreen: false,
    })
  },

  async consumePending() {
    const pending = get().pendingSearch
    if (pending) {
      set({ pendingSearch: null })
      await get().search(pending)
    }
  },

  async back() {
    const { view, status } = get()
    if (view === "watch" || view === "login") {
      if (!status) return
      try {
        await videoBack(status.generation)
        // The Rust status event carries the real return view (results, watch
        // for a cancelled login, or home for a direct playback).
        set({ fullscreen: false })
      } catch (error) {
        set({ error: videoErrorCode(error) })
      }
      return
    }
    if (view === "results") {
      if (get().fromCollection) {
        set({ fromCollection: false, fullscreen: false })
        window.history.back()
      } else {
        set({ view: "home", fullscreen: false })
      }
      return
    }
    if (view === "history") set({ view: "home" })
  },

  showHome() {
    set({ view: "home", fullscreen: false })
  },

  async showHistory() {
    set({ view: "history", fullscreen: false })
    await get().loadHistory()
  },

  async loadHistory() {
    if (get().historyLoading) return
    set({ historyLoading: true, historyError: null })
    try {
      const rows = await videoHistoryList({ limit: 50 })
      set({ history: rows })
    } catch (error) {
      set({ historyError: videoErrorCode(error) })
    } finally {
      set({ historyLoading: false })
    }
  },

  async login() {
    if (get().busy) return
    set({ busy: true, error: null })
    try {
      const status = await videoLogin()
      get().setStatus(status)
      set({ view: "login", fullscreen: false })
    } catch (error) {
      set({ error: videoErrorCode(error) })
    } finally {
      set({ busy: false })
    }
  },

  async logout() {
    if (get().busy) return
    set({ busy: true, error: null })
    try {
      const status = await videoLogout()
      get().setStatus(status)
      set({ view: "home", history: [], fullscreen: false })
    } catch (error) {
      set({ error: videoErrorCode(error) })
    } finally {
      set({ busy: false })
    }
  },

  async removeHistory(row) {
    try {
      await videoHistoryRemove(row.bvid, row.partKey)
      await get().loadHistory()
    } catch (error) {
      set({ historyError: videoErrorCode(error) })
    }
  },

  async removeHistoryGroup(rows) {
    try {
      await Promise.all(rows.map(row => videoHistoryRemove(row.bvid, row.partKey)))
      await get().loadHistory()
    } catch (error) {
      set({ historyError: videoErrorCode(error) })
    }
  },

  async clearHistory() {
    try {
      await videoHistoryClear()
      set({ history: [] })
    } catch (error) {
      set({ historyError: videoErrorCode(error) })
    }
  },

  setFullscreen(on) {
    if (on && get().view !== "watch") return
    set({ fullscreen: on })
  },

  setError(code) {
    set({ error: code })
  },

  async retry() {
    const { view, query, status } = get()
    set({ error: null })
    if (view === "results") {
      await get().search(query)
    } else if (view === "watch" && status?.current) {
      await get().open(status.current.bvid, status.current.part)
    } else if (view === "login") {
      await get().login()
    } else {
      await get().hydrate()
    }
  },
}))

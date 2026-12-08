// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { create } from "zustand"
import { videoText as t } from "@/i18n/zh/video"
import { isRecord } from "@/lib/backend/shared"
import {
  checkpoint,
  type Entry,
  type Movie,
  movie,
  send,
  validId,
  validPage,
} from "@/lib/backend/video"

type Screen = "home" | "history" | "web" | "watch" | "login"
type State = {
  screen: Screen
  owner: string
  history: Entry[]
  more: boolean
  pending: string
  origin: string
  query: string
  term: string
  page: number
  loading: boolean
  media: Movie | null
  error: string
  notice: string
  fullscreen: boolean
  drawer: boolean
  partsHidden: boolean
  generation: number
  scroll: number
  selected: string
}
export const useVideoStore = create<State>(() => ({
  screen: "home",
  owner: "",
  history: [],
  more: false,
  pending: "",
  origin: "",
  query: "",
  term: "",
  page: 1,
  loading: false,
  media: null,
  error: "",
  notice: "",
  fullscreen: false,
  drawer: false,
  partsHidden: false,
  generation: 0,
  scroll: 0,
  selected: "",
}))
const read = useVideoStore.getState
export const patch = useVideoStore.setState
let active = false
let previous: Screen = "home"
let selectedPage = 1
let started = 0
let leftAt = 0
let lastSave = 0
let target: Entry | undefined
let retries = 0
let issued = 0
let inFlight = false
let historyRevision = 0
let loginOwner = ""
let lastProfileCheck = 0
let lastSaved = ""
function fail(e: unknown) {
  return e === "storage"
    ? t.storage
    : e === "profile"
      ? t.profile
      : e === "input"
        ? t.badInput
        : t.host
}
export async function refresh(append = false) {
  const version = ++historyRevision
  const old = read()
  try {
    const result = await send<{ owner: string; items: Entry[] }>({
      op: "list",
      offset: append ? old.history.length : 0,
    })
    if (version !== historyRevision) return
    if (append && old.owner !== result.owner) {
      void refresh()
      return
    }
    patch({
      owner: result.owner,
      history: append ? [...old.history, ...result.items] : result.items,
      more: result.items.length === 60,
      notice: "",
    })
  } catch (e) {
    if (version === historyRevision) patch({ notice: fail(e) })
  }
}
function save(force = false) {
  const { media, owner } = read()
  if (!owner || !media?.played || !media.duration || target) return
  const stamp = [owner, media.bvid, media.page, media.position, media.ended, media.cid].join("/")
  if (stamp === lastSaved || (!force && Date.now() - lastSave < 5000)) return
  lastSaved = stamp
  lastSave = Date.now()
  const entry = checkpoint(media)
  // A part switch must not resume an older checkpoint still in the UI cache.
  patch({ history: [entry, ...read().history.filter(row => row.bvid !== entry.bvid)] })
  void send({ op: "save", owner, entry }).catch(e => {
    lastSaved = ""
    if (read().owner === owner) patch({ notice: fail(e) })
  })
}
export function control(
  action: "play" | "pause" | "speed" | "skip" | "seek" | "resume" | "suspend" | "restore",
  value = 0,
) {
  void send({ op: "control", action, value }).catch(e => patch({ error: fail(e) }))
}
export function full(enabled: boolean) {
  patch({ fullscreen: enabled })
  void send({ op: "full", enabled }).catch(e => patch({ fullscreen: false, error: fail(e) }))
}
function move(screen: Screen) {
  const state = read()
  if (state.screen === "watch") save(true)
  if (state.fullscreen && screen !== "watch") full(false)
  const generation = state.generation + 1
  target = undefined
  retries = 0
  lastSaved = ""
  started = Date.now()
  patch({ generation, screen, media: null, drawer: false, loading: false, error: "", selected: "" })
  if (screen === "home" || screen === "history") {
    void send({ op: "stop" }).catch(() => {})
    if (state.screen === "watch" || state.screen === "login") void refresh()
  }
  return generation
}
export function enter() {
  active = true
  const { pending, owner, screen } = read()
  if (leftAt) started += Date.now() - leftAt
  leftAt = 0
  lastProfileCheck = 0
  if (!owner) void refresh()
  if (pending) {
    patch({ pending: "" })
    search(pending)
  } else if (screen === "watch") {
    control("restore")
  }
}
export function leave() {
  active = false
  leftAt = Date.now()
  const s = read()
  if (s.screen === "watch") {
    control("suspend")
    save(true)
  }
  if (s.fullscreen) full(false)
  // SiteSlot hides the child. Keep its document and invalidate outstanding samples.
  patch({ generation: s.generation + 1 })
}
export function home(screen: "home" | "history" = "home") {
  move(screen)
  patch({ scroll: 0 })
  void refresh()
}
export async function remove(entry: Entry | null) {
  const { owner } = read()
  try {
    await send({ op: "remove", entry, owner })
    await refresh()
  } catch (e) {
    patch({ notice: fail(e) })
  }
}
export function search(raw: string, page = 1) {
  const keyword = raw.trim()
  if (!keyword || [...keyword].length > 200) {
    patch({ error: t.badInput })
    return
  }
  const gen = move("web")
  patch({ query: keyword, term: keyword, page, scroll: 0 })
  void send({ op: "search", keyword, page }).catch(e => {
    if (read().generation === gen) patch({ loading: false, error: fail(e) })
  })
}
export function play(bvid: string, page?: number, resume?: Entry) {
  if (!validId(bvid) || (page !== undefined && !validPage(page))) return
  const s = read()
  if (s.screen !== "watch" && s.screen !== "login") previous = s.screen
  const gen = move("watch")
  const row =
    resume ??
    read().history.find(item => item.bvid === bvid && (page === undefined || item.page === page))
  page = page ?? row?.page ?? 1
  selectedPage = page
  target = row && !row.ended && row.position > 0 ? row : undefined
  lastSave = 0
  patch({ selected: bvid, loading: true })
  void send({ op: "watch", bvid, page, start: Math.floor(target?.position ?? 0) }).catch(e => {
    if (read().generation === gen) patch({ loading: false, error: fail(e) })
  })
}
export function login() {
  const current = read()
  previous = current.screen
  loginOwner = current.owner
  const gen = move("login")
  void send({ op: "login" }).catch(e => {
    if (read().generation === gen) patch({ error: fail(e) })
  })
}
export async function logout() {
  move("home")
  patch({ history: [], owner: "", more: false, term: "", query: "" })
  try {
    await send({ op: "logout" })
    for (let i = 0; i < 8; i++) {
      await new Promise(r => setTimeout(r, 250))
      if ((await send<string>({ op: "profile" })) === "guest") {
        await refresh()
        return
      }
    }
    patch({ error: t.logoutError })
  } catch (e) {
    patch({ error: fail(e) })
  }
}
export function back() {
  const s = read()
  if (s.fullscreen) {
    full(false)
    return
  }
  if (s.drawer) {
    patch({ drawer: false })
    return
  }
  if (s.screen === "watch" || s.screen === "login") {
    if (previous === "web") search(s.term, s.page)
    else move(previous === "watch" ? "home" : previous)
    return
  }
  if (s.origin && s.screen !== "history") {
    location.hash = s.origin
    patch({ origin: "" })
    return
  }
  home()
}
export function retry() {
  const s = read()
  if (s.screen === "watch") play(s.selected, selectedPage, target)
  else if (s.screen === "login") {
    move("home")
    login()
  } else if (s.term) search(s.term, s.page)
  else home()
}
export function resumeDecision(v: Movie, row: Entry) {
  if (row.cid && !v.cid) return "wait"
  if (row.cid && row.cid !== v.cid) return "mismatch"
  if (!v.ready || !v.duration) return "wait"
  return Math.abs(v.position - Math.min(row.position, v.duration)) <= 2 ? "ok" : "seek"
}
function update(v: Movie) {
  if (v.escape && read().fullscreen) full(false)
  const before = read().media
  patch({ media: v, loading: !v.duration })
  if (target) {
    const decision = resumeDecision(v, target)
    if (decision === "mismatch") {
      const same = v.parts.find(p => p.cid === target?.cid)
      if (same) {
        play(v.bvid, same.page, { ...target, page: same.page })
        return
      }
      target = undefined
      patch({ notice: t.changePart })
      control("pause")
      return
    }
    if (decision === "ok") {
      target = undefined
    } else if (decision === "seek" && Date.now() - issued > 1700 && retries < 2) {
      control("resume", target.position)
      retries++
      issued = Date.now()
    } else if ((Date.now() - started > 12000 && retries >= 2) || Date.now() - started > 20000) {
      patch({ notice: t.resume })
      return
    } else return
  }
  save(v.ended || v.paused || !before || Math.abs(v.position - before.position) > 4)
}
export function manualResume() {
  if (target) {
    control("seek", target.position)
    target = undefined
    patch({ notice: "" })
  }
}
export async function tick() {
  const s = read()
  if (
    !active ||
    inFlight ||
    s.error ||
    !(s.loading || ["login", "web", "watch"].includes(s.screen))
  )
    return
  inFlight = true
  const current = () => read().generation === s.generation && active
  try {
    if (s.screen === "login" || (s.screen === "watch" && Date.now() - lastProfileCheck > 10000)) {
      const owner = await send<string>({ op: "profile" })
      lastProfileCheck = Date.now()
      if (!current()) return
      if (s.screen === "login") {
        if (owner !== "guest" && owner !== loginOwner) {
          patch({ history: [], owner })
          back()
          void refresh()
        }
        return
      }
      if (s.owner && owner !== s.owner) {
        patch({ media: null, owner, history: [] })
        home()
        return
      }
    }
    const sample = await send<unknown>({ op: "sample" })
    if (!current()) return
    const age = Date.now() - started
    if (isRecord(sample)) {
      if (s.screen === "web") {
        if (validPage(sample.page) && sample.page <= 50 && sample.page !== s.page)
          patch({ page: sample.page })
        if (validId(sample.selected)) play(sample.selected)
        else if (sample.kind === "watch" && validId(sample.bvid)) play(sample.bvid)
        return
      }
      if (s.screen === "watch") {
        if (sample.kind === "changed" && validId(sample.bvid) && validPage(sample.page)) {
          play(sample.bvid, sample.page)
          return
        }
        const v = movie(sample)
        if (v && v.bvid === s.selected && v.page === selectedPage) {
          update(v)
          if (v.duration) return
        }
      }
    }
    if (age > 24000 && s.screen === "watch" && !read().media?.duration)
      patch({ loading: false, error: t.unavailable })
  } catch (e) {
    if (current() && Date.now() - started > 12000) patch({ error: fail(e), loading: false })
  } finally {
    inFlight = false
  }
}

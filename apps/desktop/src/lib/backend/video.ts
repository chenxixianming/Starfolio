// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { invoke } from "@tauri-apps/api/core"
import type { VideoKeyBindings } from "@/lib/videoKeys"
import { isRecord } from "./shared"
export type Episode = { page: number; cid: string; part: string }
export type Entry = Episode & {
  bvid: string
  title: string
  author: string
  cover: string
  position: number
  duration: number
  ended: boolean
}
export type Movie = Entry & {
  parts: Episode[]
  rate: number
  paused: boolean
  played: boolean
  ready: boolean
  escape: boolean
}
export type Request =
  | { op: "list"; offset: number }
  | { op: "login" | "logout" | "sample" | "profile" | "hide" | "stop" }
  | { op: "full"; enabled: boolean }
  | {
      op: "control"
      action: "play" | "pause" | "skip" | "speed" | "resume" | "seek" | "suspend" | "restore"
      value: number
    }
  | { op: "bounds"; x: number; y: number; w: number; h: number }
  | { op: "search"; keyword: string; page: number }
  | { op: "watch"; bvid: string; page: number; start: number }
  | { op: "save"; entry: Entry; owner: string }
  | { op: "remove"; entry: Entry | null; owner: string }
export const send = <T = void>(request: Request) => invoke<T>("guide", { request })
/** The elevated helper's hook bindings; `enabled` only gates the hook, not the page's fallback. */
export async function setVideoHotkeys(keys: VideoKeyBindings, enabled: boolean) {
  await invoke("set_video_hotkeys", { keys, enabled })
}
/** Whether a guide video is on screen, so the hook may swallow its keys. */
export async function setVideoHotkeysActive(active: boolean) {
  await invoke("set_video_hotkeys_active", { active })
}
export const validId = (id: unknown): id is string =>
  typeof id === "string" && /^BV[a-zA-Z0-9]{10}$/.test(id)
export const validPage = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 10000
export function poster(value: string) {
  try {
    const url = new URL(value.startsWith("//") ? "https:" + value : value)
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname.endsWith(".hdslb.com") ||
      url.port ||
      url.username ||
      url.password
    )
      return ""
    return "https://" + url.hostname + url.pathname
  } catch {
    return ""
  }
}
const text = (s: unknown) => (typeof s === "string" ? s.slice(0, 500) : "")
const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0)
export function movie(value: unknown): Movie | null {
  if (!isRecord(value) || value.kind !== "watch" || !validId(value.bvid) || !validPage(value.page))
    return null
  const parts: Episode[] = Array.isArray(value.parts)
    ? value.parts
        .slice(0, 2000)
        .flatMap(p =>
          isRecord(p) && validPage(p.page) && /^\d{1,24}$/.test(text(p.cid))
            ? [{ cid: text(p.cid), page: p.page, part: text(p.part) }]
            : [],
        )
    : []
  const current = parts.find(p => p.page === value.page)
  return {
    bvid: value.bvid,
    page: value.page,
    cid: current?.cid ?? "",
    part: current?.part ?? "",
    parts,
    title: text(value.title),
    author: text(value.author),
    cover: poster(text(value.cover)),
    position: positive(value.position),
    duration: positive(value.duration),
    rate: positive(value.rate) || 1,
    paused: value.paused === true,
    played: value.played === true,
    ready: value.ready === true,
    escape: value.escape === true,
    ended: value.ended === true,
  }
}
export function checkpoint(v: Entry): Entry {
  const { bvid, page, cid, part, title, author, cover, position, duration, ended } = v
  return { bvid, page, cid, part, title, author, cover, position, duration, ended }
}
export function clock(s: number) {
  const n = Math.floor(Math.max(0, s))
  return [Math.floor(n / 3600) || null, Math.floor(n / 60) % 60, n % 60]
    .filter(x => x !== null)
    .map((x, i) => (i ? String(x).padStart(2, "0") : String(x)))
    .join(":")
}

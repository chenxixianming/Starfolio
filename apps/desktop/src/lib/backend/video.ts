// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Typed IPC for the Bilibili guide viewer. Every payload is checked here. */

import { listen, type UnlistenFn } from "@tauri-apps/api/event"
import {
  call,
  isNullableNumber,
  isNullableString,
  isNumber,
  isOneOf,
  isRecord,
  protocolError,
  toBackendError,
} from "@/lib/backend/shared"

export const VIDEO_VIEWS = ["home", "results", "watch", "history", "login"] as const
export type VideoView = (typeof VIDEO_VIEWS)[number]
export const VIDEO_IDENTITY_STATES = ["unknown", "guest", "signedIn"] as const
export type VideoIdentityState = (typeof VIDEO_IDENTITY_STATES)[number]

export type VideoIdentity = {
  state: VideoIdentityState
  mid: string | null
  name: string | null
  avatar: string | null
}

export type VideoSearch = { query: string; page: number }

export type VideoPart = {
  cid: string | null
  page: number
  title: string
  durationMs: number
}

export type VideoCurrent = {
  bvid: string
  part: number
  cid: string | null
  title: string
  author: string
  cover: string | null
  durationMs: number | null
  completed: boolean
}

export type VideoPlayback = {
  bvid: string
  part: number
  cid: string | null
  title: string
  author: string
  cover: string | null
  position: number
  duration: number
  paused: boolean
  ended: boolean
  rate: number
  volume: number
  completed: boolean
}

export type VideoStatus = {
  generation: number
  view: VideoView
  identity: VideoIdentity
  search: VideoSearch | null
  current: VideoCurrent | null
  parts: VideoPart[]
  playback: VideoPlayback | null
  resumeBlocked: number | null
  error: string | null
  historyError: string | null
}

export type VideoHistoryRow = {
  bvid: string
  partKey: string
  cid: string | null
  pageNo: number
  title: string
  partTitle: string
  author: string
  coverUrl: string | null
  positionMs: number
  durationMs: number | null
  completed: boolean
  watchedAtMs: number
}

export type VideoControl =
  | { type: "play" }
  | { type: "pause" }
  | { type: "seekBy"; seconds: number }
  | { type: "seekTo"; seconds: number }
  | { type: "rate"; value: number }
  | { type: "volume"; value: number }

export type VideoRect = { x: number; y: number; width: number; height: number }

function identity(value: unknown): VideoIdentity {
  if (
    isRecord(value) &&
    isOneOf(VIDEO_IDENTITY_STATES, value.state) &&
    isNullableString(value.mid) &&
    isNullableString(value.name) &&
    isNullableString(value.avatar)
  ) {
    return {
      state: value.state,
      mid: value.mid,
      name: value.name,
      avatar: value.avatar,
    }
  }
  throw protocolError("video identity")
}

function search(value: unknown): VideoSearch | null {
  if (value === null) return null
  if (isRecord(value) && typeof value.query === "string" && isNumber(value.page)) {
    return { query: value.query, page: value.page }
  }
  throw protocolError("video search")
}

function part(value: unknown): VideoPart {
  if (
    isRecord(value) &&
    isNullableString(value.cid) &&
    isNumber(value.page) &&
    typeof value.title === "string" &&
    isNumber(value.durationMs)
  ) {
    return {
      cid: value.cid,
      page: value.page,
      title: value.title,
      durationMs: value.durationMs,
    }
  }
  throw protocolError("video part")
}

function current(value: unknown): VideoCurrent | null {
  if (value === null) return null
  if (
    isRecord(value) &&
    typeof value.bvid === "string" &&
    isNumber(value.part) &&
    isNullableString(value.cid) &&
    typeof value.title === "string" &&
    typeof value.author === "string" &&
    isNullableString(value.cover) &&
    isNullableNumber(value.durationMs) &&
    typeof value.completed === "boolean"
  ) {
    return {
      bvid: value.bvid,
      part: value.part,
      cid: value.cid,
      title: value.title,
      author: value.author,
      cover: value.cover,
      durationMs: value.durationMs,
      completed: value.completed,
    }
  }
  throw protocolError("video current")
}

export function parseVideoPlayback(value: unknown): VideoPlayback {
  if (
    isRecord(value) &&
    typeof value.bvid === "string" &&
    isNumber(value.part) &&
    isNullableString(value.cid) &&
    typeof value.title === "string" &&
    typeof value.author === "string" &&
    isNullableString(value.cover) &&
    isNumber(value.position) &&
    isNumber(value.duration) &&
    typeof value.paused === "boolean" &&
    typeof value.ended === "boolean" &&
    isNumber(value.rate) &&
    isNumber(value.volume) &&
    typeof value.completed === "boolean"
  ) {
    return {
      bvid: value.bvid,
      part: value.part,
      cid: value.cid,
      title: value.title,
      author: value.author,
      cover: value.cover,
      position: value.position,
      duration: value.duration,
      paused: value.paused,
      ended: value.ended,
      rate: value.rate,
      volume: value.volume,
      completed: value.completed,
    }
  }
  throw protocolError("video playback")
}

export function parseVideoStatus(value: unknown): VideoStatus {
  if (
    isRecord(value) &&
    isNumber(value.generation) &&
    isOneOf(VIDEO_VIEWS, value.view) &&
    isRecord(value.identity) &&
    Array.isArray(value.parts) &&
    isNullableNumber(value.resumeBlocked) &&
    isNullableString(value.error) &&
    isNullableString(value.historyError)
  ) {
    return {
      generation: value.generation,
      view: value.view,
      identity: identity(value.identity),
      search: search(value.search),
      current: current(value.current),
      parts: value.parts.map(part),
      playback: value.playback === null ? null : parseVideoPlayback(value.playback),
      resumeBlocked: value.resumeBlocked,
      error: value.error,
      historyError: value.historyError,
    }
  }
  throw protocolError("video status")
}

export function parseVideoHistoryRow(value: unknown): VideoHistoryRow {
  if (
    isRecord(value) &&
    typeof value.bvid === "string" &&
    typeof value.partKey === "string" &&
    isNullableString(value.cid) &&
    isNumber(value.pageNo) &&
    typeof value.title === "string" &&
    typeof value.partTitle === "string" &&
    typeof value.author === "string" &&
    isNullableString(value.coverUrl) &&
    isNumber(value.positionMs) &&
    isNullableNumber(value.durationMs) &&
    typeof value.completed === "boolean" &&
    isNumber(value.watchedAtMs)
  ) {
    return {
      bvid: value.bvid,
      partKey: value.partKey,
      cid: value.cid,
      pageNo: value.pageNo,
      title: value.title,
      partTitle: value.partTitle,
      author: value.author,
      coverUrl: value.coverUrl,
      positionMs: value.positionMs,
      durationMs: value.durationMs,
      completed: value.completed,
      watchedAtMs: value.watchedAtMs,
    }
  }
  throw protocolError("video history row")
}

function parseHistory(value: unknown): VideoHistoryRow[] {
  if (!Array.isArray(value)) throw protocolError("video history")
  return value.map(parseVideoHistoryRow)
}

export async function videoStatus(): Promise<VideoStatus> {
  return parseVideoStatus(await call("video_status"))
}

export async function videoSearch(keyword: string, page = 1): Promise<VideoStatus> {
  return parseVideoStatus(await call("video_search", { keyword, page }))
}

export async function videoOpen(bvid: string, part?: number): Promise<VideoStatus> {
  return parseVideoStatus(await call("video_open", { bvid, part: part ?? null }))
}

export async function videoLogin(): Promise<VideoStatus> {
  return parseVideoStatus(await call("video_login"))
}

export async function videoLogout(): Promise<VideoStatus> {
  return parseVideoStatus(await call("video_logout"))
}

export async function videoLayout(input: {
  generation: number
  revision: number
  visible: boolean
  rect: VideoRect | null
}): Promise<void> {
  await call("video_layout", input)
}

export async function videoControl(generation: number, action: VideoControl): Promise<void> {
  await call("video_control", { generation, action })
}

export async function videoLeave(generation: number, reason: string): Promise<void> {
  await call("video_leave", { generation, reason })
}

export async function videoBack(generation: number): Promise<void> {
  await call("video_back", { generation })
}

export async function videoHistoryList(input?: {
  cursor?: number
  limit?: number
  unfinished?: boolean
}): Promise<VideoHistoryRow[]> {
  return parseHistory(
    await call("video_history_list", {
      cursor: input?.cursor ?? null,
      limit: input?.limit ?? 50,
      unfinished: input?.unfinished ?? false,
    }),
  )
}

export async function videoHistoryRemove(bvid: string, partKey: string): Promise<void> {
  await call("video_history_remove", { bvid, partKey })
}

export async function videoHistoryClear(): Promise<void> {
  await call("video_history_clear")
}

export function listenVideoStatus(handler: (status: VideoStatus) => void): Promise<UnlistenFn> {
  return listen("video://status", event => {
    try {
      handler(parseVideoStatus(event.payload))
    } catch {
      // A malformed event never becomes trusted state.
    }
  })
}

export function listenVideoPlayback(
  handler: (playback: VideoPlayback) => void,
): Promise<UnlistenFn> {
  return listen("video://playback", event => {
    try {
      handler(parseVideoPlayback(event.payload))
    } catch {
      // A malformed event never becomes trusted state.
    }
  })
}

export function listenVideoHistory(handler: () => void): Promise<UnlistenFn> {
  return listen("video://history", handler)
}

export function listenVideoError(handler: (code: string) => void): Promise<UnlistenFn> {
  return listen("video://error", event => {
    const value = event.payload
    if (isRecord(value) && typeof value.kind === "string") handler(value.kind)
    else handler("generic")
  })
}

export function listenVideoEscape(handler: () => void): Promise<UnlistenFn> {
  return listen("video://escape", handler)
}

export function videoErrorCode(error: unknown): string {
  const kind = toBackendError(error).kind
  return kind || "generic"
}

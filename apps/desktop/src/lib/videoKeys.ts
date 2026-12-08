// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

/** The guide's global playback keys: stored as Windows virtual-key codes. */

export const VIDEO_KEY_ACTIONS = ["toggle", "backward", "forward", "next"] as const
export type VideoKeyAction = (typeof VIDEO_KEY_ACTIONS)[number]
export type VideoKeyBindings = Record<VideoKeyAction, number>

type KeyOption = { vk: number; code: string; label: string }

const NAMED_KEYS: KeyOption[] = [
  { vk: 0x14, code: "CapsLock", label: "Caps Lock" },
  { vk: 0x25, code: "ArrowLeft", label: "\u2190" },
  { vk: 0x26, code: "ArrowUp", label: "\u2191" },
  { vk: 0x27, code: "ArrowRight", label: "\u2192" },
  { vk: 0x28, code: "ArrowDown", label: "\u2193" },
  { vk: 0x09, code: "Tab", label: "Tab" },
  { vk: 0x20, code: "Space", label: "Space" },
  { vk: 0x0d, code: "Enter", label: "Enter" },
  { vk: 0x08, code: "Backspace", label: "Backspace" },
  { vk: 0x2d, code: "Insert", label: "Insert" },
  { vk: 0x2e, code: "Delete", label: "Delete" },
  { vk: 0x24, code: "Home", label: "Home" },
  { vk: 0x23, code: "End", label: "End" },
  { vk: 0x21, code: "PageUp", label: "Page Up" },
  { vk: 0x22, code: "PageDown", label: "Page Down" },
  { vk: 0xba, code: "Semicolon", label: ";" },
  { vk: 0xbb, code: "Equal", label: "=" },
  { vk: 0xbc, code: "Comma", label: "," },
  { vk: 0xbd, code: "Minus", label: "-" },
  { vk: 0xbe, code: "Period", label: "." },
  { vk: 0xbf, code: "Slash", label: "/" },
  { vk: 0xc0, code: "Backquote", label: "`" },
  { vk: 0xdb, code: "BracketLeft", label: "[" },
  { vk: 0xdc, code: "Backslash", label: "\\" },
  { vk: 0xdd, code: "BracketRight", label: "]" },
  { vk: 0xde, code: "Quote", label: "'" },
]

function keyOptions(): KeyOption[] {
  const options = [...NAMED_KEYS]
  for (let i = 0; i < 24; i++) {
    options.push({ vk: 0x70 + i, code: `F${i + 1}`, label: `F${i + 1}` })
  }
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(65 + i)
    options.push({ vk: 0x41 + i, code: `Key${letter}`, label: letter })
  }
  for (let i = 0; i < 10; i++) {
    options.push({ vk: 0x30 + i, code: `Digit${i}`, label: String(i) })
  }
  for (let i = 0; i < 10; i++) {
    options.push({ vk: 0x60 + i, code: `Numpad${i}`, label: `Num ${i}` })
  }
  return options
}

const OPTIONS = keyOptions()
const LABELS = new Map(OPTIONS.map(option => [option.vk, option.label]))
const CODES = new Map(OPTIONS.map(option => [option.code, option.vk]))

export const DEFAULT_VIDEO_KEYS: VideoKeyBindings = {
  toggle: 0x14,
  backward: 0x25,
  forward: 0x27,
  next: 0x28,
}

export function isSupportedVk(vk: number) {
  return LABELS.has(vk)
}

export function keyLabel(vk: number) {
  return LABELS.get(vk) ?? "?"
}

/** A DOM key's physical code, independent of the keyboard layout. */
export function vkFromEvent(event: { code: string }) {
  return CODES.get(event.code) ?? null
}

export function actionForVk(keys: VideoKeyBindings, vk: number): VideoKeyAction | null {
  for (const action of VIDEO_KEY_ACTIONS) {
    if (keys[action] === vk) return action
  }
  return null
}

/** Binds `vk` to `action`, moving an earlier binding of that key to the old one. */
export function withKey(
  keys: VideoKeyBindings,
  action: VideoKeyAction,
  vk: number,
): VideoKeyBindings {
  const next = { ...keys }
  const previous = next[action]
  for (const other of VIDEO_KEY_ACTIONS) {
    if (other !== action && next[other] === vk) next[other] = previous
  }
  next[action] = vk
  return next
}

export function isVideoKeyAction(value: unknown): value is VideoKeyAction {
  return typeof value === "string" && (VIDEO_KEY_ACTIONS as readonly string[]).includes(value)
}

/** The condition for swallowing keys: the game is connected and the guide video shows. */
export function videoKeysActive(state: {
  connected: boolean
  guidePage: boolean
  watching: boolean
  loaded: boolean
  error: string
  hidden: boolean
}) {
  return (
    state.connected &&
    state.guidePage &&
    state.watching &&
    state.loaded &&
    !state.error &&
    !state.hidden
  )
}

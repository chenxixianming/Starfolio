// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

/** WebKitGTK runs the receiver. Avoid Windows-only IPC during page startup. */
export const receiver = /Linux/i.test(globalThis.navigator?.userAgent ?? "")

export function gameIconUrl(name: string) {
  return receiver ? `icon://localhost/${name}` : `http://icon.localhost/${name}`
}

export const WINDOWS = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent)

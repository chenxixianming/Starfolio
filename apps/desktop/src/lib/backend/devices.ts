// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { call, isNullableNumber, isOneOf, isRecord, protocolError } from "./shared"

export const phases = [
  "off",
  "waiting",
  "connecting",
  "online",
  "retry",
  "auth",
  "unavailable",
] as const
export type Phase = (typeof phases)[number]
export type Link = {
  address: string
  phase: Phase
  uid: number | null
  updated: number | null
  seconds: 1 | 5 | 15
}

export function parseLink(value: unknown): Link {
  if (
    !isRecord(value) ||
    typeof value.address !== "string" ||
    !isOneOf(phases, value.phase) ||
    !isNullableNumber(value.uid) ||
    !isNullableNumber(value.updated) ||
    (value.seconds !== 1 && value.seconds !== 5 && value.seconds !== 15)
  )
    throw protocolError("link status")
  return {
    address: value.address,
    phase: value.phase,
    uid: value.uid,
    updated: value.updated,
    seconds: value.seconds,
  }
}

export function parseInvitation(text: string) {
  const [address, uid, secret, ...rest] = text.trim().split("#")
  if (
    !address ||
    !uid ||
    !secret ||
    rest.length ||
    !/^\d{1,10}$/.test(uid) ||
    !/^[\w-]{43}$/.test(secret) ||
    !Number(uid) ||
    Number(uid) > 4294967295
  )
    return null
  return { address, uid: Number(uid), secret }
}

export const linkStatus = async () => parseLink(await call("link_status"))
export const stopLink = () => call("stop_link")
export const setRefresh = (seconds: number) => call("set_refresh", { seconds })
export async function startLink(address: string, uid: number, secret: string) {
  const code = await call("start_link", { address: address.trim(), uid, secret })
  if (typeof code !== "string") throw protocolError("invitation")
  return code
}

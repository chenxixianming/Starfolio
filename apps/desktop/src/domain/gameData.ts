// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import bundledBuilds from "@/generated/builds.json"
import bundledPlanner from "@/generated/planner.json"
import { lang } from "@/i18n"
import { call, isRecord } from "@/lib/backend/shared"
import { receiver } from "@/lib/platform"

/**
 * The generated game data in the UI's language. Each file with text has an
 * English twin under generated/en/ with the same entries, ids and numbers;
 * only the text differs, and only the language in use is loaded. Builds and
 * the planner's costs have no text.
 *
 * The Debian receiver first asks for the tables Windows sent over the device
 * link; those let new characters and materials show without a new Debian
 * build. The bundled tables remain the fallback when no pack has arrived yet
 * or when its schema is not one this page knows.
 */

type Files = Record<string, string>

async function packedFiles(): Promise<Files | null> {
  if (!receiver) return null
  try {
    const value = await call("game_data_pack")
    if (typeof value !== "string") return null
    const pack: unknown = JSON.parse(value)
    if (!isRecord(pack) || pack.schema !== 1 || !isRecord(pack.files)) return null
    return pack.files as Files
  } catch {
    // No pack, an unreadable one, or a newer schema: use the bundled tables.
    return null
  }
}

const packed = await packedFiles()

function pick<T>(key: string, fallback: T): T {
  const text = packed?.[key]
  if (typeof text !== "string") return fallback
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

const en = lang === "en"
const local = (name: string) => (en ? `en/${name}` : name)

const bundledNames: typeof import("@/generated/names.json") = (
  en ? await import("@/generated/en/names.json") : await import("@/generated/names.json")
).default

const bundledOverview: typeof import("@/generated/overview.json") = (
  en ? await import("@/generated/en/overview.json") : await import("@/generated/overview.json")
).default

const bundledCollection: typeof import("@/generated/collection.json") = (
  en ? await import("@/generated/en/collection.json") : await import("@/generated/collection.json")
).default

const bundledActivities: typeof import("@/generated/activities.json") = (
  en ? await import("@/generated/en/activities.json") : await import("@/generated/activities.json")
).default

const bundledWishes: typeof import("@/generated/wishes.json") = (
  en ? await import("@/generated/en/wishes.json") : await import("@/generated/wishes.json")
).default

export const builds = pick<typeof bundledBuilds>("builds", bundledBuilds)
const receivedPlanner = pick<typeof bundledPlanner>("planner", bundledPlanner)
export const planner = isRecord(receivedPlanner?.regions) ? receivedPlanner : bundledPlanner
const receivedNames = pick<typeof bundledNames>(local("names"), bundledNames)
export const names = isRecord(receivedNames?.drops) ? receivedNames : bundledNames
export const overview = pick<typeof bundledOverview>(local("overview"), bundledOverview)
// Older packs can have prerequisites but lack newer routes or character requirements.
// Keep the receiver's newer quest rules without discarding the other collections.
const receivedCollection = pick<typeof bundledCollection>(local("collection"), bundledCollection)
export const collection =
  !Array.isArray(receivedCollection?.arcana) || !receivedCollection.arcana.length
    ? bundledCollection
    : receivedCollection.questRulesVersion === bundledCollection.questRulesVersion &&
        Array.isArray(receivedCollection.quests) &&
        receivedCollection.quests.some(q => Array.isArray(q?.prerequisites)) &&
        receivedCollection.quests.some(q => Array.isArray(q?.character?.keys))
      ? receivedCollection
      : {
          ...receivedCollection,
          quests: bundledCollection.quests,
          questRulesVersion: bundledCollection.questRulesVersion,
        }
export const activities = pick<typeof bundledActivities>(local("activities"), bundledActivities)
export const wishes = pick<typeof bundledWishes>(local("wishes"), bundledWishes)

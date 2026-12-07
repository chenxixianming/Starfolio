// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { listen } from "@tauri-apps/api/event"
import { useEffect } from "react"
import { devices as t } from "@/i18n/devices"
import { useAccountStore } from "@/stores/accountStore"
import { useMessageStore } from "@/stores/messageStore"
import { usePlannerStore } from "@/stores/plannerStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { useTasksStore } from "@/stores/tasksStore"
import { useWishStore } from "@/stores/wishStore"

export function ReceiverEvents() {
  useEffect(() => {
    const listeners = [
      listen<string>("game-data-changed", hash => {
        useMessageStore.getState().add({
          id: `game-data-${hash}`,
          kind: "update",
          title: t.dataUpdated,
          body: t.dataUpdatedBody,
          at: Date.now(),
          page: "settings",
        })
      }),
      listen<number>("remote-account", async ({ payload: uid }) => {
        await useSnapshotStore.getState().load()
        useAccountStore.getState().selectLogin(uid)
      }),
      listen<number>("remote-wishes", ({ payload: uid }) => {
        const wishes = useWishStore.getState()
        void wishes.refreshUids()
        if (wishes.uid === uid) void wishes.load(uid, true)
      }),
      listen<[number, boolean, boolean]>("remote-documents", ({ payload: [uid, plan, tasks] }) => {
        const planner = usePlannerStore.getState()
        if (plan && planner.uid === uid) {
          planner.invalidate()
          void planner.load(uid)
        }
        if (tasks && useTasksStore.getState().uid === uid) {
          useTasksStore.setState({ uid: null })
          void useTasksStore.getState().load(uid)
        }
      }),
    ]
    return () => {
      for (const listener of listeners) void listener.then(stop => stop())
    }
  }, [])
  return null
}

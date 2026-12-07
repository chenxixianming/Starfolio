// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import {
  onCaptureChange,
  onCaptureChangesCleared,
  onCaptureStatus,
  onSnapshotHead,
  onSnapshotsChanged,
} from "@/lib/backend/sync"
import { useAccountStore } from "@/stores/accountStore"
import { useCaptureStore } from "@/stores/captureStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { loginSettled } from "./states"

/**
 * Takes auto sync's events: the status and the changes for the panel, the
 * history read again after a save, each batch's head row put in and the pages
 * on the account of each login. Renders nothing.
 */
export function SyncEvents() {
  useEffect(() => {
    const listening = [
      onCaptureStatus(status => {
        const { status: before } = useCaptureStore.getState()
        useCaptureStore.getState().setStatus(status)
        // The pages go to the account that logged in, even after another was chosen.
        if (loginSettled(before, status)) {
          useAccountStore.getState().selectLogin(status.account?.uid ?? null)
        }
      }),
      onCaptureChange(batch => useCaptureStore.getState().addBatch(batch)),
      onCaptureChangesCleared(() => useCaptureStore.getState().clearBatches()),
      onSnapshotsChanged(() => {
        void useSnapshotStore.getState().load()
      }),
      onSnapshotHead(head => useSnapshotStore.getState().setHead(head)),
    ]
    return () => {
      for (const unlisten of listening) void unlisten.then(stop => stop())
    }
  }, [])
  return null
}

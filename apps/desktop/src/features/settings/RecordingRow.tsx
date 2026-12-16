// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { FolderOpen } from "lucide-react"
import { useEffect, useState } from "react"
import { Switch } from "@/components/Switch"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import {
  openRecordingDir,
  type RecordingStatus,
  recordingStatus,
  setCaptureRecording,
} from "@/lib/backend/sync"
import { ROW_BUTTON, Row } from "./parts"

const t = text.settings

export function RecordingRow() {
  const [status, setStatus] = useState<RecordingStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [readError, setReadError] = useState<string | null>(null)

  // A writer can stop independently of sync. Only poll while this row is
  // visible and a recording can start or change. Discard pre-toggle replies.
  useEffect(() => {
    if (saving) return
    let stale = false
    let timer: number | undefined
    async function refresh() {
      try {
        const next = await recordingStatus()
        if (stale) return
        setStatus(next)
        setReadError(null)
        if (next !== "waiting" && next !== "recording") return
      } catch (e) {
        if (stale) return
        setReadError(toBackendError(e).message)
      }
      timer = window.setTimeout(refresh, 3000)
    }
    void refresh()
    return () => {
      stale = true
      window.clearTimeout(timer)
    }
  }, [saving])

  async function toggle(on: boolean) {
    setSaving(true)
    setError(null)
    try {
      setStatus(await setCaptureRecording(on))
    } catch (e) {
      setError(toBackendError(e).message)
    } finally {
      setSaving(false)
    }
  }

  async function open() {
    setError(null)
    try {
      await openRecordingDir()
    } catch (e) {
      setError(toBackendError(e).message)
    }
  }

  const stopped = status === "full" || status === "failed" || status === "overloaded"
  return (
    <Row
      title={t.recordFrames}
      hint={t.recordHint}
      detail={status && !stopped && t.recording[status]}
      error={error ?? readError ?? (stopped ? t.recording[status] : null)}
    >
      <div className="flex flex-none items-center gap-3">
        <Button variant="outline" onPress={() => void open()} className={ROW_BUTTON}>
          <FolderOpen aria-hidden className="m-0 size-[15px]" />
          {t.recordFolder}
        </Button>
        <Switch
          label={t.recordFrames}
          checked={status !== null && status !== "off"}
          disabled={status === null || saving}
          onChange={on => void toggle(on)}
        />
      </div>
    </Row>
  )
}

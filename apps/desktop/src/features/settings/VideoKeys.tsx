// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { RotateCcw } from "lucide-react"
import { useEffect, useState } from "react"
import { Switch } from "@/components/Switch"
import { text } from "@/i18n"
import { keyLabel, type VideoKeyAction, vkFromEvent } from "@/lib/videoKeys"
import { useVideoKeysStore } from "@/stores/videoKeyStore"
import { Row, Section } from "./parts"

const t = text.settings

const ROWS: { action: VideoKeyAction; label: string }[] = [
  { action: "toggle", label: t.videoKeyToggle },
  { action: "backward", label: t.videoKeyBackward },
  { action: "forward", label: t.videoKeyForward },
  { action: "next", label: t.videoKeyNext },
]

const KEY_BUTTON =
  "min-w-24 flex-none cursor-pointer rounded-[8px] border border-(--field-border) px-3.5 py-1.5 text-[13px] font-normal hover:bg-default/60"

/** The guide's global playback keys, recorded and stored as Windows virtual-key codes. */
export function VideoKeysSection() {
  const keys = useVideoKeysStore(s => s.keys)
  const enabled = useVideoKeysStore(s => s.enabled)
  const [recording, setRecording] = useState<VideoKeyAction | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!recording) return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === "Escape") {
        setRecording(null)
        setError(null)
        return
      }
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        setError(t.videoKeyNoModifier)
        return
      }
      const vk = vkFromEvent(event)
      if (vk === null) {
        setError(t.videoKeyUnsupported)
        return
      }
      useVideoKeysStore.getState().setKey(recording, vk)
      setRecording(null)
      setError(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [recording])

  return (
    <Section title={t.videoKeys}>
      <Row title={t.videoKeysEnabled} hint={t.videoKeysHint}>
        <Switch
          checked={enabled}
          label={t.videoKeysEnabled}
          onChange={on => useVideoKeysStore.getState().setEnabled(on)}
        />
      </Row>
      {ROWS.map(row => (
        <Row
          key={row.action}
          title={row.label}
          hint={t.videoKeyHint}
          error={recording === row.action ? error : null}
        >
          <button
            type="button"
            className={KEY_BUTTON}
            aria-label={recording === row.action ? t.videoKeyRecording : row.label}
            onClick={() => {
              setError(null)
              setRecording(current => (current === row.action ? null : row.action))
            }}
            onBlur={() => {
              setRecording(current => (current === row.action ? null : current))
              setError(null)
            }}
          >
            {recording === row.action ? t.videoKeyRecording : keyLabel(keys[row.action])}
          </button>
        </Row>
      ))}
      <div className="flex items-center justify-between gap-6 border-(--separator) border-t py-3.5">
        <span className="text-[12px] text-muted">{t.videoKeyResetHint}</span>
        <button
          type="button"
          className={KEY_BUTTON}
          onClick={() => {
            useVideoKeysStore.getState().reset()
            setRecording(null)
            setError(null)
          }}
        >
          <RotateCcw aria-hidden className="mr-1 inline size-[15px]" />
          {t.videoKeyReset}
        </button>
      </div>
    </Section>
  )
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { Button } from "@heroui/react"
import { useEffect, useState } from "react"
import { devices as t } from "@/i18n/devices"
import { toBackendError } from "@/lib/backend"
import {
  type Link,
  linkStatus,
  type Phase,
  parseInvitation,
  setRefresh,
  startLink,
  stopLink,
} from "@/lib/backend/devices"
import { receiver } from "@/lib/platform"
import { navigate } from "@/lib/route"
import { useAccountStore } from "@/stores/accountStore"
import { useAppearanceStore } from "@/stores/appearanceStore"
import { Row, Section, Segments } from "./parts"

const title = t.title
const labels: Record<Phase, string> = {
  off: t.off,
  waiting: t.waiting,
  connecting: t.connecting,
  online: t.online,
  retry: t.retry,
  auth: t.auth,
  unavailable: t.bind,
}
const errors: Record<string, string> = {
  uid: t.uid,
  bind: t.bind,
  address: t.address,
  storage: t.storage,
  key: t.key,
}

function useLink() {
  const [status, setStatus] = useState<Link | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const read = async () => {
      try {
        const next = await linkStatus()
        if (active) {
          setStatus(next)
          setFailed(false)
        }
      } catch {
        if (active) setFailed(true)
      }
    }
    void read()
    const timer = setInterval(read, 1500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])
  return { status, failed, setStatus }
}

export function DeviceBadge() {
  const { status, failed } = useLink()
  return (
    <button
      type="button"
      className="mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-left text-[12px] hover:bg-default/60"
      onClick={() => navigate("settings")}
    >
      <span
        className={
          status?.phase === "online" && !failed
            ? "size-2 rounded-full bg-green-500"
            : "size-2 rounded-full bg-muted"
        }
      />
      {failed || !status || status.phase === "off" ? title : labels[status.phase]}
    </button>
  )
}

const field =
  "min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] text-foreground"

export function Devices() {
  const { status, failed, setStatus } = useLink()
  const current = useAccountStore(s => s.group?.uid ?? null)
  const masked = useAppearanceStore(s => s.maskUid)
  const [address, setAddress] = useState<string | null>(null)
  const [invite, setInvite] = useState("")
  const [copied, setCopied] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError("")
    try {
      await action()
      setStatus(await linkStatus())
    } catch (err) {
      const message = toBackendError(err).message
      setError(errors[message] ?? message)
    } finally {
      setBusy(false)
    }
  }
  if (failed || !status)
    return (
      <Section title={title}>
        <p className="py-3 text-sm">{failed ? t.unavailable : "…"}</p>
      </Section>
    )
  const on = status.phase !== "off"
  const uid = on ? status.uid : current
  const account = uid ? (masked ? `••••${String(uid).slice(-3)}` : String(uid)) : "—"
  const start = async () => {
    if (receiver) {
      const value = parseInvitation(invite)
      if (!value) throw new Error("key")
      await startLink(value.address, value.uid, value.secret)
      setInvite("")
    } else {
      setInvite(await startLink(address ?? status.address, current ?? 0, ""))
    }
    setCopied(false)
    setVisible(false)
  }
  const stop = async () => {
    await stopLink()
    setInvite("")
    setCopied(false)
    setVisible(false)
  }
  const stamp = status.updated ? new Date(status.updated).toLocaleString() : null
  return (
    <Section title={title}>
      {!receiver && (
        <Segments
          label={t.refresh}
          hint={t.frequencyHint}
          value={String(status.seconds)}
          options={[1, 5, 15].map(n => ({ value: String(n), label: `${n}${t.seconds}` }))}
          onPick={v => void run(() => setRefresh(Number(v)))}
          disabledHint={busy ? "…" : undefined}
        />
      )}
      <Row
        title={receiver ? t.receive : t.share}
        hint={receiver ? t.receiveHint : t.shareHint}
        detail={`${labels[status.phase]} · UID ${account}${on ? ` · ${status.address}` : ""}${stamp ? ` · ${t.updated}${stamp}` : ""}`}
        error={error}
      >
        <Button
          variant={on ? "outline" : "primary"}
          isDisabled={busy || (!on && !receiver && !current)}
          onPress={() => void run(on ? stop : start)}
        >
          {on ? (receiver ? t.forget : t.stop) : receiver ? t.connect : t.start}
        </Button>
      </Row>
      {!on && !receiver && (
        <label className="flex items-center justify-between gap-4 pb-3 text-[13px]">
          {t.addressLabel}
          <input
            className={field}
            value={address ?? status.address}
            placeholder="192.168.1.100:24880"
            onChange={e => setAddress(e.target.value)}
          />
        </label>
      )}
      {((!on && receiver) || (on && !receiver && invite)) && (
        <div className="flex flex-col gap-2 pb-3">
          <label className="flex flex-col gap-2 text-[13px]">
            {receiver ? t.paste : t.copy}
            <input
              className={`${field} w-full select-text font-mono`}
              type={visible ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              value={invite}
              readOnly={!receiver}
              onFocus={e => e.currentTarget.select()}
              onChange={e => setInvite(e.target.value.trim())}
            />
          </label>
          {!receiver && (
            <Button
              variant="outline"
              className="self-start"
              onPress={() => {
                void navigator.clipboard?.writeText(invite).then(
                  () => setCopied(true),
                  () => setError(t.manual),
                )
                if (!navigator.clipboard) setError(t.manual)
              }}
            >
              {copied ? t.copied : t.copyButton}
            </Button>
          )}
          <button
            type="button"
            className="self-start text-[12px] text-accent"
            onClick={() => setVisible(!visible)}
          >
            {visible ? t.hide : t.reveal}
          </button>
        </div>
      )}
    </Section>
  )
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

import { AlertDialog, Button } from "@heroui/react"
import { NotebookPen, StickyNote, Trash2 } from "lucide-react"
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react"
import { Notice } from "@/components/Notice"
import { useTip } from "@/components/Tip"
import { text } from "@/i18n"
import { getCollectionNotes, saveCollectionNote } from "@/lib/backend"
import { cn } from "@/lib/cn"
import { shownGroup, useAccountStore } from "@/stores/accountStore"

const t = text.collection.notes
type Entry = { id: string; title: string; detail?: string }
type Notes = ReadonlyMap<string, string>
type Context = { notes: Notes; edit?: (entry: Entry) => void }
const empty: Notes = new Map()
const NoteContext = createContext<Context>({ notes: empty })

export const useCollectionNotes = () => useContext(NoteContext).notes

/** Bind the editor to the displayed account, even while another one is loading. */
export function CollectionNotes({ children }: { children: ReactNode }) {
  const uid = useAccountStore(s => s.shown?.uid ?? shownGroup(s)?.uid ?? null)
  return (
    <AccountNotes key={uid ?? "unassigned"} uid={uid}>
      {children}
    </AccountNotes>
  )
}

function AccountNotes({ uid, children }: { uid: number | null; children: ReactNode }) {
  const [notes, setNotes] = useState<Notes>()
  const [failed, setFailed] = useState(false)
  const [entry, setEntry] = useState<Entry | null>(null)
  useEffect(() => {
    if (failed || notes) return
    let current = true
    getCollectionNotes(uid).then(
      data => {
        if (current) setNotes(data)
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [uid, failed, notes])
  const context = useMemo(
    () => ({
      notes: notes ?? empty,
      edit: notes && !failed ? setEntry : undefined,
    }),
    [notes, failed],
  )
  return (
    <NoteContext.Provider value={context}>
      {failed && (
        <Notice
          tone="err"
          title={t.loadFailed}
          actions={
            <Button size="sm" variant="tertiary" onPress={() => setFailed(false)}>
              {t.retry}
            </Button>
          }
        />
      )}
      {children}
      {entry && notes && (
        <NoteEditor
          entry={entry}
          original={notes.get(entry.id)}
          accountKnown={uid !== null}
          close={() => setEntry(null)}
          save={async body => {
            await saveCollectionNote(uid, entry.id, body)
            setNotes(previous => {
              const next = new Map(previous)
              if (body === null) next.delete(entry.id)
              else next.set(entry.id, body)
              return next
            })
            setEntry(null)
          }}
        />
      )}
    </NoteContext.Provider>
  )
}

/** A compact action beside the guide search, also on every achievement tier. */
export function NoteButton(entry: Entry) {
  const { notes, edit } = useContext(NoteContext)
  const saved = notes.has(entry.id)
  const label = saved ? t.edit(entry.title) : t.add(entry.title)
  const tip = useTip<HTMLButtonElement>(label)
  const Icon = saved ? StickyNote : NotebookPen
  return (
    <button
      {...tip.props}
      type="button"
      aria-label={label}
      disabled={!edit}
      onClick={() => edit?.(entry)}
      className={cn(
        "flex size-5 flex-none cursor-pointer items-center justify-center self-center rounded-[5px] transition-colors duration-150 hover:bg-default/60 disabled:cursor-default disabled:opacity-50 motion-reduce:transition-none",
        saved ? "bg-(--accent-soft) text-(--accent-text)" : "text-muted hover:text-foreground",
      )}
    >
      <Icon aria-hidden size={14} />
      {tip.bubble}
    </button>
  )
}

/** Show a single line without making a long personal note stretch the list. */
export function NotePreview(entry: Entry) {
  const { notes, edit } = useContext(NoteContext)
  const note = notes.get(entry.id)
  if (!note) return null
  return (
    <button
      type="button"
      disabled={!edit}
      onClick={() => edit?.(entry)}
      className="mt-1 max-w-full cursor-pointer self-start truncate border-(--accent) border-l-2 pl-2 text-left text-(--accent-text) text-[12px] leading-5 hover:underline"
    >
      <span className="sr-only">{t.label} </span>
      {note}
    </button>
  )
}

type EditorProps = {
  entry: Entry
  original?: string
  accountKnown: boolean
  close: () => void
  save: (note: string | null) => Promise<void>
}

function NoteEditor({ entry, original, accountKnown, close, save }: EditorProps) {
  const [draft, setDraft] = useState(original ?? "")
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const canSave = !busy && draft.trim() !== "" && draft !== original
  const submit = async (value: string | null) => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await save(value)
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  const cancel = () => {
    if (removing) {
      setRemoving(false)
      setFailed(false)
    } else close()
  }
  return (
    <AlertDialog.Backdrop
      isOpen
      isKeyboardDismissDisabled={busy}
      onOpenChange={open => {
        if (!open && !busy) cancel()
      }}
    >
      <AlertDialog.Container>
        <AlertDialog.Dialog className="w-[490px] max-w-full">
          <AlertDialog.Header>
            <AlertDialog.Icon status={removing ? "danger" : "accent"}>
              {removing ? <Trash2 aria-hidden size={18} /> : <NotebookPen aria-hidden size={18} />}
            </AlertDialog.Icon>
            <AlertDialog.Heading>{removing ? t.remove : t.label}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex min-w-0 flex-col gap-3 text-[13px]">
            <div className="flex flex-col gap-1">
              <b className="text-sm">{entry.title}</b>
              {entry.detail && <span className="text-muted">{entry.detail}</span>}
            </div>
            {removing ? (
              <p>{t.confirm}</p>
            ) : (
              <>
                <textarea
                  autoFocus
                  aria-label={t.label}
                  value={draft}
                  readOnly={busy}
                  placeholder={t.placeholder}
                  rows={6}
                  onChange={e => setDraft(e.currentTarget.value)}
                  onKeyDown={e => {
                    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing)
                      return
                    e.preventDefault()
                    if (canSave) void submit(draft)
                  }}
                  className="mg-field min-h-24 w-full resize-y rounded-[9px] border bg-(--field-background) px-3 py-2 text-foreground text-sm leading-6"
                />
                <p className="text-[12px] text-muted">{accountKnown ? t.local : t.unassigned}</p>
              </>
            )}
            {failed && (
              <p role="alert" className="text-(--err)">
                {t.saveFailed}
              </p>
            )}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            {original && !removing && (
              <Button
                variant="tertiary"
                className="mr-auto text-(--err)"
                isDisabled={busy}
                onPress={() => {
                  setRemoving(true)
                  setFailed(false)
                }}
              >
                <Trash2 aria-hidden size={15} />
                {t.remove}
              </Button>
            )}
            <Button variant="tertiary" isDisabled={busy} onPress={cancel}>
              {t.cancel}
            </Button>
            {removing ? (
              <Button variant="danger" isDisabled={busy} onPress={() => void submit(null)}>
                {t.confirmRemove}
              </Button>
            ) : (
              <Button isDisabled={!canSave} onPress={() => void submit(draft)}>
                {t.save}
              </Button>
            )}
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  )
}

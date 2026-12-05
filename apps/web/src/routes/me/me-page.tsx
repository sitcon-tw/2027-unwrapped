import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { UploadKind } from '@unwrapped/model'
import { useEffect, useState } from 'react'

import { copyText } from '@/cards/optin/clipboard'
import { deleteRecord, deleteUpload, knownKind } from '@/cards/optin/delete'
import { useStore } from '@/data/store'
import { parseDeleteHash } from '@/data/uploads'
import {
  Button,
  CheckIcon,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  ToastIcon,
  useToast,
} from '@/ui'

const KIND_LABEL: Record<UploadKind, string> = {
  card: optinCopy.kindReadme.text,
  twin: optinCopy.kindTwin.text,
  group: optinCopy.kindGroup.text,
  question: optinCopy.kindWall.text,
}

/** README cards stay until deleted; the rest are purged after the conference (PLAN). */
function keepLabel(kind: UploadKind): string {
  return kind === 'card' ? optinCopy.keepUntilDelete.text : optinCopy.keepUntilEvent.text
}

/** What the confirm dialog is about to delete. */
type Pending =
  | { from: 'list'; id: string; kind: UploadKind }
  | { from: 'link'; id: string; token: string; kind: UploadKind | undefined }

/** The delete link in the address bar, as a pending confirm; null when there is none. */
function pendingFromHash(): Pending | null {
  const link = parseDeleteHash(globalThis.location.hash)
  return link ? { from: 'link', ...link, kind: knownKind(link.id) } : null
}

/** Take `#del=…` out of the address bar; the token stays in this page's memory only. */
function scrubDeleteHash(): void {
  if (!parseDeleteHash(globalThis.location.hash)) return
  const url = new URL(globalThis.location.href)
  globalThis.history.replaceState(globalThis.history.state, '', url.pathname + url.search)
}

/**
 * O3 /me 我的上傳: this page lifetime's uploads, each deletable in one tap (after a confirm),
 * and a `#del=` link opens its confirm directly. The list is memory only and is gone after a
 * reload, so the page says to keep the delete link (PLAN-impl §2.5, T1 F-WEB-2).
 */
export function MePage() {
  const items = useStore((s) => s.uploads.items)
  const toast = useToast()
  const [pending, setPending] = useState<Pending | null>(pendingFromHash)
  const [busy, setBusy] = useState(false)

  // A delete link opened here (on load or by a later hash change) goes straight to its confirm.
  useEffect(() => {
    scrubDeleteHash()
    const onHash = () => {
      const next = pendingFromHash()
      scrubDeleteHash()
      if (next) setPending(next)
    }
    globalThis.addEventListener('hashchange', onHash)
    return () => globalThis.removeEventListener('hashchange', onHash)
  }, [])

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    const result =
      pending.from === 'list'
        ? await deleteRecord(pending.id)
        : await deleteUpload(pending.id, pending.token, pending.kind)
    setBusy(false)
    setPending(null)
    toast.add(
      result === 'deleted'
        ? {
            title: optinCopy.meDeleted.text,
            description: (
              <ToastIcon>
                <CheckIcon />
              </ToastIcon>
            ),
            data: { result: 'deleted' },
          }
        : { title: optinCopy.meDeleteFailed.text, data: { result: 'failed' } },
    )
  }

  const copyLink = async (link: string) => {
    if (await copyText(link)) toast.add({ title: flowCopy.promptCopied.text })
  }

  return (
    <main
      data-route="me"
      data-legible-scope
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 pt-safe-4 px-safe-4 pb-safe-6"
    >
      <h1 className="text-3xl font-black text-cream">{optinCopy.meTitle.text}</h1>

      {items.length === 0 ? (
        <p className="text-base text-cream-muted" data-testid="me-empty">
          {optinCopy.meEmpty.text}
        </p>
      ) : (
        <>
          <p className="text-sm font-bold text-celestial" role="note" data-testid="me-keep-hint">
            {optinCopy.deleteLinkHint.text}
          </p>
          <ul className="flex flex-col gap-3" data-testid="me-list">
            {items.map((r) => (
              <li
                key={r.id}
                data-testid="me-item"
                data-id={r.id}
                className="flex flex-col gap-3 rounded-xl border border-cream-line bg-navy-deep p-4"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-base font-bold text-cream">{KIND_LABEL[r.kind]}</span>
                  <span className="text-sm text-cream-muted">{keepLabel(r.kind)}</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    onClick={() => void copyLink(r.deleteLink)}
                    data-testid="me-copy-link"
                  >
                    {optinCopy.deleteLinkLabel.text}
                  </Button>
                  <Button
                    variant="accent"
                    onClick={() => setPending({ from: 'list', id: r.id, kind: r.kind })}
                    data-testid="me-delete"
                  >
                    {optinCopy.meDelete.text}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null)
        }}
      >
        <DialogContent closeLabel={flowCopy.cancel.text} data-testid="me-confirm">
          <DialogTitle>{optinCopy.meDeleteConfirm.text}</DialogTitle>
          {pending?.kind ? <DialogDescription>{KIND_LABEL[pending.kind]}</DialogDescription> : null}
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" disabled={busy} />}>
              {flowCopy.cancel.text}
            </DialogClose>
            <Button
              variant="accent"
              disabled={busy}
              onClick={() => void confirm()}
              data-testid="me-confirm-delete"
            >
              {optinCopy.meDelete.text}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}

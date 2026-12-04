import { createRoute } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo, useState } from 'react'

import { rootRoute } from '@/app/root-route'
import {
  confirmBackend,
  needsBackendConfirmation,
  saveBackendSetting,
  whenBackendReady,
} from '@/api/backend'
import { store, useStore } from '@/data/store'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
} from '@/ui'

function hostOf(base: string | null): string {
  if (!base) return ''
  try {
    return new URL(base).host
  } catch {
    return base
  }
}

/** O2 /settings (storyboard §O2): which backend, is it up, and a safe way to change it. */
function SettingsPage() {
  const backend = useStore((s) => s.backend)
  const [input, setInput] = useState('')
  const [invalid, setInvalid] = useState(false)
  /** The settings choice to go back to when the dialog is cancelled. */
  const [previous, setPrevious] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)

  const confirming = needsBackendConfirmation(backend)

  const apply = async () => {
    setBusy(true)
    await whenBackendReady()
    const b = store.getState().backend
    setPrevious(b.origin === 'settings' ? b.base : null)
    const ok = await saveBackendSetting(input)
    setInvalid(!ok)
    setBusy(false)
  }

  const cancel = async () => {
    await saveBackendSetting(previous)
  }

  const reset = async () => {
    setInput('')
    setInvalid(false)
    await saveBackendSetting(null)
  }

  const status =
    backend.status === 'online'
      ? flowCopy.settingsOnline.text
      : backend.status === 'offline'
        ? flowCopy.settingsOffline.text
        : null

  return (
    <FlowFrame route="settings">
      <Enter at={0} className="mt-4">
        <h1 className="text-2xl font-black text-cream">{flowCopy.settingsTitle.text}</h1>
      </Enter>

      <Enter at={80} className="mt-6 flex flex-col gap-1">
        <p className="text-sm text-cream-muted">{flowCopy.settingsCurrent.text}</p>
        <p className="text-lg font-bold break-all text-cream" data-backend-host>
          {hostOf(backend.base)}
        </p>
        <p
          role="status"
          aria-live="polite"
          data-backend-status={backend.status}
          className="min-h-6 text-sm text-cream-muted"
        >
          {status}
        </p>
      </Enter>

      <Enter at={160} className="mt-8 flex flex-col gap-3">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void apply()
          }}
        >
          <Field invalid={invalid}>
            <FieldLabel>{flowCopy.settingsCustom.text}</FieldLabel>
            <Input
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://"
              value={input}
              onValueChange={(value) => {
                setInput(value)
                setInvalid(false)
              }}
            />
          </Field>
          <Button type="submit" variant="secondary" disabled={busy || input.trim() === ''}>
            {flowCopy.settingsApply.text}
          </Button>
        </form>
        <div>
          <Button variant="ghost" onClick={() => void reset()}>
            {flowCopy.settingsReset.text}
          </Button>
        </div>
      </Enter>

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && needsBackendConfirmation(store.getState().backend)) void cancel()
        }}
      >
        <DialogContent closeLabel={flowCopy.cancel.text}>
          <DialogTitle>{flowCopy.settingsConfirmTitle.text}</DialogTitle>
          <DialogDescription>
            {flowCopy.settingsConfirmBody.text.replace('{host}', hostOf(backend.base))}
          </DialogDescription>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>{flowCopy.cancel.text}</DialogClose>
            <Button variant="primary" onClick={() => void confirmBackend()}>
              {flowCopy.settingsConfirm.text}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FlowFrame>
  )
}

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
})

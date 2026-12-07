import { webaiCopy } from '@unwrapped/content/copy/webai'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { type ReactNode, useMemo, useState } from 'react'

import { Button, cn } from '@/ui'

import { BrowserOnlyNote } from './browser-only-note'
import { ChatIcon, GiftIcon } from './flow-icons'
import { StepBar } from './flow-steps'
import { promptScene } from './scenes'
import { setWebMethod, useScope, type WebMethod } from './scope'
import { TradeoffSheet } from './tradeoff-sheet'
import { Enter, useFlowScene } from './ui'

/**
 * The web AI part, first step: how to open it. The export of the chats is the full version
 * (real numbers, act 2's statistics); the AI's own memory is quicker and looser, a second-best
 * path, so picking it opens the trade-off sheet first.
 */
export function WebStep({
  onBack,
  onPick,
}: {
  onBack: () => void
  /** The method is set; go to its first step. */
  onPick: (method: WebMethod) => void
}) {
  const current = useScope((s) => s.webMethod)
  const [ask, setAsk] = useState(false)
  const scene = useMemo(() => promptScene(), [])
  useFlowScene(scene)

  const pick = (method: WebMethod) => {
    if (method === 'memory') {
      setAsk(true)
      return
    }
    setWebMethod('export')
    onPick('export')
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <h1 data-legible className="text-2xl font-black text-cream">
          {webaiCopy.methodTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-2">
        <p data-legible className="text-sm text-cream-muted">
          {webaiCopy.methodLead.text}
        </p>
      </Enter>
      <Enter at={240} className="mt-6 flex flex-col gap-3">
        <MethodCard
          method="export"
          title={webaiCopy.methodExport.text}
          what={webaiCopy.methodExportWhat.text}
          badge={webaiCopy.methodExportBadge.text}
          icon={<GiftIcon />}
          current={current === 'export'}
          onPick={() => pick('export')}
        />
        <MethodCard
          method="memory"
          title={webaiCopy.methodMemory.text}
          what={webaiCopy.methodMemoryWhat.text}
          icon={<ChatIcon />}
          current={current === 'memory'}
          onPick={() => pick('memory')}
        />
      </Enter>

      <div className="flex-1" />

      <TradeoffSheet
        kind="web-memory"
        open={ask}
        onClose={() => setAsk(false)}
        onCancel={() => {
          setAsk(false)
          setWebMethod('export')
          onPick('export')
        }}
        onConfirm={() => {
          setAsk(false)
          setWebMethod('memory')
          onPick('memory')
        }}
      />

      <StepBar at={400} note={<BrowserOnlyNote />}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
      </StepBar>
    </div>
  )
}

function MethodCard({
  method,
  title,
  what,
  badge,
  icon,
  current,
  onPick,
}: {
  method: WebMethod
  title: string
  what: string
  badge?: string
  icon: ReactNode
  current: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      data-web-method={method}
      data-legible
      className={cn(
        'flex min-h-20 w-full motion-press cursor-pointer items-center gap-4 rounded-lg border bg-surface px-4 py-4 text-left focus-ring motion-state hover:border-cream-muted',
        current ? 'border-orbit' : 'border-hairline',
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-ink text-cream [&_svg]:size-5"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-lg font-bold text-cream">
          {title}
          {badge && (
            <span className="rounded-full border border-celestial px-2 text-xs font-bold text-celestial">
              {badge}
            </span>
          )}
        </span>
        <span className="text-sm text-pretty text-cream-muted">{what}</span>
      </span>
    </button>
  )
}

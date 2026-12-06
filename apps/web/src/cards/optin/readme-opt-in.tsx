import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { ViewModel } from '@unwrapped/model'
import { m } from 'motion/react'
import { useMemo, useState } from 'react'

import { track } from '@/analytics'
import { useReducedMotion } from '@/app'
import { fill } from '@/cards/templates/format'
import { useStore } from '@/data/store'
import { duration, ease, seconds } from '@/styles/motion'
import {
  Button,
  Checkbox,
  CheckIcon,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  ToastIcon,
  useToast,
} from '@/ui'

import { copyText } from './clipboard'
import { buildCardRequest, readmeFields, type UploadedCard, uploadReadmeCard } from './upload'

export interface ReadmeOptInProps {
  vm: ViewModel
  /** Card on screen when the user uploads (A, B, C, LEAK); sets the short link's utm_content. */
  card?: string | undefined
}

type Phase = { kind: 'ask' } | { kind: 'sending' } | { kind: 'done'; card: UploadedCard }

/** One value to copy: label, the value itself (selectable), and a copy button. */
function CopyRow({
  label,
  value,
  button,
  testId,
  emphasis = false,
  onCopied,
}: {
  label: string
  value: string
  button: string
  testId: string
  emphasis?: boolean
  onCopied?: () => void
}) {
  const toast = useToast()
  const copy = async () => {
    if (!(await copyText(value))) return
    onCopied?.()
    toast.add({
      title: flowCopy.promptCopied.text,
      description: (
        <ToastIcon>
          <CheckIcon />
        </ToastIcon>
      ),
    })
  }
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <span className={emphasis ? 'text-base font-bold text-cream' : 'text-sm text-cream-muted'}>
        {label}
      </span>
      <div className="flex items-center gap-2">
        <output
          className="min-h-11 min-w-0 flex-1 content-center rounded-md border border-cream-line bg-navy-deep px-3 text-sm break-all text-cream select-all"
          data-testid={`${testId}-value`}
        >
          {value}
        </output>
        <Button variant={emphasis ? 'accent' : 'secondary'} onClick={() => void copy()}>
          {button}
        </Button>
      </div>
    </div>
  )
}

/**
 * Storyboard K "README 勾選": collapsed by default. Open, it lists every field that would be
 * uploaded (with the values), the verdict as a separate unticked box, and how long it is kept;
 * only "同意並上傳" sends anything. Afterwards: the Markdown, the short link and the delete
 * link, which is the only way to delete later (memory only, PLAN-impl §2.5).
 */
export function ReadmeOptIn({ vm, card }: ReadmeOptInProps) {
  const reduced = useReducedMotion()
  const toast = useToast()
  const online = useStore((s) => s.backend.status === 'online' && s.backend.features.cards)
  const fields = useMemo(() => readmeFields(vm), [vm])
  const celebrity = vm['celebrity-match'].ok
    ? (vm['celebrity-match'].value.matches[0]?.name ?? null)
    : null
  const [open, setOpen] = useState(false)
  const [withVerdict, setWithVerdict] = useState(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'ask' })

  if (!fields || (!online && phase.kind !== 'done')) return null

  const agree = async () => {
    setPhase({ kind: 'sending' })
    const result = await uploadReadmeCard(buildCardRequest(fields, { withVerdict, card }))
    if (result.kind === 'done') {
      setPhase({ kind: 'done', card: result.card })
      return
    }
    setPhase({ kind: 'ask' })
    toast.add({ title: flowCopy.authRetry.text })
  }

  const shared = () => track({ name: 'share_click', card: 'README' })
  const values = [fields.persona, ...(fields.celebrityId && celebrity ? [celebrity] : [])]

  return (
    <m.section
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{
        duration: seconds(reduced ? duration.crossfade : duration.enter),
        delay: 0.8,
        ease: ease.enter,
      }}
      className="w-[var(--col,80%)]"
      data-testid="readme-optin"
    >
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger data-testid="readme-toggle">
          {optinCopy.readmeToggle.text}
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="flex flex-col gap-4 pt-2">
            {phase.kind === 'done' ? (
              <>
                <CopyRow
                  label={optinCopy.deleteLinkLabel.text}
                  value={phase.card.deleteLink}
                  button={flowCopy.promptCopy.text}
                  testId="readme-delete-link"
                  emphasis
                />
                <p className="-mt-2 text-sm font-bold text-celestial" role="note">
                  {optinCopy.deleteLinkHint.text}
                </p>
                <CopyRow
                  label={optinCopy.readmeCopy.text}
                  value={phase.card.markdown}
                  button={flowCopy.promptCopy.text}
                  testId="readme-markdown"
                  onCopied={shared}
                />
                <CopyRow
                  label={optinCopy.readmeShortLink.text}
                  value={phase.card.shareUrl}
                  button={flowCopy.promptCopy.text}
                  testId="readme-short-link"
                  onCopied={shared}
                />
              </>
            ) : (
              <>
                <p className="text-sm text-cream-muted" data-testid="readme-fields">
                  {fill(optinCopy.uploads.text, { fields: optinCopy.readmeFields.text })}
                </p>
                <ul className="flex flex-wrap gap-2" data-testid="readme-values">
                  {values.map((v) => (
                    <li
                      key={v}
                      className="rounded-full border border-cream-line px-3 py-1 text-sm text-cream"
                    >
                      {v}
                    </li>
                  ))}
                </ul>
                {fields.verdict ? (
                  <label className="flex min-h-11 items-start gap-3 text-sm text-cream">
                    <Checkbox
                      checked={withVerdict}
                      onCheckedChange={setWithVerdict}
                      data-testid="readme-verdict"
                    />
                    <span className="flex flex-col gap-1">
                      {optinCopy.readmeVerdict.text}
                      <q className="text-cream-muted">{fields.verdict}</q>
                    </span>
                  </label>
                ) : null}
                <p className="text-sm text-cream-muted">{optinCopy.keepUntilDelete.text}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="accent"
                    disabled={phase.kind === 'sending'}
                    onClick={() => void agree()}
                    data-testid="readme-agree"
                  >
                    {optinCopy.agree.text}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={phase.kind === 'sending'}
                    onClick={() => setOpen(false)}
                    data-testid="readme-decline"
                  >
                    {optinCopy.decline.text}
                  </Button>
                </div>
              </>
            )}
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </m.section>
  )
}

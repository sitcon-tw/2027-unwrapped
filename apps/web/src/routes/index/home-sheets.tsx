// Home's two overlays: O4 隱私權聲明 (storyboard §O4, formerly the /privacy page) and the
// background music's credit. A bottom sheet on phones, a dialog from the md breakpoint up.
// Loaded on first open (route.tsx), so neither the overlays nor the statement's copy weigh on
// the home page's JS (D2: home JS budget).
//
// Privacy: seven promises checked against the code (copy/privacy.ts), the upload table, and
// the notice that 個資法 §8 asks for, folded by default. The footer is the only way to
// /settings (C1), next to /me.

import { flowCopy } from '@unwrapped/content/copy/flow'
import { privacyCopy } from '@unwrapped/content/copy/privacy'
import { Link } from '@tanstack/react-router'
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'

import { contactEmail, whenDeployConfigLoaded } from '@/api/backend'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/ui/drawer'

const c = privacyCopy
type Key = keyof typeof c

interface PrivacyPromise {
  title: Key
  body?: Key
  /** Bullet points under the body. */
  points?: readonly Key[]
}

/** The promises, in order; the upload one (index UPLOAD_PROMISE) also gets the upload table. */
export const PROMISES: readonly PrivacyPromise[] = [
  {
    title: 'localTitle',
    body: 'localBody',
    points: ['localQuotes', 'localVerdicts', 'localTimes'],
  },
  { title: 'stringTitle', body: 'stringBody' },
  { title: 'semanticTitle', body: 'semanticBody' },
  { title: 'leakTitle', body: 'leakBody' },
  {
    title: 'githubTitle',
    body: 'githubBody',
    points: ['githubDirect', 'githubCommits', 'githubServer', 'githubPrivate', 'githubLookup'],
  },
  { title: 'uploadTitle', body: 'uploadBody' },
  { title: 'trackingTitle', points: ['trackingGtm', 'trackingNone', 'trackingCount'] },
]
const UPLOAD_PROMISE = 5

/** Each opt-in upload: name, what is sent, who can see it, how long it is kept. */
export const UPLOADS = [
  ['readmeName', 'readmeWhat', 'readmeWho', 'readmeKeep'],
  ['twinName', 'twinWhat', 'twinWho', 'keepEvent'],
  ['groupName', 'groupWhat', 'groupWho', 'keepEvent'],
  ['wallName', 'wallWhat', 'wallWho', 'keepEvent'],
] as const satisfies readonly (readonly [Key, Key, Key, Key])[]

/** The 個資法 §8 notice rows, label then value; `noticeRights` carries the contact address. */
export const NOTICE = [
  ['noticeCollectorLabel', 'noticeCollector'],
  ['noticePurposeLabel', 'noticePurpose'],
  ['noticeTypesLabel', 'noticeTypes'],
  ['noticePeriodLabel', 'noticePeriod'],
  ['noticeRegionLabel', 'noticeRegion'],
  ['noticeRecipientsLabel', 'noticeRecipients'],
  ['noticeMethodLabel', 'noticeMethod'],
  ['noticeRightsLabel', 'noticeRights'],
  ['noticeOptionalLabel', 'noticeOptional'],
] as const satisfies readonly (readonly [Key, Key])[]

/** The background music's Uppbeat track page, which its free licence asks to credit. */
export const MUSIC_CREDIT_URL = 'https://uppbeat.io/t/torus/a-fresh-beginning'

export type HomeSheet = 'privacy' | 'music'

/** Tailwind's md breakpoint: a dialog from here up, a bottom sheet below. */
const DESKTOP = '(min-width: 48rem)'

function subscribeDesktop(onChange: () => void): () => void {
  const media = window.matchMedia(DESKTOP)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )
}

/** The title and description of whichever overlay holds the content. */
interface Parts {
  Title: ComponentType<{ children: ReactNode }>
  Description: ComponentType<{ children: ReactNode }>
}

const SHEET_PARTS: Parts = { Title: DrawerTitle, Description: DrawerDescription }
const DIALOG_PARTS: Parts = { Title: DialogTitle, Description: DialogDescription }

const FOOTER_LINK =
  'inline-flex min-h-11 items-center text-sm text-cream-muted underline underline-offset-4 focus-ring'

function useContactEmail(): string {
  const [email, setEmail] = useState(contactEmail)
  useEffect(() => {
    let live = true
    void whenDeployConfigLoaded().then(() => {
      if (live) setEmail(contactEmail())
    })
    return () => {
      live = false
    }
  }, [])
  return email
}

/** A copy text with `{email}` turned into a mailto link. */
function WithEmail({ text, email }: { text: string; email: string }) {
  const [before = '', after = ''] = text.split('{email}')
  return (
    <>
      {before}
      <a
        href={`mailto:${email}`}
        className="break-all text-cream underline underline-offset-4 focus-ring"
      >
        {email}
      </a>
      {after}
    </>
  )
}

const BODY = 'text-base text-cream-muted'

function UploadTable() {
  return (
    <ul className="mt-2 flex flex-col gap-3">
      {UPLOADS.map(([name, what, who, keep]) => (
        <li key={name} className="rounded-lg border border-cream-line p-3">
          <h4 className="font-bold text-cream">{c[name].text}</h4>
          <dl className="mt-1 flex flex-col gap-1 text-sm">
            {(
              [
                ['uploadWhat', what],
                ['uploadWho', who],
                ['uploadKeep', keep],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex gap-3">
                <dt className="w-16 shrink-0 text-cream-muted">{c[label].text}</dt>
                <dd className="text-cream">{c[value].text}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  )
}

function Notice({ email }: { email: string }) {
  return (
    <details className="group mt-2 rounded-lg border border-cream-line" data-privacy-notice>
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-base font-bold text-cream focus-ring">
        {c.noticeTitle.text}
      </summary>
      <div className="px-3 pb-3">
        <p className="text-sm text-cream-muted">{c.noticeLead.text}</p>
        <dl className="mt-2 flex flex-col gap-2 text-sm">
          {NOTICE.map(([label, value]) => (
            <div key={label}>
              <dt className="font-bold text-cream">{c[label].text}</dt>
              <dd className="text-cream-muted">
                {value === 'noticeRights' ? (
                  <WithEmail text={c[value].text} email={email} />
                ) : (
                  c[value].text
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  )
}

/** The privacy sheet's body: intro, promises, the 個資法 notice and footer links. */
export function PrivacyContent({ Title, Description }: Parts) {
  const email = useContactEmail()
  return (
    <>
      <Title>{c.title.text}</Title>
      <Description>{c.intro.text}</Description>
      <ol
        className="mt-2 flex list-decimal flex-col gap-6 pl-5 marker:text-cream-muted"
        aria-label={c.promisesTitle.text}
      >
        {PROMISES.map(({ title, body, points }, i) => (
          <li key={title} className="flex flex-col gap-1">
            <h3 className="text-lg font-bold text-cream" data-privacy-promise>
              {c[title].text}
            </h3>
            {body && <p className={BODY}>{c[body].text}</p>}
            {points && (
              <ul className={`${BODY} flex list-disc flex-col gap-1 pl-5`}>
                {points.map((k) => (
                  <li key={k}>{c[k].text}</li>
                ))}
              </ul>
            )}
            {i === UPLOAD_PROMISE && (
              <>
                <UploadTable />
                <p className="text-sm text-cream-muted">{c.uploadAfter.text}</p>
              </>
            )}
          </li>
        ))}
      </ol>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-bold text-cream">{c.celebTitle.text}</h3>
        <p className={BODY}>{c.celebBody.text}</p>
      </section>
      <Notice email={email} />
      <footer className="mt-4 flex flex-wrap gap-x-6 border-t border-cream-line pt-4">
        <Link to="/me" className={FOOTER_LINK}>
          {c.myUploads.text}
        </Link>
        <Link to="/settings" className={FOOTER_LINK}>
          {c.settings.text}
        </Link>
      </footer>
    </>
  )
}

/** The music sheet's body: the track, and Uppbeat's credit as it gave it (link, licence code). */
export function MusicContent({ Title, Description }: Parts) {
  return (
    <>
      <Title>{flowCopy.musicTitle.text}</Title>
      <Description>{flowCopy.musicTrack.text}</Description>
      <p className="text-sm break-all text-cream-muted">
        {flowCopy.homeMusicCreditLead.text}{' '}
        <a
          href={MUSIC_CREDIT_URL}
          target="_blank"
          rel="noreferrer"
          className="text-cream underline underline-offset-4 focus-ring"
        >
          {MUSIC_CREDIT_URL}
        </a>
        <br />
        {flowCopy.homeMusicLicense.text}
      </p>
    </>
  )
}

export interface HomeSheetsProps {
  open: HomeSheet | null
  onClose: () => void
}

interface OverlayProps {
  name: HomeSheet
  open: boolean
  onClose: () => void
  desktop: boolean
  children: (parts: Parts) => ReactNode
}

/** A bottom sheet on phones, a centred dialog on desktop, with the same content. */
function Overlay({ name, open, onClose, desktop, children }: OverlayProps) {
  const onOpenChange = (next: boolean) => {
    if (!next) onClose()
  }
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent data-sheet={name} closeLabel={flowCopy.close.text} size="lg">
          {children(DIALOG_PARTS)}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent data-sheet={name}>{children(SHEET_PARTS)}</DrawerContent>
    </Drawer>
  )
}

/** Both overlays, controlled by the home page; one is open at a time. */
export function HomeSheets({ open, onClose }: HomeSheetsProps) {
  const desktop = useDesktop()
  return (
    <>
      <Overlay name="privacy" open={open === 'privacy'} onClose={onClose} desktop={desktop}>
        {(parts) => <PrivacyContent {...parts} />}
      </Overlay>
      <Overlay name="music" open={open === 'music'} onClose={onClose} desktop={desktop}>
        {(parts) => <MusicContent {...parts} />}
      </Overlay>
    </>
  )
}

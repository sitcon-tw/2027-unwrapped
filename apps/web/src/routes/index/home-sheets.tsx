// Home's two overlays: O4 隱私權聲明 (storyboard §O4, formerly the /privacy page) and the
// background music's credit. A bottom sheet on phones, a dialog from the md breakpoint up.
// Loaded on first open (route.tsx), so neither the overlays nor the promises' copy weigh on
// the home page's JS (D2: home JS budget).
//
// Privacy: the ten promises of PLAN.md's draft, written to be read, not as a legal document.
// The contact line appears only when config.json sets contactEmail. The footer is the only way
// to /settings (C1), next to /me.

import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'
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

const c = optinCopy

/** The promises, in PLAN.md's order; contact is added after them when configured. */
export const PROMISES = [
  ['pLocalTitle', 'pLocalBody'],
  ['pNoStoreTitle', 'pNoStoreBody'],
  ['pInspectTitle', 'pInspectBody'],
  ['pSemanticTitle', 'pSemanticBody'],
  ['pGithubTitle', 'pGithubBody'],
  ['pConsentTitle', 'pConsentBody'],
  ['pTrackingTitle', 'pTrackingBody'],
  ['pTwinTitle', 'pTwinBody'],
  ['pCelebTitle', 'pCelebBody'],
] as const satisfies readonly (readonly [keyof typeof c, keyof typeof c])[]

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

function useContactEmail(): string | null {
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

function ContactBody({ email }: { email: string }) {
  const [before = '', after = ''] = c.pContactBody.text.split('{email}')
  return (
    <p className="text-base text-cream-muted">
      {before}
      <a
        href={`mailto:${email}`}
        className="break-all text-cream underline underline-offset-4 focus-ring"
      >
        {email}
      </a>
      {after}
    </p>
  )
}

/** The privacy sheet's body: intro, promises, contact (when configured) and footer links. */
export function PrivacyContent({ Title, Description }: Parts) {
  const email = useContactEmail()
  return (
    <>
      <Title>{c.privacyTitle.text}</Title>
      <Description>{c.privacyIntro.text}</Description>
      <ol className="mt-2 flex flex-col gap-6">
        {PROMISES.map(([title, body]) => (
          <li key={title} className="flex flex-col gap-1">
            <h3 className="text-lg font-bold text-cream">{c[title].text}</h3>
            <p className="text-base text-cream-muted">{c[body].text}</p>
          </li>
        ))}
        {email && (
          <li className="flex flex-col gap-1">
            <h3 className="text-lg font-bold text-cream" data-privacy-contact>
              {c.pContactTitle.text}
            </h3>
            <ContactBody email={email} />
          </li>
        )}
      </ol>
      <footer className="mt-4 flex flex-wrap gap-x-6 border-t border-cream-line pt-4">
        <Link to="/me" className={FOOTER_LINK}>
          {c.privacyMyUploads.text}
        </Link>
        <Link to="/settings" className={FOOTER_LINK}>
          {c.privacySettings.text}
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

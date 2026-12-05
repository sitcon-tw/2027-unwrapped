// O4 /privacy (storyboard §O4): the ten promises of PLAN.md's draft, written to be read, not
// as a legal document. The contact line appears only when config.json sets contactEmail. The
// footer is the only way to /settings (C1), next to /me.

import type { UniverseScene } from '@unwrapped/model'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { Link } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'

import { contactEmail, whenDeployConfigLoaded } from '@/api/backend'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'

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

/** A still, far view of the galaxy at 30% brightness: there, but not in the way of reading. */
export function privacyScene(): UniverseScene {
  const base = homeScene()
  return {
    ...base,
    nebula: base.nebula.map((n) => ({ ...n, intensity: n.intensity * 0.3 })),
    litRatio: 0,
    vortexSpeed: 0,
  }
}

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

export function PrivacyPage() {
  const scene = useMemo(() => privacyScene(), [])
  useFlowScene(scene)
  const email = useContactEmail()

  return (
    <FlowFrame route="privacy">
      <Enter at={0} className="mt-4">
        <h1 className="text-3xl font-black text-cream">{c.privacyTitle.text}</h1>
      </Enter>
      <Enter at={80} className="mt-4">
        <p className="text-base text-cream-muted">{c.privacyIntro.text}</p>
      </Enter>

      <ol className="mt-8 flex flex-col gap-6">
        {PROMISES.map(([title, body], i) => (
          <Enter as="li" key={title} at={160 + i * 40} className="flex flex-col gap-1">
            <h2 className="text-lg font-bold text-cream">{c[title].text}</h2>
            <p className="text-base text-cream-muted">{c[body].text}</p>
          </Enter>
        ))}
        {email && (
          <Enter as="li" at={160 + PROMISES.length * 40} className="flex flex-col gap-1">
            <h2 className="text-lg font-bold text-cream" data-privacy-contact>
              {c.pContactTitle.text}
            </h2>
            <ContactBody email={email} />
          </Enter>
        )}
      </ol>

      <footer className="mt-12 flex flex-wrap gap-x-6 border-t border-cream-line pt-4">
        <Link
          to="/me"
          className="inline-flex min-h-11 items-center text-sm text-cream-muted underline underline-offset-4 focus-ring"
        >
          {c.privacyMyUploads.text}
        </Link>
        <Link
          to="/settings"
          className="inline-flex min-h-11 items-center text-sm text-cream-muted underline underline-offset-4 focus-ring"
        >
          {c.privacySettings.text}
        </Link>
      </footer>
    </FlowFrame>
  )
}

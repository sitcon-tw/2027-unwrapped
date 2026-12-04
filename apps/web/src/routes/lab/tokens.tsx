import type { ReactNode } from 'react'

import { LabCaption, LabSection } from './section'

function Swatch({ name, value, children }: { name: string; value: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2">
      {children}
      <span className="text-sm font-bold">{name}</span>
      <span className="text-xs text-cream-muted tabular-nums">{value}</span>
    </li>
  )
}

export function ColorTokens() {
  return (
    <LabSection id="lab-color" title="Colour">
      <LabCaption>VI six</LabCaption>
      <ul className="grid grid-cols-3 gap-4">
        <Swatch name="navy" value="#151F41">
          <span className="h-16 w-full rounded-md border border-cream-line bg-navy" />
        </Swatch>
        <Swatch name="orbit" value="#168BEE">
          <span className="h-16 w-full rounded-md border border-cream-line bg-orbit" />
        </Swatch>
        <Swatch name="celestial" value="#A3D5FF">
          <span className="h-16 w-full rounded-md border border-cream-line bg-celestial" />
        </Swatch>
        <Swatch name="lavender" value="#C5B5FF">
          <span className="h-16 w-full rounded-md border border-cream-line bg-lavender" />
        </Swatch>
        <Swatch name="signal" value="#FF82C0">
          <span className="h-16 w-full rounded-md border border-cream-line bg-signal" />
        </Swatch>
        <Swatch name="cream" value="#FFF3E3">
          <span className="h-16 w-full rounded-md border border-cream-line bg-cream" />
        </Swatch>
      </ul>
      <LabCaption>Mixed steps</LabCaption>
      <ul className="grid grid-cols-3 gap-4">
        <Swatch name="cream-muted" value="72%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-cream-muted" />
        </Swatch>
        <Swatch name="cream-faint" value="52%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-cream-faint" />
        </Swatch>
        <Swatch name="cream-line" value="18%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-cream-line" />
        </Swatch>
        <Swatch name="cream-wash" value="7%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-cream-wash" />
        </Swatch>
        <Swatch name="navy-veil" value="78%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-navy-veil" />
        </Swatch>
        <Swatch name="navy-deep" value="+12% black">
          <span className="h-16 w-full rounded-md border border-cream-line bg-navy-deep" />
        </Swatch>
        <Swatch name="orbit-wash" value="16%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-orbit-wash" />
        </Swatch>
        <Swatch name="lavender-wash" value="14%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-lavender-wash" />
        </Swatch>
        <Swatch name="signal-wash" value="14%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-signal-wash" />
        </Swatch>
        <Swatch name="celestial-wash" value="14%">
          <span className="h-16 w-full rounded-md border border-cream-line bg-celestial-wash" />
        </Swatch>
      </ul>
      <LabCaption>Text on navy</LabCaption>
      <div className="flex flex-col gap-1">
        <p className="text-base text-cream">cream: body and headings</p>
        <p className="text-base text-cream-muted">cream-muted: secondary text</p>
        <p className="text-lg text-cream-faint">cream-faint: large or decorative only</p>
      </div>
    </LabSection>
  )
}

function TypeRow({ token, px, children }: { token: string; px: number; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1 border-b border-cream-line pb-3">
      <span className="text-xs text-cream-muted tabular-nums">
        text-{token} · {px}px
      </span>
      {children}
    </li>
  )
}

export function TypeTokens() {
  return (
    <LabSection id="lab-type" title="Type">
      <p className="type-display text-base">SITCON 2027 · UNWRAPPED</p>
      <LabCaption>font-display · 900 · tracking-display</LabCaption>
      <ul className="flex flex-col gap-3 overflow-hidden">
        <TypeRow token="xs" px={12}>
          <span className="text-xs">Commit 2027 orbit</span>
        </TypeRow>
        <TypeRow token="sm" px={14}>
          <span className="text-sm">Commit 2027 orbit</span>
        </TypeRow>
        <TypeRow token="base" px={16}>
          <span className="text-base">Commit 2027 orbit</span>
        </TypeRow>
        <TypeRow token="lg" px={18}>
          <span className="text-lg">Commit 2027 orbit</span>
        </TypeRow>
        <TypeRow token="xl" px={22}>
          <span className="text-xl font-bold">Commit 2027 orbit</span>
        </TypeRow>
        <TypeRow token="2xl" px={28}>
          <span className="text-2xl font-bold">Commit 2027</span>
        </TypeRow>
        <TypeRow token="3xl" px={36}>
          <span className="text-3xl font-black">Orbit 2027</span>
        </TypeRow>
        <TypeRow token="4xl" px={48}>
          <span className="text-4xl font-black tabular-nums">1,337</span>
        </TypeRow>
        <TypeRow token="5xl" px={64}>
          <span className="text-5xl font-black tabular-nums">2027</span>
        </TypeRow>
        <TypeRow token="6xl" px={88}>
          <span className="text-6xl font-black tabular-nums">365</span>
        </TypeRow>
        <TypeRow token="7xl" px={120}>
          <span className="text-7xl font-black tracking-tight">ENTJ</span>
        </TypeRow>
      </ul>
      <LabCaption>Weights</LabCaption>
      <p className="flex flex-wrap gap-4 text-2xl">
        <span className="font-regular">400</span>
        <span className="font-medium">500</span>
        <span className="font-bold">700</span>
        <span className="font-black">900</span>
      </p>
    </LabSection>
  )
}

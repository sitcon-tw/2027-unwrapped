import type { ReactNode } from 'react'

import { Separator } from '@/ui'

export function LabSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <Separator dashed />
      <h2 id={id} className="type-display text-sm text-celestial">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function LabCaption({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium tracking-wider text-cream-muted uppercase">{children}</p>
}

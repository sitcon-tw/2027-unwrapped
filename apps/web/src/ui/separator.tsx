import { Separator as SeparatorPrimitive } from '@base-ui/react/separator'

import { cn } from './cn'

/** Hairline, or the KV's dashed orbit when `dashed`. */
function Separator({
  className,
  orientation = 'horizontal',
  dashed = false,
  ...props
}: SeparatorPrimitive.Props & { dashed?: boolean }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        'shrink-0 border-cream-line',
        orientation === 'horizontal' ? 'w-full border-t' : 'self-stretch border-l',
        dashed && 'border-dashed',
        className,
      )}
      {...props}
    />
  )
}

export { Separator }

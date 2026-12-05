import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from './cn'

const buttonVariants = cva(
  [
    'inline-flex shrink-0 motion-press cursor-pointer items-center justify-center gap-2 focus-ring',
    'rounded-full font-bold whitespace-nowrap select-none',
    'data-disabled:cursor-not-allowed data-disabled:opacity-40',
    '[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** Signal Pink: reserved for SITCON calls to action. */
        primary: 'bg-signal text-navy hover:bg-cream',
        /**
         * Orbit Blue: the main action of a screen that is not a SITCON call to action (start,
         * next, confirm). Navy text keeps AA contrast (≈4.6:1) at every size.
         */
        accent: 'bg-orbit text-navy hover:bg-celestial',
        /**
         * On the universe every action needs a visible surface: an ink fill and a hairline
         * border (≥ 3:1), so it never floats on bright halftone (docs/design/legibility.md).
         */
        secondary:
          'border border-hairline bg-surface text-cream hover:border-cream-muted hover:bg-surface-raised',
        /** The quieter of the two: same surface, muted label until hovered. */
        ghost:
          'border border-hairline bg-surface font-medium text-cream-muted hover:border-cream-muted hover:bg-surface-raised hover:text-cream',
      },
      size: {
        md: 'min-h-11 px-5 text-base',
        lg: 'min-h-14 px-7 text-lg',
        /** Square 44px hit target; give it an aria-label. */
        icon: 'size-11 p-0',
      },
    },
    compoundVariants: [
      /**
       * Icon-only ghost buttons (the story player's pause and close) stay bare: a glyph in the
       * chrome zone, which has no content under it. Labelled actions always get the surface.
       */
      { variant: 'ghost', size: 'icon', className: 'border-transparent bg-transparent' },
    ],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>

function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants, type ButtonProps }

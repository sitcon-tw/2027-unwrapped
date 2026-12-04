import { Field as FieldPrimitive } from '@base-ui/react/field'
import type { ComponentProps } from 'react'

import { cn } from './cn'
import { inputClasses } from './input'

/**
 * Multi-line box (pasting the SC42 string, writing a question). Wired into
 * the surrounding <Field> through Field.Control.
 */
function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <FieldPrimitive.Control
      render={
        <textarea
          data-slot="textarea"
          className={cn(inputClasses, 'min-h-32 resize-none py-3 leading-normal', className)}
          {...props}
        />
      }
    />
  )
}

export { Textarea }

import { useReducedMotionControl } from '@/app'
import { Field, FieldRow, Switch } from '@/ui'

import { ComponentGallery } from './components'
import { MotionDemo } from './motion-demo'
import { MotionTokens } from './motion-tokens'
import { ColorTokens, TypeTokens } from './tokens'

export function LabPage() {
  const { reduced, systemReduced, setOverride } = useReducedMotionControl()
  return (
    <main
      data-route="lab"
      className="mx-auto flex max-w-xl flex-col gap-12 pt-safe-8 px-safe-5 pb-safe-16"
    >
      <header className="flex flex-col gap-4">
        <p className="type-display text-xs text-cream-muted">SITCON 2027 · UNWRAPPED</p>
        <h1 className="text-4xl font-black">Design lab</h1>
        <Field>
          <FieldRow spread>
            <span>
              Reduced motion
              <span className="block text-sm text-cream-muted">
                System: {systemReduced ? 'reduce' : 'no preference'}
              </span>
            </span>
            <Switch
              checked={reduced}
              onCheckedChange={(checked) => setOverride(checked === systemReduced ? null : checked)}
            />
          </FieldRow>
        </Field>
      </header>
      <ColorTokens />
      <TypeTokens />
      <MotionTokens />
      <MotionDemo />
      <ComponentGallery />
    </main>
  )
}

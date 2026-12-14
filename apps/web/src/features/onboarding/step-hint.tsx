import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { ActivationStepId } from '@calibra-facil/client-runtime'

import { Button } from '@calibra-facil/ui/button'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { ACTIVATION_STEPS, type ActivationStep } from './steps'
import { pointAt } from './tour'

export function OnboardingStepHint({
  step,
  expected,
}: {
  step?: ActivationStepId
  expected: ActivationStepId
}) {
  if (step !== expected) return null

  const definition = ACTIVATION_STEPS.find(
    (candidate) => candidate.id === expected,
  )
  if (!definition) return null

  return <StepHint definition={definition} />
}

function StepHint({ definition }: { definition: ActivationStep }) {
  const { pointer } = definition
  const show = pointer
    ? () =>
        pointAt({
          target: pointer.target,
          title: i18n._(definition.label),
          description: i18n._(pointer.description),
        })
    : undefined

  useMountEffect(() => show?.())

  return (
    <div
      className={cn(
        'flex items-start justify-between gap-3 rounded-xl border px-4 py-3',
        STATUS_TONE.info.alert,
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium">{i18n._(definition.label)}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {i18n._(definition.help)}
        </p>
      </div>
      {show ? (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => {
            show()
          }}
        >
          {t`Mostrar onde`}
        </Button>
      ) : null}
    </div>
  )
}

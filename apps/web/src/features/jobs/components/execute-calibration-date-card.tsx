import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Input } from '@calibra-facil/ui/input'
import { DateInput } from '@/components/ui/date-input'
import { ExecuteSection } from './execute-section'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Textarea } from '@calibra-facil/ui/textarea'
import { parseExecutionPerformedAt } from '@/features/jobs/forms'
import {
  formatDateForInput,
  PERFORMED_AT_PRESETS,
} from '../execute-page-helpers'

export function ExecuteCalibrationDateCard({
  performedAt,
  requiresBackdateReason,
  backdateDays,
  backdateReason,
  methodDeviations,
  isEditable,
  onPerformedAtChange,
  onBackdateReasonChange,
  onMethodDeviationsChange,
  step,
  complete,
  part = 'all',
}: {
  part?: 'all' | 'date' | 'deviations'
  step?: number
  complete?: boolean
  performedAt: string
  requiresBackdateReason: boolean
  backdateDays: ReturnType<typeof parseExecutionPerformedAt>['backdateDays']
  backdateReason: string
  methodDeviations: string
  isEditable: boolean
  onPerformedAtChange: (performedAt: string) => void
  onBackdateReasonChange: (reason: string) => void
  onMethodDeviationsChange: (deviations: string) => void
}) {
  const performedDate = performedAt ? new Date(`${performedAt}T00:00:00`) : null

  return (
    <ExecuteSection
      step={step}
      complete={complete}
      title={
        part === 'deviations'
          ? t`Desvios em relação ao método`
          : t`Data da calibração`
      }
      description={
        part === 'deviations'
          ? t`Impresso no certificado. Deixe em branco se a calibração seguiu o método sem alterações.`
          : t`O dia em que as leituras foram feitas, como sai no certificado.`
      }
    >
      {part === 'deviations' ? null : (
        <Field>
          <FieldLabel>
            <Trans>Data realizada</Trans>
          </FieldLabel>
          <DateInput
            value={
              performedDate && !Number.isNaN(performedDate.getTime())
                ? performedDate
                : undefined
            }
            disabled={!isEditable}
            onChange={(date) =>
              onPerformedAtChange(date ? formatDateForInput(date) : '')
            }
            max={formatDateForInput(new Date())}
            presets={PERFORMED_AT_PRESETS}
            calendarProps={{ disabled: { after: new Date() } }}
          />
        </Field>
      )}
      {part !== 'deviations' && requiresBackdateReason && (
        <Field>
          <FieldLabel>
            {plural(backdateDays, {
              0: 'Motivo do registro retroativo (0 dias)',
              one: 'Motivo do registro retroativo (# dia)',
              other: 'Motivo do registro retroativo (# dias)',
            })}
          </FieldLabel>
          <Input
            type="text"
            value={backdateReason}
            disabled={!isEditable}
            onChange={(e) => onBackdateReasonChange(e.target.value)}
            placeholder={t`Descreva o motivo do lançamento retroativo`}
          />
        </Field>
      )}
      {part === 'date' ? null : (
        <Field>
          <FieldLabel className={part === 'deviations' ? 'sr-only' : undefined}>
            <Trans>Desvios em relação ao método</Trans>
          </FieldLabel>
          <Textarea
            value={methodDeviations}
            disabled={!isEditable}
            rows={2}
            maxLength={2000}
            onChange={(e) => onMethodDeviationsChange(e.target.value)}
            placeholder={t`Adições, desvios ou exclusões em relação ao método, se houver`}
          />
          {part === 'deviations' ? null : (
            <FieldDescription>
              <Trans>
                Impresso no certificado. Deixe em branco se a calibração seguiu
                o método sem alterações.
              </Trans>
            </FieldDescription>
          )}
        </Field>
      )}
    </ExecuteSection>
  )
}

import { DropletIcon, TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { GaugeIcon, ThermometerIcon } from '@phosphor-icons/react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { DecimalInput } from '@/components/decimal-input'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { ExecuteSection } from './execute-section'
import {
  buildEnvironmentWarnings,
  type EffectiveLimits,
} from '@/features/jobs/execution'
import { type ExecutionFormValues } from '@/features/jobs/execution-draft'
import type { Dispatch, SetStateAction } from 'react'
import { formatNumber } from '@calibra-facil/shared/format'
import { numberExamplePlaceholder } from '@/lib/number-input'

function limitText(value: number | null): string {
  return formatNumber(value, { maxDecimals: 6, grouping: false, empty: '' })
}

/** The method's limits as the placeholder ("20–25", "20,5–23,5" in pt-BR). */
function limitsPlaceholder(min: number | null, max: number | null): string {
  return `${limitText(min)}–${limitText(max)}`
}

export function ExecuteEnvironmentCard({
  open,
  onOpenChange,
  step,
  complete,
  envWarnings,
  envLimits,
  environment,
  setEnvironment,
  isEditable,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  step?: number
  complete?: boolean
  envWarnings: ReturnType<typeof buildEnvironmentWarnings>
  envLimits: EffectiveLimits | null
  environment: ExecutionFormValues['environment']
  setEnvironment: Dispatch<SetStateAction<ExecutionFormValues['environment']>>
  isEditable: boolean
}) {
  return (
    <ExecuteSection
      step={step}
      complete={complete}
      open={open}
      onOpenChange={onOpenChange}
      title={t`Condições ambientais`}
      status={
        envWarnings.length > 0 ? (
          <Badge variant="warning">
            <Trans>Fora dos limites</Trans>
          </Badge>
        ) : null
      }
      description={t`Temperatura, umidade e pressão do ambiente durante as leituras.`}
    >
      {envWarnings.length > 0 && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>
            <Trans>Ambiente fora dos limites do método</Trans>
          </AlertTitle>
          <AlertDescription>
            <ul className="flex flex-col gap-0.5">
              {envWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <p>
              <Trans>A aprovação vai exigir uma justificativa.</Trans>
            </p>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel className="flex items-center gap-1.5">
            <ThermometerIcon size={14} className="text-muted-foreground" />
            <Trans>Temperatura</Trans>
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.temperatureMin != null
                  ? limitsPlaceholder(
                      envLimits.temperatureMin,
                      envLimits.temperatureMax,
                    )
                  : numberExamplePlaceholder(23, 1, 'Ex:')
              }
              value={environment.temperature ?? null}
              onValueChange={(next) =>
                setEnvironment((prev) => ({
                  ...prev,
                  temperature: next,
                }))
              }
              disabled={!isEditable}
              className="rounded-r-none"
            />
            <span className="inline-flex items-center px-3 text-sm text-muted-foreground bg-muted border border-l-0 border-input rounded-r-md">
              °C
            </span>
          </div>
        </Field>
        <Field>
          <FieldLabel className="flex items-center gap-1.5">
            <DropletIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <Trans>Umidade</Trans>
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.humidityMin != null
                  ? limitsPlaceholder(
                      envLimits.humidityMin,
                      envLimits.humidityMax,
                    )
                  : numberExamplePlaceholder(50, 1, 'Ex:')
              }
              value={environment.humidity ?? null}
              onValueChange={(next) =>
                setEnvironment((prev) => ({
                  ...prev,
                  humidity: next,
                }))
              }
              disabled={!isEditable}
              className="rounded-r-none"
            />
            <span className="inline-flex items-center px-3 text-sm text-muted-foreground bg-muted border border-l-0 border-input rounded-r-md">
              {/* oxlint-disable-next-line calibra/no-unlocalized-strings -- unit symbol, same in every language */}
              %RH
            </span>
          </div>
        </Field>
        <Field>
          <FieldLabel className="flex items-center gap-1.5">
            <GaugeIcon size={14} className="text-muted-foreground" />
            <Trans>Pressão</Trans>
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.pressureMin != null
                  ? limitsPlaceholder(
                      envLimits.pressureMin,
                      envLimits.pressureMax,
                    )
                  : numberExamplePlaceholder(1013, 1, 'Ex:')
              }
              value={environment.pressure ?? null}
              onValueChange={(next) =>
                setEnvironment((prev) => ({
                  ...prev,
                  pressure: next,
                }))
              }
              disabled={!isEditable}
              className="rounded-r-none"
            />
            <span className="inline-flex items-center px-3 text-sm text-muted-foreground bg-muted border border-l-0 border-input rounded-r-md">
              hPa
            </span>
          </div>
        </Field>
      </div>
    </ExecuteSection>
  )
}

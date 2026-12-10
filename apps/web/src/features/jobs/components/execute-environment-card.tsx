import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, DropletIcon } from '@hugeicons/core-free-icons'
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
      title="Condições ambientais"
      status={
        envWarnings.length > 0 ? (
          <Badge variant="warning">Fora dos limites</Badge>
        ) : null
      }
      description="Temperatura, umidade e pressão do ambiente durante as leituras."
    >
      {envWarnings.length > 0 && (
        <Alert variant="warning">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Ambiente fora dos limites do método</AlertTitle>
          <AlertDescription>
            <ul className="flex flex-col gap-0.5">
              {envWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <p>A aprovação vai exigir uma justificativa.</p>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel className="flex items-center gap-1.5">
            <ThermometerIcon size={14} className="text-muted-foreground" />
            Temperatura
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.temperatureMin != null
                  ? `${envLimits.temperatureMin}–${envLimits.temperatureMax}`
                  : 'Ex: 23,0'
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
            <HugeiconsIcon
              icon={DropletIcon}
              className="h-3.5 w-3.5 text-muted-foreground"
            />
            Umidade
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.humidityMin != null
                  ? `${envLimits.humidityMin}–${envLimits.humidityMax}`
                  : 'Ex: 50,0'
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
              %RH
            </span>
          </div>
        </Field>
        <Field>
          <FieldLabel className="flex items-center gap-1.5">
            <GaugeIcon size={14} className="text-muted-foreground" />
            Pressão
          </FieldLabel>
          <div className="flex">
            <DecimalInput
              placeholder={
                envLimits?.pressureMin != null
                  ? `${envLimits.pressureMin}–${envLimits.pressureMax}`
                  : 'Ex: 1013,0'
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

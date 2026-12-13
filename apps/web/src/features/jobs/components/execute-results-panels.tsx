import { useState } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CircleCheckIcon, ClockIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@calibra-facil/ui/badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { ExecuteSection } from './execute-section'
import type {
  MethodFormula,
  ValidationResult,
} from '@/features/methods/runtime/types'
import {
  buildExecutionFormulaContext,
  getDisplayedFormulaResults,
  getOfficialCompiledExecution,
  isAwaitingInputResult,
  previewFormulaErrorMessage,
  type ExecutionResultsSource,
} from '@/features/jobs/execution'
import { formatContextValue } from '../execute-page-helpers'
import type { useAssetUnitConversion } from '../use-asset-unit-conversion'

const FINGERPRINT_LABELS = [
  [msg`Método`, 'methodFingerprint'],
  [msg`Entradas`, 'inputFingerprint'],
  [msg`Cálculo`, 'calculationFingerprint'],
  [msg`Resultado`, 'resultFingerprint'],
  [msg`Versão do motor`, 'engineVersion'],
  [msg`Opções do motor`, 'engineOptionsFingerprint'],
] as const

/**
 * The fingerprints that pin the persisted calculation (method, inputs,
 * result, engine). They matter to an audit, not to the technician filling the
 * worksheet, so they sit closed at the end of the side column.
 */
export function ExecuteOfficialExecutionCard({
  officialExecution,
  officialDiagnosticCount,
}: {
  officialExecution: NonNullable<
    ReturnType<typeof getOfficialCompiledExecution>
  >
  officialDiagnosticCount: number
}) {
  const [open, setOpen] = useState(false)
  return (
    <ExecuteSection
      open={open}
      onOpenChange={setOpen}
      title={t`Rastreabilidade do cálculo`}
      status={
        officialDiagnosticCount > 0 ? (
          <Badge variant="outline">
            {plural(officialDiagnosticCount, {
              0: '0 diagnósticos',
              one: '# diagnóstico',
              other: '# diagnósticos',
            })}
          </Badge>
        ) : null
      }
      description={t`Impressões digitais do método, das entradas e do resultado salvos, para a auditoria do cálculo.`}
      contentClassName="gap-2 text-xs"
    >
      {FINGERPRINT_LABELS.map(([label, key]) => (
        <div
          key={key}
          className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 rounded-md bg-muted/48 px-2 py-1.5"
        >
          <span className="font-medium text-muted-foreground">
            {i18n._(label)}
          </span>
          <span className="min-w-0 overflow-hidden font-mono [overflow-wrap:anywhere]">
            {officialExecution[key] || '-'}
          </span>
        </div>
      ))}
    </ExecuteSection>
  )
}

/**
 * A per-point result ("[200,002; 500,014; ...]") as one row per point,
 * instead of a bracketed vector the technician has to count through.
 */
function perPointValues(displayValue: string): string[] | null {
  const trimmed = displayValue.trim()
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null
  const values = trimmed
    .slice(1, -1)
    .split(';')
    .map((value) => value.trim())
    .filter(Boolean)
  return values.length > 1 ? values : null
}

function FormulaResultValue({
  displayValue,
  unit,
}: {
  displayValue: string
  unit: string | null | undefined
}) {
  const points = perPointValues(displayValue)
  if (!points) {
    return (
      <span className="block max-w-full overflow-hidden rounded-lg bg-background/80 px-2 py-1 font-mono text-sm leading-relaxed tabular-nums [overflow-wrap:anywhere]">
        {displayValue}
        {unit ? (
          <span className="ml-1 text-xs text-muted-foreground">{unit}</span>
        ) : null}
      </span>
    )
  }
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 rounded-lg bg-background/80 px-2 py-1.5 text-sm">
      {points.map((value, index) => (
        <div key={index} className="contents">
          <dt className="font-mono text-xs leading-6 text-muted-foreground">
            {pointLabel(index + 1)}
          </dt>
          <dd className="text-right font-mono leading-6 tabular-nums">
            {value}
            {unit ? (
              <span className="ml-1 text-xs text-muted-foreground">{unit}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** What the results badge says about where the numbers come from. */
const RESULTS_SOURCE_LABEL: Record<ExecutionResultsSource, MessageDescriptor> =
  {
    official: msg`Oficial`,
    unsaved_preview: msg`Prévia (não salva)`,
    preview: msg`Prévia local`,
  }

function pointLabel(point: number) {
  return t`Ponto ${point}`
}

export function ExecuteResultsCard({
  open,
  onOpenChange,
  activeCalculationFormulas,
  resultsSource,
  displayedFormulaResults,
  displayUnitFor,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeCalculationFormulas: MethodFormula[]
  resultsSource: ExecutionResultsSource
  displayedFormulaResults: ReturnType<typeof getDisplayedFormulaResults>
  displayUnitFor: ReturnType<typeof useAssetUnitConversion>['displayUnitFor']
}) {
  const awaitingCount = activeCalculationFormulas.filter((formula) => {
    const result = displayedFormulaResults[formula.outputKey]
    return result ? isAwaitingInputResult(result) : false
  }).length
  return (
    <ExecuteSection
      open={open}
      onOpenChange={onOpenChange}
      title={t`Resultados`}
      status={
        <>
          <span className="text-muted-foreground text-sm tabular-nums">
            {activeCalculationFormulas.length}
          </span>
          <Badge
            variant={resultsSource === 'official' ? 'secondary' : 'outline'}
          >
            {i18n._(RESULTS_SOURCE_LABEL[resultsSource])}
          </Badge>
        </>
      }
      description={
        awaitingCount > 0
          ? t`${awaitingCount} aguardando leituras; os valores aparecem conforme você preenche.`
          : t`Calculados a partir das leituras e dos padrões selecionados.`
      }
      contentClassName="max-h-[560px] gap-2 overflow-auto"
    >
      {activeCalculationFormulas.map((formula) => {
        const result = displayedFormulaResults[formula.outputKey]
        const awaiting = result ? isAwaitingInputResult(result) : false
        const failed = Boolean(result?.error) && !awaiting
        return (
          <div
            key={formula.outputKey}
            className={cn(
              'rounded-lg border px-3 py-2.5',
              failed ? STATUS_TONE.critical.alert : 'bg-muted/32',
            )}
          >
            <div className="grid min-w-0 gap-1.5">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <span className="min-w-0 text-pretty text-sm font-medium leading-snug">
                  {formula.label || formula.outputKey}
                </span>
                {failed ? (
                  <Badge variant="error">
                    <Trans>Erro</Trans>
                  </Badge>
                ) : null}
              </div>
              {awaiting ? (
                <p className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
                  <ClockIcon aria-hidden className="size-3.5" />
                  <Trans>Aguardando leituras</Trans>
                </p>
              ) : result?.error ? (
                <p
                  className={cn(
                    'text-pretty text-xs',
                    STATUS_TONE.critical.text,
                  )}
                >
                  {previewFormulaErrorMessage(result)}
                </p>
              ) : result?.value !== undefined ? (
                <FormulaResultValue
                  displayValue={String(result.displayValue)}
                  unit={displayUnitFor(formula.unit)}
                />
              ) : (
                <span className="text-sm text-muted-foreground">-</span>
              )}
            </div>
          </div>
        )
      })}
    </ExecuteSection>
  )
}

export function ExecuteValidationsCard({
  open,
  onOpenChange,
  validationResults,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  validationResults: ValidationResult[]
}) {
  return (
    <ExecuteSection
      open={open}
      onOpenChange={onOpenChange}
      title={t`Critérios de aceitação`}
      status={
        <span className="text-muted-foreground text-sm tabular-nums">
          {validationResults.length}
        </span>
      }
      description={
        validationResults.length === 0
          ? t`O método não define critérios de aceitação.`
          : undefined
      }
      contentClassName="gap-2"
    >
      {validationResults.map((result, idx) => (
        <div
          key={idx}
          className={cn(
            'rounded-lg border px-3 py-2.5',
            STATUS_TONE[
              result.error
                ? 'warning'
                : result.passed
                  ? 'ok'
                  : result.severity === 'error'
                    ? 'critical'
                    : 'warning'
            ].alert,
          )}
        >
          <div className="flex items-center gap-2">
            {result.error ? (
              <Badge variant="outline">
                <Trans>Erro</Trans>
              </Badge>
            ) : result.passed ? (
              <CircleCheckIcon
                className={cn('size-4 shrink-0', STATUS_TONE.ok.icon)}
              />
            ) : (
              <TriangleAlertIcon
                className={cn(
                  'size-4 shrink-0',
                  STATUS_TONE[
                    result.severity === 'error' ? 'critical' : 'warning'
                  ].icon,
                )}
              />
            )}
            <span className="text-pretty text-sm">{result.message}</span>
          </div>
        </div>
      ))}
    </ExecuteSection>
  )
}

export function ExecuteCalculationContextCard({
  open,
  onOpenChange,
  context,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  context: ReturnType<typeof buildExecutionFormulaContext>
}) {
  return (
    <ExecuteSection
      open={open}
      onOpenChange={onOpenChange}
      title={t`Contexto de cálculo`}
      status={
        <span className="text-muted-foreground text-sm tabular-nums">
          {plural(
            { count: Object.keys(context).length },
            {
              0: '0 variáveis',
              one: '# variável',
              other: '# variáveis',
            },
          )}
        </span>
      }
      description={t`Variáveis e valores que entram nos cálculos do método.`}
    >
      {Object.keys(context).length > 0 ? (
        <div className="max-h-72 overflow-auto rounded-lg border">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-3 border-b bg-muted/40 px-3 py-2 font-medium text-muted-foreground text-xs">
            <span>
              <Trans>Variável</Trans>
            </span>
            <span>{t({ message: 'Valor', context: 'measured value' })}</span>
          </div>
          <div className="divide-y">
            {Object.entries(context).map(([key, value]) => (
              <div
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-3 px-3 py-2 text-xs"
              >
                <span
                  className="truncate font-mono text-muted-foreground"
                  title={key}
                >
                  {key}
                </span>
                <span className="min-w-0 font-mono tabular-nums [overflow-wrap:anywhere]">
                  {formatContextValue(value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          <Trans>Nenhuma variável de contexto disponível ainda.</Trans>
        </p>
      )}
    </ExecuteSection>
  )
}

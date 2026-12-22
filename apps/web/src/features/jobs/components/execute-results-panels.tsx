import { useState } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CircleCheckIcon, ClockIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@calibra-facil/ui/badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { ExecuteSection } from './execute-section'
import type { CompiledMethodExecutionResult } from '@calibra-facil/method-definition'
import type { MathEngineIdentity } from '@calibra-facil/math-engine'
import type {
  FormulaResult,
  MethodFormula,
  ValidationResult,
} from '@/features/methods/runtime/types'
import {
  isModelDiagnostic,
  modelDiagnosticText,
} from '@/features/methods/runtime/engine-messages'
import {
  isAwaitingDiagnostic,
  methodDiagnosticText,
} from '@/features/methods/runtime/method-diagnostic-messages'
import {
  getDisplayedFormulaResults,
  getOfficialCompiledExecution,
  isAwaitingInputResult,
  modelKeyOf,
  previewFormulaErrorMessage,
  type ExecutionResultsSource,
} from '@/features/jobs/execution'
import type { useAssetUnitConversion } from '../use-asset-unit-conversion'
import {
  variableDisplayName,
  type MethodVariableGlossary,
} from '@/features/methods/variable-glossary'
import { glossaryNames } from '@/features/methods/runtime/method-names'

const FINGERPRINT_LABELS = [
  [msg`Método`, 'methodFingerprint'],
  [msg`Entradas`, 'inputFingerprint'],
  [msg`Resultado`, 'resultFingerprint'],
  [msg`Versão do motor`, 'engineVersion'],
  [msg`Contrato do motor`, 'contractVersion'],
  [msg`Módulo do motor (SHA-256)`, 'moduleSha256'],
] as const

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
  const recordedCalls = officialExecution.calls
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
      {recordedCalls !== undefined ? (
        <p className="px-2 text-muted-foreground">
          {plural(recordedCalls, {
            0: 'Nenhuma chamada ao motor registrada.',
            one: '# chamada ao motor registrada, recalculável a partir das impressões digitais.',
            other:
              '# chamadas ao motor registradas, recalculáveis a partir das impressões digitais.',
          })}
        </p>
      ) : null}
    </ExecuteSection>
  )
}

function FormulaResultValue({
  result,
  unit,
}: {
  result: FormulaResult
  unit: string | null | undefined
}) {
  const points =
    result.displayValues && result.displayValues.length > 1
      ? result.displayValues
      : null
  const [onlyPoint] =
    result.displayValues?.length === 1 ? result.displayValues : []
  const displayValue = onlyPoint ?? result.displayValue ?? '-'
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

function ResultNotes({ rowNotes }: { rowNotes: FormulaResult['rowNotes'] }) {
  const lines = (rowNotes ?? []).flatMap((notes, row) =>
    notes.map((note) => ({
      key: `${row}:${note}`,
      text:
        (rowNotes?.length ?? 0) > 1 ? `${pointLabel(row + 1)}: ${note}` : note,
    })),
  )
  if (lines.length === 0) return null
  return (
    <ul className="grid gap-1">
      {lines.map((line) => (
        <li
          key={line.key}
          className={cn(
            'rounded-md border px-2 py-1 text-pretty text-xs',
            STATUS_TONE.info.alert,
          )}
        >
          {line.text}
        </li>
      ))}
    </ul>
  )
}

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
  compiledMethodMissing = false,
  calculating = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeCalculationFormulas: MethodFormula[]
  resultsSource: ExecutionResultsSource
  displayedFormulaResults: ReturnType<typeof getDisplayedFormulaResults>
  displayUnitFor: ReturnType<typeof useAssetUnitConversion>['displayUnitFor']
  compiledMethodMissing?: boolean
  calculating?: boolean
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
        compiledMethodMissing
          ? t`Este serviço não tem um método compilado: os resultados não podem ser calculados. Publique o método e reabra a execução.`
          : awaitingCount > 0
            ? t`${awaitingCount} aguardando leituras; os valores aparecem conforme você preenche.`
            : t`Calculados a partir das leituras e dos padrões selecionados.`
      }
      contentClassName="max-h-[560px] gap-2 overflow-auto"
    >
      {calculating ? (
        <p role="status" className="sr-only">
          <Trans>Recalculando…</Trans>
        </p>
      ) : null}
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
                <>
                  <FormulaResultValue
                    result={result}
                    unit={displayUnitFor(formula.unit)}
                  />
                  <ResultNotes rowNotes={result.rowNotes} />
                </>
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
      {validationResults.map((result) => (
        <div
          key={result.key}
          className={cn(
            'rounded-lg border px-3 py-2.5',
            STATUS_TONE[
              result.error || result.awaiting
                ? result.awaiting
                  ? 'neutral'
                  : 'warning'
                : result.passed
                  ? 'ok'
                  : result.severity === 'error'
                    ? 'critical'
                    : 'warning'
            ].alert,
          )}
        >
          <div className="flex items-center gap-2">
            {result.awaiting ? (
              <ClockIcon aria-hidden className="size-4 shrink-0" />
            ) : result.error ? (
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
          {result.error ? (
            <p className="mt-1 text-pretty text-muted-foreground text-xs">
              {result.error}
            </p>
          ) : null}
        </div>
      ))}
    </ExecuteSection>
  )
}

type DetailLine = { key: string; text: string; tone: 'warning' | 'info' }

function modelDiagnosticLines(
  execution: CompiledMethodExecutionResult,
  formulas: ReadonlyArray<MethodFormula>,
  glossary: MethodVariableGlossary,
): DetailLine[] {
  const labelOf = (key: string) =>
    formulas.find(
      (formula) => formula.outputKey === key && modelKeyOf(formula) === key,
    )?.label ?? variableDisplayName(key, glossary)
  return execution.measurementModelResults.flatMap((model) => {
    const results = Array.isArray(model.result) ? model.result : [model.result]
    const modelLabel = labelOf(model.key)
    return results.flatMap((result, row) =>
      result.diagnostics.filter(isModelDiagnostic).map((diagnostic, index) => {
        const point = row + 1
        const where =
          results.length > 1 ? t`${modelLabel}, ponto ${point}` : modelLabel
        const text = modelDiagnosticText(diagnostic)
        return {
          key: `${model.key}:${row}:${index}`,
          text: `${where}: ${text}`,
          tone: diagnostic.severity === 'warning' ? 'warning' : 'info',
        }
      }),
    )
  })
}

function methodLines(
  execution: CompiledMethodExecutionResult,
  glossary: MethodVariableGlossary,
): DetailLine[] {
  return execution.diagnostics
    .filter(
      (diagnostic) =>
        !isAwaitingDiagnostic(diagnostic) &&
        !/^(formulas|acceptanceCriteria)\./.test(diagnostic.path ?? ''),
    )
    .map((diagnostic, index) => ({
      key: `method:${index}`,
      text: methodDiagnosticText(
        diagnostic,
        'operator',
        glossaryNames(glossary),
      ),
      tone: diagnostic.severity === 'error' ? 'warning' : 'info',
    }))
}

export function ExecuteCalculationDetailsCard({
  open,
  onOpenChange,
  execution,
  formulas,
  identity,
  glossary,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  execution: CompiledMethodExecutionResult | null
  formulas: ReadonlyArray<MethodFormula>
  identity: MathEngineIdentity
  glossary: MethodVariableGlossary
}) {
  const lines = execution
    ? [
        ...methodLines(execution, glossary),
        ...modelDiagnosticLines(execution, formulas, glossary),
      ]
    : []
  const observationCount = lines.length
  const version = identity.engineVersion
  const contract = identity.contractVersion
  const calls = execution?.calls.length ?? 0
  return (
    <ExecuteSection
      open={open}
      onOpenChange={onOpenChange}
      title={t`Detalhes do cálculo`}
      status={
        lines.length > 0 ? (
          <Badge variant="outline">
            {plural(observationCount, {
              0: '0 observações',
              one: '# observação',
              other: '# observações',
            })}
          </Badge>
        ) : null
      }
      description={t`Motor ${version} (contrato ${contract}). Observações do motor sobre a propagação da incerteza e sobre os dados.`}
      contentClassName="gap-2 text-xs"
    >
      <p className="text-muted-foreground">
        {plural(calls, {
          0: 'Nenhuma chamada ao motor nesta prévia.',
          one: '# chamada ao motor nesta prévia.',
          other: '# chamadas ao motor nesta prévia.',
        })}
      </p>
      {lines.length > 0 ? (
        <ul className="grid gap-1.5">
          {lines.map((line) => (
            <li
              key={line.key}
              className={cn(
                'rounded-md border px-2 py-1.5 text-pretty',
                STATUS_TONE[line.tone].alert,
              )}
            >
              {line.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          <Trans>Nenhuma observação do motor.</Trans>
        </p>
      )}
    </ExecuteSection>
  )
}

import { useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { DecisionPill, Readout } from '@calibra-facil/ui/readout'
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPopup,
  SheetTitle,
} from '@calibra-facil/ui/sheet'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { cn } from '@calibra-facil/ui/utils'

import type { ValidationResult } from '@/features/methods/runtime/types'
import type { BenchPointReadout } from './bench-model'

export type BenchStandardInUse = {
  id: number
  name: string
  certificateNumber: string
  /**
   * "YYYY-MM-DD" (or an instant) the certificate is valid through; null when
   * neither the standards list nor the job's snapshot says.
   */
  validThrough: string | null
  /** The submit would refuse it (expired on the calibration date, inactive). */
  problem: string | null
}

function previewNote() {
  return t`Prévia: o resultado oficial é recalculado no envio.`
}

function RailSection({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        'flex flex-col gap-2.5 border-t pt-5 first:border-t-0 first:pt-0',
        className,
      )}
    >
      <h2 className="text-label text-muted-foreground">{title}</h2>
      {children}
    </section>
  )
}

/** The note on why the preview is not definite, then the rule it applies. */
function decisionRuleText({
  note,
  rule,
}: {
  note: string | undefined
  rule: string | undefined
}): ReactNode {
  if (!note && !rule) return undefined
  return (
    <span className="flex flex-col gap-1">
      {note ? <span>{note}</span> : null}
      {rule ? <span>{rule}</span> : null}
    </span>
  )
}

function criterionStatus(result: ValidationResult): {
  tone: SignalTone
  label: string
} {
  if (result.error) return { tone: 'warning', label: t`Não avaliado` }
  if (result.passed === true) return { tone: 'ok', label: t`Atendido` }
  if (result.passed === false) {
    return result.severity === 'error'
      ? { tone: 'critical', label: t`Não atendido` }
      : { tone: 'warning', label: t`Aviso` }
  }
  return { tone: 'neutral', label: t`Aguardando` }
}

/** "Válido até …", led by "Não aceito no envio" when the submit refuses it. */
function standardValidityText(standard: BenchStandardInUse) {
  const validThrough = standard.validThrough
  if (validThrough) {
    const date = formatCalendarDate(validThrough)
    return standard.problem
      ? t`Não aceito no envio · válido até ${date}`
      : t`Válido até ${date}`
  }
  return standard.problem
    ? t`Não aceito no envio · validade não informada`
    : t`Validade não informada`
}

/**
 * The live result of the active point: its error with U and k, the
 * conformity preview (text and tone, never colour alone) and the uncertainty
 * budget behind it. Engine output only, as computed on the bench.
 */
function PointResult({
  readout,
  pointCount,
  decisionRule,
}: {
  readout: BenchPointReadout | null
  pointCount: number
  decisionRule: string | null
}) {
  const [budgetOpen, setBudgetOpen] = useState(false)
  if (!readout) {
    return (
      <p className="text-muted-foreground text-sm">
        <Trans>
          Escolha uma linha de leituras para ver o resultado do ponto.
        </Trans>
      </p>
    )
  }
  const title = readout.title
  const label = t`${title} · prévia`
  const decision = readout.decision
    ? {
        tone: readout.decision.tone,
        label: readout.decision.label,
        detail: readout.decision.detail,
        rule: decisionRuleText({
          note: readout.decision.note,
          // Without a declared rule the decision's own note says so.
          rule: decisionRule ?? undefined,
        }),
      }
    : undefined
  return (
    <div className="flex flex-col gap-3">
      {readout.value ? (
        <Readout
          live
          label={label}
          value={readout.value.text}
          unit={readout.value.unit}
          uncertainty={
            readout.uncertainty
              ? {
                  value: readout.uncertainty.value,
                  unit: readout.uncertainty.unit,
                  k: readout.uncertainty.k,
                }
              : undefined
          }
          decision={decision}
          caption={readout.value.label}
        />
      ) : (
        // No main value for the point: the verdict still shows, never dropped.
        <div
          role="group"
          aria-label={label}
          aria-live="polite"
          aria-atomic
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-1">
            <p aria-hidden className="text-label text-muted-foreground">
              {label}
            </p>
            {decision ? null : (
              <p className="text-sm">
                {readout.waiting
                  ? t`Aguardando as leituras deste ponto.`
                  : t`O método não calcula um resultado por ponto.`}
              </p>
            )}
            {readout.uncertainty ? (
              <p className="text-muted-foreground text-sm tabular-nums">
                U = {readout.uncertainty.value}
                {readout.uncertainty.unit ? ` ${readout.uncertainty.unit}` : ''}
                {readout.uncertainty.k ? ` · k = ${readout.uncertainty.k}` : ''}
              </p>
            ) : null}
          </div>
          {decision ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <DecisionPill tone={decision.tone} label={decision.label} />
                {decision.detail ? (
                  <span className="font-mono text-muted-foreground text-xs tabular-nums">
                    {decision.detail}
                  </span>
                ) : null}
              </div>
              {decision.rule ? (
                <div className="text-muted-foreground text-xs leading-4">
                  {decision.rule}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
      {readout.value && !decision ? (
        <p className="text-muted-foreground text-xs">
          <Trans>
            O método não define a conformidade por ponto; os critérios de
            aceitação abaixo valem para a calibração.
          </Trans>
        </p>
      ) : null}
      <p className="text-muted-foreground text-xs">{previewNote()}</p>
      <p className="text-muted-foreground text-xs tabular-nums">
        {plural(pointCount, {
          0: '0 pontos nesta tabela',
          one: '# ponto nesta tabela',
          other: '# pontos nesta tabela',
        })}
      </p>
      {readout.budget.length > 0 ? (
        <>
          <button
            type="button"
            className="self-start rounded-sm text-link text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setBudgetOpen(true)}
          >
            <Trans>Ver orçamento de incerteza</Trans>
          </button>
          <Sheet open={budgetOpen} onOpenChange={setBudgetOpen}>
            <SheetPopup side="right">
              <SheetHeader>
                <SheetTitle>
                  <Trans>Orçamento de incerteza</Trans>
                </SheetTitle>
                <SheetDescription>
                  {t`${title} · prévia calculada na bancada`}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 overflow-y-auto px-6 pt-1 pb-6">
                <dl className="flex flex-col divide-y">
                  {readout.budget.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-baseline justify-between gap-4 py-2.5"
                    >
                      <dt className="text-sm">{row.label}</dt>
                      <dd className="shrink-0 font-mono text-sm tabular-nums">
                        {row.text}
                        {row.unit ? (
                          <span className="ms-1 font-sans text-muted-foreground text-xs">
                            {row.unit}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-muted-foreground text-xs">
                  {previewNote()}
                </p>
              </div>
            </SheetPopup>
          </Sheet>
        </>
      ) : null}
    </div>
  )
}

/**
 * The bench's right rail (a bottom sheet on phones): the active point's live
 * result, the method's acceptance criteria and decision rule, the standards
 * in use with their validity, and the recorded conditions.
 */
export function BenchResultRail({
  readout,
  pointCount,
  hasPoints,
  decisionRule,
  criteria,
  standards,
  environment,
}: {
  readout: BenchPointReadout | null
  pointCount: number
  /** The method has readings tables (a per-point result can exist). */
  hasPoints: boolean
  decisionRule: string | null
  criteria: ValidationResult[]
  standards: BenchStandardInUse[]
  environment: { summary: string | null; warnings: readonly string[] }
}) {
  // The rule already reads under the point's verdict.
  const ruleShownWithPoint = hasPoints && readout?.decision !== undefined
  return (
    <div className="flex flex-col gap-5">
      {hasPoints ? (
        <RailSection title={t`Resultado do ponto`}>
          <PointResult
            readout={readout}
            pointCount={pointCount}
            decisionRule={decisionRule}
          />
        </RailSection>
      ) : null}

      {criteria.length > 0 || (decisionRule && !ruleShownWithPoint) ? (
        <RailSection title={t`Regra de decisão e critérios`}>
          {decisionRule && !ruleShownWithPoint ? (
            <p className="text-pretty text-sm">{decisionRule}</p>
          ) : null}
          {criteria.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {criteria.map((criterion) => {
                const status = criterionStatus(criterion)
                return (
                  <li
                    key={`${criterion.leftExpression} ${criterion.operator} ${criterion.rightExpression} ${criterion.message}`}
                    className="flex items-start justify-between gap-3"
                  >
                    <span className="min-w-0 text-pretty text-sm">
                      {criterion.message}
                    </span>
                    <StatusBadge tone={status.tone} className="shrink-0">
                      {status.label}
                    </StatusBadge>
                  </li>
                )
              })}
            </ul>
          ) : null}
          {!hasPoints ? (
            <p className="text-muted-foreground text-xs">{previewNote()}</p>
          ) : null}
        </RailSection>
      ) : null}

      <RailSection title={t`Padrões em uso`}>
        {standards.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            <Trans>Nenhum padrão selecionado.</Trans>
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {standards.map((standard) => (
              <li key={standard.id} className="flex flex-col gap-0.5">
                <span className="font-medium text-sm">{standard.name}</span>
                {standard.certificateNumber ? (
                  <span className="font-mono text-muted-foreground text-xs tabular-nums">
                    {standard.certificateNumber}
                  </span>
                ) : null}
                <span
                  className={cn(
                    'text-xs',
                    standard.problem
                      ? cn('font-medium', STATUS_TONE.critical.text)
                      : 'text-muted-foreground',
                  )}
                >
                  {standardValidityText(standard)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </RailSection>

      <RailSection title={t`Condições ambientais`}>
        <p className="text-sm tabular-nums">
          {environment.summary ?? (
            <span className="text-muted-foreground">
              <Trans>Não registradas</Trans>
            </span>
          )}
        </p>
        {environment.warnings.map((warning) => (
          <p
            key={warning}
            className={cn('text-xs font-medium', STATUS_TONE.warning.text)}
          >
            {warning}
          </p>
        ))}
      </RailSection>
    </div>
  )
}

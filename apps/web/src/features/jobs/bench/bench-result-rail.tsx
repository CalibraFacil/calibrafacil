import { useState, type ReactNode } from 'react'
import { formatSharePercent } from '@calibra-facil/shared/decimal'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { DecisionPill, Readout } from '@calibra-facil/ui/readout'
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPopup,
  SheetTitle,
} from '@calibra-facil/ui/sheet'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { cn } from '@calibra-facil/ui/utils'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import type { ValidationResult } from '@/features/methods/runtime/types'
import type { BenchPointReadout } from './bench-model'

export type BenchStandardInUse = {
  id: number
  name: string
  certificateNumber: string
  validThrough: string | null
  problem: string | null
}

function shareText(share: string): string {
  const percent = formatSharePercent(share)
  if (percent === null) return ''
  return t`${percent} % de u_c²`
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

function degreesOfFreedomText(degrees: string) {
  if (degrees.startsWith('>')) {
    const bound = degrees.slice(1)
    return t`ν_eff > ${bound}`
  }
  return t`ν_eff = ${degrees}`
}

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
  const statedFingerprint = readout?.statedFingerprint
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
      {readout.uncertainty?.degreesOfFreedom ? (
        <p className="text-muted-foreground text-xs tabular-nums">
          {degreesOfFreedomText(readout.uncertainty.degreesOfFreedom)}
        </p>
      ) : null}
      {readout.notes.length > 0 ? (
        <ul
          className="flex flex-col gap-1"
          aria-label={t`Observações do motor`}
        >
          {readout.notes.map((note) => (
            <li
              key={note}
              className={cn(
                'rounded-md border px-2 py-1.5 text-pretty text-xs',
                STATUS_TONE.info.alert,
              )}
            >
              {note}
            </li>
          ))}
        </ul>
      ) : null}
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
                      <dt className="text-sm">
                        {row.label}
                        {row.evaluation || row.sensitivity ? (
                          <span className="block text-muted-foreground text-xs">
                            {[
                              row.evaluation,
                              row.sensitivity ? `c = ${row.sensitivity}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        ) : null}
                      </dt>
                      <dd className="shrink-0 font-mono text-sm tabular-nums">
                        {row.text}
                        {row.unit ? (
                          <span className="ms-1 font-sans text-muted-foreground text-xs">
                            {row.unit}
                          </span>
                        ) : null}
                        {row.share ? (
                          <span className="ms-2 font-sans text-muted-foreground text-xs">
                            {shareText(row.share)}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-muted-foreground text-xs">
                  {previewNote()}
                </p>
                {statedFingerprint ? (
                  <p className="mt-2 break-all text-muted-foreground text-xs">
                    {t`O resultado fica guardado também pelas suas influências, com a sensibilidade exata de cada uma, para que uma avaliação posterior o leia com as correlações dele. Impressão digital: ${statedFingerprint}`}
                  </p>
                ) : null}
              </div>
            </SheetPopup>
          </Sheet>
        </>
      ) : null}
    </div>
  )
}

export function BenchResultRail({
  readout,
  pointCount,
  hasPoints,
  decisionRule,
  criteria,
}: {
  readout: BenchPointReadout | null
  pointCount: number
  hasPoints: boolean
  decisionRule: string | null
  criteria: ValidationResult[]
}) {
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
                    key={criterion.key}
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
    </div>
  )
}

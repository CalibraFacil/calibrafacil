import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'

import { formatCalibrationValue } from '@calibra-facil/shared'
import { parseNumberInput } from '@calibra-facil/shared/number-input'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@calibra-facil/ui/accordion'
import {
  CalibrationMethodIcon,
  EnvironmentalConditionsIcon,
  MeasuringInstrumentIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { cn } from '@calibra-facil/ui/utils'

import {
  AlignedCell,
  copyWithAsciiMinus,
} from '@/components/record/decimal-align'
import { RecordSection } from '@/components/record/record-section'
import { RelationRow, RelationSection } from '@/components/record/relation-rows'
import type { JobVerdict } from '@/features/jobs/detail-model'
import type { PointResultsTable } from '../detail-model/point-results'
import { standardValidity } from '../detail-model/record-checks'
import type { JobDetailData } from '../job-detail-types'
import { VERDICT_PRESENTATION } from '../verdict-presentation'
import {
  renderReviewFieldValue,
  renderReviewResult,
  type JobReviewModel,
} from './review-render-helpers'
import { decisionRuleText, environmentReadings } from './verdict-evidence'

function largestUncertaintyRow(table: PointResultsTable | null) {
  if (!table) return null
  let best: { key: string; label: string; value: number } | null = null
  for (const row of table.rows) {
    const value = parseNumberInput(row.cells.uncertainty ?? '')
    if (value === null) continue
    if (!best || value > best.value) {
      best = { key: row.key, label: row.cells.point ?? '', value }
    }
  }
  return best
}

function largestUncertaintyPoint(table: PointResultsTable | null) {
  return largestUncertaintyRow(table)?.label ?? null
}

export function JobVerdictSummary({
  job,
  verdict,
  pointResults,
}: {
  job: Pick<JobDetailData, 'methodSnapshot' | 'results'>
  verdict: JobVerdict
  pointResults: PointResultsTable | null
}) {
  const presentation = VERDICT_PRESENTATION[verdict.level]
  const rule = decisionRuleText(job, verdict)
  const uncertainty = verdict.expandedUncertainty
  const at = largestUncertaintyPoint(pointResults)
  const coverage = verdict.coverageFactor

  return (
    <section
      aria-label={t`Veredito de conformidade`}
      className="flex min-w-0 max-w-prose flex-col items-start gap-2"
      data-slot="job-verdict"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge tone={presentation.tone}>{presentation.label}</StatusBadge>
        {verdict.level === 'incompleto' ? null : (
          <span className="text-muted-foreground text-sm">
            {rule ?? t`Aceitação simples`}
          </span>
        )}
      </div>
      <p className="text-pretty text-foreground text-sm leading-6">
        {verdictSentence(verdict.level, presentation.description, rule)}
        {uncertainty ? (
          <>
            {' '}
            <UncertaintySentence
              value={uncertainty}
              at={at}
              coverage={coverage}
            />
          </>
        ) : null}
      </p>
    </section>
  )
}

function UncertaintySentence({
  value,
  at,
  coverage,
}: {
  value: string
  at: string | null
  coverage: string | null
}) {
  const quantity = (
    <span className="whitespace-nowrap font-mono tabular-nums">{value}</span>
  )
  if (at && coverage) {
    return (
      <Trans>
        Maior incerteza expandida: {quantity} em {at}, {coverage}.
      </Trans>
    )
  }
  if (at) {
    return (
      <Trans>
        Maior incerteza expandida: {quantity} em {at}.
      </Trans>
    )
  }
  return <Trans>Maior incerteza expandida: {quantity}.</Trans>
}

function verdictSentence(
  level: JobVerdict['level'],
  description: string,
  rule: string | null,
): string {
  if (level === 'incompleto') return description
  if (level === 'nao_avaliado') {
    return t`O método não define tolerância nem critérios de aceitação. O certificado declara erro e incerteza, sem declaração de conformidade.`
  }
  return rule
    ? description
    : t`${description} O método não declara regra de decisão: vale a aceitação simples.`
}

export function JobPointResults({
  review,
  table,
  title = t`Resultados por ponto`,
  fallbackTitle = t`Leituras registradas`,
  description,
}: {
  review: JobReviewModel
  table: PointResultsTable | null
  title?: string
  fallbackTitle?: string
  description?: string
}) {
  const raw = <RawEvidence review={review} includeReadings={table !== null} />
  if (!table) {
    return (
      <RecordSection
        title={fallbackTitle}
        description={
          description ?? t`As tabelas do método, como foram capturadas.`
        }
      >
        {review.criticalReviewFields.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-5">
            {review.criticalReviewFields.map((field) => (
              <div key={field.key} className="flex min-w-0 flex-col gap-2">
                <h3 className="font-medium text-muted-foreground text-sm">
                  {field.label}
                </h3>
                {renderReviewFieldValue(field, review)}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            <Trans>Nenhuma leitura foi registrada ainda.</Trans>
          </p>
        )}
        {review.reviewHasResults ? raw : null}
      </RecordSection>
    )
  }

  const largest = table.rows.length > 1 ? largestUncertaintyRow(table) : null
  const count = table.rows.length
  return (
    <RecordSection
      title={
        <>
          {title}
          <span className="ms-2 font-normal text-muted-foreground text-sm tabular-nums">
            {count}
          </span>
        </>
      }
      description={description}
    >
      <TableFrame
        label={title}
        headerTint
        pinFirstColumn
        onCopy={copyWithAsciiMinus}
      >
        <TableHeader>
          <TableRow>
            {table.columns.map((column) => (
              <TableHead
                key={column.key}
                numeric={column.numeric}
                className="align-bottom"
              >
                <span className="flex flex-col">
                  {column.label}
                  {column.unit ? (
                    <span className="font-normal text-muted-foreground text-xs">
                      {column.unit}
                    </span>
                  ) : null}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.key}>
              {table.columns.map((column) =>
                column.key === 'decision' ? (
                  <TableCell key={column.key}>
                    {row.decision ? (
                      <StatusBadge tone={row.decision.tone}>
                        {row.decision.label}
                      </StatusBadge>
                    ) : null}
                  </TableCell>
                ) : (
                  <TableCell
                    key={column.key}
                    numeric={column.numeric}
                    className={cn(
                      column.key === 'point' ? 'font-medium' : 'font-mono',
                    )}
                  >
                    {column.key === 'uncertainty' &&
                    largest?.key === row.key ? (
                      <span className="inline-flex items-center gap-2">
                        <Badge
                          variant="secondary"
                          size="sm"
                          className="font-sans"
                        >
                          {t`maior U`}
                        </Badge>
                        <AlignedCell value={row.cells[column.key] ?? ''} />
                      </span>
                    ) : (
                      <AlignedCell value={row.cells[column.key] ?? ''} />
                    )}
                  </TableCell>
                ),
              )}
            </TableRow>
          ))}
        </TableBody>
      </TableFrame>
      {review.reviewHasData || review.reviewHasResults ? raw : null}
    </RecordSection>
  )
}

function RawEvidence({
  review,
  includeReadings,
}: {
  review: JobReviewModel
  includeReadings: boolean
}) {
  const formulas = review.orderedReviewFormulas
  const title = includeReadings
    ? t`Leituras brutas e orçamento de incerteza`
    : t`Resultados calculados e orçamento de incerteza`
  const detail = includeReadings
    ? plural(
        { count: formulas.length },
        {
          0: 'As tabelas do método como foram capturadas e 0 fórmulas, como o motor calculou',
          one: 'As tabelas do método como foram capturadas e # fórmula, como o motor calculou',
          other:
            'As tabelas do método como foram capturadas e # fórmulas, como o motor calculou',
        },
      )
    : plural(
        { count: formulas.length },
        {
          0: '0 fórmulas, como o motor calculou',
          one: '# fórmula, como o motor calculou',
          other: '# fórmulas, como o motor calculou',
        },
      )

  return (
    <Accordion>
      <AccordionItem value="raw-evidence" className="border-none">
        <AccordionTrigger className="min-h-9 justify-start gap-2 py-1.5 hover:no-underline [&>svg]:order-first [&>svg]:-rotate-90 [&[data-panel-open]>svg]:rotate-0">
          <span className="min-w-0 text-pretty text-start text-sm">
            <span className="font-medium text-foreground">{title}</span>
            <span className="font-normal text-muted-foreground">
              {' · '}
              {detail}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-4 text-foreground">
          <div className="flex min-w-0 flex-col gap-6">
            {includeReadings
              ? review.criticalReviewFields.map((field) => (
                  <div key={field.key} className="flex min-w-0 flex-col gap-2">
                    <h3 className="font-medium text-muted-foreground text-sm">
                      {field.label}
                    </h3>
                    {renderReviewFieldValue(field, review)}
                  </div>
                ))
              : null}
            {review.supportContextItems.length > 0 ? (
              <div className="flex min-w-0 flex-col gap-2">
                <h3 className="font-medium text-muted-foreground text-sm">
                  <Trans>Dados complementares</Trans>
                </h3>
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {review.supportContextItems.map((item) => (
                    <div key={item.key} className="min-w-0">
                      <dt className="text-muted-foreground text-xs">
                        {item.label}
                      </dt>
                      <dd className="whitespace-pre-wrap break-words text-sm">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {formulas.length > 0 ? (
              <div className="flex min-w-0 flex-col gap-2">
                <h3 className="font-medium text-muted-foreground text-sm">
                  <Trans>Resultados calculados</Trans>
                </h3>
                {review.reviewHasResults ? (
                  <ul className="divide-y">
                    {formulas.map((formula) => (
                      <li
                        key={formula.outputKey}
                        className="py-3 first:pt-0 last:pb-0"
                      >
                        {renderReviewResult(formula, review)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    <Trans>Nenhum resultado calculado foi armazenado.</Trans>
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

function Verified({ ok, label }: { ok: boolean; label: string }) {
  return ok ? (
    <CircleCheckIcon
      role="img"
      aria-label={label}
      className={cn('size-4', STATUS_TONE.ok.icon)}
    />
  ) : (
    <TriangleAlertIcon
      role="img"
      aria-label={label}
      className={cn('size-4', STATUS_TONE.warning.icon)}
    />
  )
}

export function JobTraceability({
  job,
  review,
  showCriteria = false,
}: {
  job: JobDetailData
  review: JobReviewModel
  showCriteria?: boolean
}) {
  const performed = job.performedAt ?? null
  const environment = environmentReadings(job)
  const withinLimits = job.environmentalSnapshot?.withinLimits
  const criteria = review.reviewValidations

  return (
    <RelationSection title={t`Rastreabilidade`}>
      {review.reviewStandards.length === 0 ? (
        <RelationRow
          icon={<ReferenceStandardIcon />}
          title={
            performed ? (
              <span className={STATUS_TONE.critical.text}>
                <Trans>Nenhum padrão vinculado</Trans>
              </span>
            ) : (
              t`Nenhum padrão vinculado ainda`
            )
          }
          meta={
            performed
              ? t`a calibração foi executada sem padrão e não tem rastreabilidade`
              : t`os padrões são vinculados na execução`
          }
        />
      ) : (
        review.reviewStandards.map((standard) => {
          const validity = standardValidity(standard, {
            performedAt: performed,
          })
          const certificateNumber = standard.certificateNumber
          return (
            <RelationRow
              key={standard.id}
              icon={<ReferenceStandardIcon />}
              title={
                <Link
                  to="/dashboard/standards/$id"
                  params={{
                    id:
                      job.standardPublicIds?.[String(standard.id)] ??
                      String(standard.id),
                  }}
                  className="hover:underline"
                >
                  {standard.name}
                </Link>
              }
              meta={
                <>
                  <span className="font-mono text-[0.8125rem] tabular-nums">
                    {certificateNumber}
                  </span>
                  {standard.uncertainty != null
                    ? ` · U = ${formatCalibrationValue(standard.uncertainty)}${standard.uncertaintyUnit ? ` ${standard.uncertaintyUnit}` : ''} (k = ${formatCalibrationValue(standard.coverageFactor)})`
                    : ''}
                  {' · '}
                  <span
                    className={
                      validity.tone === 'neutral'
                        ? undefined
                        : STATUS_TONE[validity.tone].text
                    }
                  >
                    {validity.label}
                  </span>
                </>
              }
              trailing={
                <Verified
                  ok={validity.valid && validity.tone !== 'warning'}
                  label={validity.label}
                />
              }
            />
          )
        })
      )}
      <RelationRow
        icon={<EnvironmentalConditionsIcon />}
        title={
          withinLimits === false ? (
            <span className={STATUS_TONE.warning.text}>
              <Trans>Ambiente fora dos limites</Trans>
            </span>
          ) : withinLimits === true && performed ? (
            t`Ambiente dentro dos limites`
          ) : environment ? (
            t`Ambiente registrado`
          ) : (
            t`Ambiente não registrado`
          )
        }
        meta={
          environment ?? t`as condições ambientais são registradas na execução`
        }
        trailing={
          withinLimits === true && performed ? (
            <Verified ok label={t`Ambiente dentro dos limites`} />
          ) : withinLimits === false ? (
            <Verified ok={false} label={t`Ambiente fora dos limites`} />
          ) : null
        }
      />
      {review.equipmentSpecItems.length > 0 ? (
        <RelationRow
          icon={<MeasuringInstrumentIcon />}
          title={t`Especificações do instrumento`}
          meta={review.equipmentSpecItems
            .map((item) => `${item.label}: ${item.value}`)
            .join(' · ')}
        />
      ) : null}
      {showCriteria && criteria.length > 0 ? (
        <RelationRow
          icon={<CalibrationMethodIcon />}
          title={t`Critérios de aceitação do método`}
          meta={criteria.map((criterion) => criterion.message).join(' · ')}
        />
      ) : null}
    </RelationSection>
  )
}

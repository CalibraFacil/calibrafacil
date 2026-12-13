import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { formatCalibrationValue } from '@calibra-facil/shared'
import { parseNumberInput } from '@calibra-facil/shared/number-input'
import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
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
import { Readout } from '@calibra-facil/ui/readout'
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
import {
  RecordItem,
  RecordItemList,
  RecordSection,
} from '@/components/record/record-section'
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

const LINK_CLASS = 'text-link hover:underline'

/** "±0,001786 g" → the value and its unit, as the readout draws them. */
function splitQuantity(text: string): { value: string; unit?: string } {
  const space = text.indexOf(' ')
  return space > 0
    ? { value: text.slice(0, space), unit: text.slice(space + 1) }
    : { value: text }
}

/** The point with the largest expanded uncertainty ("100 g"), when the table shows U. */
function largestUncertaintyPoint(table: PointResultsTable | null) {
  if (!table) return null
  let best: { label: string; value: number } | null = null
  for (const row of table.rows) {
    // The cell is the formatter's text in the UI's language ("0,0018").
    const value = parseNumberInput(row.cells.uncertainty ?? '')
    if (value === null) continue
    if (!best || value > best.value) {
      best = { label: row.cells.point ?? '', value }
    }
  }
  return best?.label ?? null
}

/**
 * The verdict as the first thing in the evidence (principle 9): the one
 * status badge of the verdict and one sentence on what it rests on (the
 * decision rule included), with the largest expanded uncertainty as the
 * page's one hero readout beside it. No tiles, no second list of the same
 * facts: the checks live in the decision card.
 */
export function JobVerdictSummary({
  job,
  verdict,
  pointResults,
}: {
  job: Pick<JobDetailData, 'methodSnapshot'>
  verdict: JobVerdict
  pointResults: PointResultsTable | null
}) {
  const presentation = VERDICT_PRESENTATION[verdict.level]
  const rule = decisionRuleText(job, verdict)
  const uncertainty = verdict.expandedUncertainty
    ? splitQuantity(verdict.expandedUncertainty)
    : null
  const at = largestUncertaintyPoint(pointResults)
  const caption = [
    at ? t`Maior incerteza expandida (${at})` : t`Maior incerteza expandida`,
    verdict.coverageFactor,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section
      aria-label={t`Veredito de conformidade`}
      className="@container min-w-0"
      data-slot="job-verdict"
    >
      <div className="flex min-w-0 flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between">
        <div className="flex min-w-0 max-w-prose flex-col items-start gap-2">
          <StatusBadge tone={presentation.tone}>
            {presentation.label}
          </StatusBadge>
          <p className="text-pretty text-muted-foreground text-sm">
            {verdictSentence(verdict.level, presentation.description, rule)}
          </p>
        </div>
        {uncertainty ? (
          <Readout
            className="shrink-0 @2xl:items-end @2xl:text-end"
            label={t`Maior incerteza expandida`}
            showLabel={false}
            size="md"
            value={uncertainty.value}
            unit={uncertainty.unit}
            caption={caption}
          />
        ) : null}
      </div>
    </section>
  )
}

/**
 * The sentence under the verdict badge, the decision rule included. "Not
 * evaluated" says what the certificate will state instead of a bare warning.
 */
function verdictSentence(
  level: JobVerdict['level'],
  description: string,
  rule: string | null,
): string {
  if (level === 'incompleto') return description
  if (level === 'nao_avaliado') {
    return rule
      ? t`O método não define tolerância nem critérios de aceitação: o certificado declara erro e incerteza, sem declaração de conformidade. Regra de decisão: ${rule}.`
      : t`O método não define tolerância nem critérios de aceitação. Vale a aceitação simples: o certificado declara erro e incerteza, sem declaração de conformidade.`
  }
  return rule
    ? t`${description} Regra de decisão: ${rule}.`
    : t`${description} O método não declara regra de decisão: vale a aceitação simples.`
}

/**
 * "Resultados por ponto" (one row per point, the point's verdict when the
 * method judges it), then ONE disclosure with the raw readings, the method's
 * other inputs and every formula as the engine computed it. Without a
 * per-point table (a method that stores none) the raw readings are the
 * evidence and show directly.
 */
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
  /** The title when there is no per-point table and the raw readings show. */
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

  return (
    <RecordSection title={title} description={description}>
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
                    <AlignedCell value={row.cells[column.key] ?? ''} />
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

/**
 * The one disclosure under the results: every raw table, the other inputs
 * the method recorded, then each formula's value as stored at the time.
 */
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
    <Accordion className="rounded-xl border bg-card px-4 shadow-xs/5 not-dark:bg-clip-padding">
      <AccordionItem value="raw-evidence">
        <AccordionTrigger className="min-h-12 py-3 hover:no-underline">
          <span className="flex min-w-0 flex-col text-start">
            <span className="font-medium text-foreground text-sm">{title}</span>
            <span className="text-pretty font-normal text-muted-foreground text-xs">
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

/**
 * Rastreabilidade: the standards with their validity at the date the
 * calibration was performed (an open job: today, with a standard that
 * expires soon flagged), the environment, the instrument's frozen
 * specifications and, while the job is executed, the method's acceptance
 * criteria. One framed list, one row per fact.
 */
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
    <RecordSection title={t`Rastreabilidade`}>
      <RecordItemList label={t`Rastreabilidade`}>
        {review.reviewStandards.length === 0 ? (
          <RecordItem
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
            detail={
              performed
                ? t`A calibração foi executada sem padrão: não tem rastreabilidade.`
                : t`Os padrões são vinculados na execução: sem eles não há rastreabilidade.`
            }
          />
        ) : (
          review.reviewStandards.map((standard) => {
            const validity = standardValidity(standard, {
              performedAt: performed,
            })
            const certificateNumber = standard.certificateNumber
            return (
              <RecordItem
                key={standard.id}
                icon={<ReferenceStandardIcon />}
                title={
                  <Link
                    to="/dashboard/standards/$id"
                    params={{ id: standardRouteId(standard) }}
                    className={LINK_CLASS}
                  >
                    {standard.name}
                  </Link>
                }
                detail={
                  <>
                    <Trans>
                      Certificado{' '}
                      <span className="font-mono tabular-nums">
                        {certificateNumber}
                      </span>
                    </Trans>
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
              />
            )
          })
        )}
        <RecordItem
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
          detail={
            environment ??
            t`As condições ambientais são registradas na execução.`
          }
        />
        <RecordItem
          icon={<MeasuringInstrumentIcon />}
          title={t`Especificações do instrumento`}
          detail={
            review.equipmentSpecItems.length > 0
              ? review.equipmentSpecItems
                  .map((item) => `${item.label}: ${item.value}`)
                  .join(' · ')
              : t`Nenhuma especificação técnica foi congelada nesta calibração.`
          }
        />
        {showCriteria ? (
          <RecordItem
            icon={<CalibrationMethodIcon />}
            title={t`Critérios de aceitação do método`}
            detail={
              criteria.length > 0
                ? criteria.map((criterion) => criterion.message).join(' · ')
                : t`O método não define critérios de aceitação.`
            }
          />
        ) : null}
      </RecordItemList>
    </RecordSection>
  )
}

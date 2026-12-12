import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@calibra-facil/ui/accordion'
import { formatCalibrationValue } from '@calibra-facil/shared'
import {
  formatReviewValue,
  PHASE_DISPLAY_LABELS,
  REVIEW_SURFACE_CLASS,
} from '@/features/jobs/detail-model'
import { formatStandardDate } from '@/features/standards/dates'
import { InfoHint } from '@calibra-facil/ui/instrument-panel'
import {
  renderMarginBadge,
  renderReviewFieldValue,
  renderReviewResult,
  type JobReviewModel,
} from './review-render-helpers'
import { JobSection } from './job-section'
import {
  CalibrationIcon,
  InToleranceIcon,
  MeasuringInstrumentIcon,
  TraceabilityChainIcon,
} from '@calibra-facil/ui/metrology-icons'

/**
 * The evidence a reviewer decides on: specifications, readings, results,
 * standards. `surface="plain"` sets every section under a hairline instead of
 * in its own card (the Decisões evidence column, which must not nest cards).
 */
export function ReviewEvidenceMain({
  review,
  surface = 'card',
}: {
  review: JobReviewModel
  surface?: 'card' | 'plain'
}) {
  const {
    reviewContextItems,
    adjustmentSummaryRows,
    displayUnitForReview,
    criticalReviewFields,
    reviewHasResults,
    orderedReviewFormulas,
    reviewStandards,
  } = review
  // The summary is in grams (the before/after points of a mass method); the
  // unit goes once in each heading, not after every number.
  const summaryUnit = displayUnitForReview('g')
  const withUnit = (label: string) =>
    summaryUnit ? `${label} (${summaryUnit})` : label
  const formatReadings = (readings: readonly unknown[]) =>
    readings.map((reading) => formatReviewValue(reading)).join(' / ')

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {reviewContextItems.length > 0 ? (
        <JobSection
          surface={surface}
          icon={MeasuringInstrumentIcon}
          title="Especificações do instrumento"
          description="Congeladas na abertura; o certificado as reproduz."
        >
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {reviewContextItems.map((item) => (
              <div key={item.key} className="min-w-0">
                <dt className="text-muted-foreground text-xs">{item.label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words font-mono text-[0.8125rem] leading-snug tabular-nums">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </JobSection>
      ) : null}

      {/* Only for methods with indication points: an empty "before vs after"
          panel says nothing the readings below do not. */}
      {adjustmentSummaryRows.length > 0 ? (
        <JobSection
          surface={surface}
          icon={InToleranceIcon}
          title="Antes e depois do ajuste"
          description="Erro e margem de conformidade por ponto, nas duas fases."
          adornment={
            <span className="text-muted-foreground text-sm tabular-nums">
              {adjustmentSummaryRows.length} pontos
            </span>
          }
        >
          {adjustmentSummaryRows.length > 0 ? (
            <TableFrame
              label="Antes e depois do ajuste"
              headerTint
              pinFirstColumn
            >
              <TableHeader>
                {/* Phase group labels; the point column has no group. */}
                <TableRow className="border-0">
                  <TableHead />
                  <TableHead colSpan={3} className="text-center">
                    {PHASE_DISPLAY_LABELS.before}
                  </TableHead>
                  <TableHead colSpan={3} className="ps-8 text-center">
                    {PHASE_DISPLAY_LABELS.after}
                  </TableHead>
                </TableRow>
                <TableRow>
                  <TableHead numeric>{withUnit('Ponto')}</TableHead>
                  <TableHead numeric className="ps-8">
                    {withUnit('Leituras')}
                  </TableHead>
                  <TableHead numeric>{withUnit('Erro')}</TableHead>
                  <TableHead numeric>{withUnit('Margem')}</TableHead>
                  <TableHead numeric className="ps-8">
                    {withUnit('Leituras')}
                  </TableHead>
                  <TableHead numeric>{withUnit('Erro')}</TableHead>
                  <TableHead numeric>{withUnit('Margem')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adjustmentSummaryRows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell numeric className="font-medium font-mono">
                      {formatReviewValue(row.point)}
                    </TableCell>
                    <TableCell
                      numeric
                      className="ps-8 font-mono text-muted-foreground"
                    >
                      {formatReadings(row.beforeReadings)}
                    </TableCell>
                    <TableCell numeric className="font-mono">
                      {formatReviewValue(row.beforeError)}
                    </TableCell>
                    <TableCell numeric>
                      {renderMarginBadge(row.beforeMargin)}
                    </TableCell>
                    <TableCell
                      numeric
                      className="ps-8 font-mono text-muted-foreground"
                    >
                      {formatReadings(row.afterReadings)}
                    </TableCell>
                    <TableCell numeric className="font-mono">
                      {formatReviewValue(row.afterError)}
                    </TableCell>
                    <TableCell numeric>
                      {renderMarginBadge(row.afterMargin)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          ) : (
            <p className="text-muted-foreground text-sm">
              Não há pontos de indicação para resumir.
            </p>
          )}
        </JobSection>
      ) : null}

      <JobSection
        surface={surface}
        icon={CalibrationIcon}
        title="Leituras registradas"
        description="As tabelas do método, como foram capturadas na execução."
      >
        {criticalReviewFields.length > 0 ? (
          <div className="space-y-5">
            {criticalReviewFields.map((field) => (
              <div key={field.key}>
                <label className="mb-2 block text-sm font-medium text-muted-foreground">
                  {field.label}
                  {displayUnitForReview(field.unit) && (
                    <span className="ml-1 text-xs">
                      ({displayUnitForReview(field.unit)})
                    </span>
                  )}
                </label>
                {renderReviewFieldValue(field, review)}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            Nenhuma leitura foi registrada para esta calibração.
          </p>
        )}
      </JobSection>

      <section
        className={
          surface === 'plain'
            ? 'border-t pt-4'
            : `${REVIEW_SURFACE_CLASS} px-4 py-3 sm:px-5`
        }
      >
        <Accordion>
          <AccordionItem value="calculated-results">
            <AccordionTrigger className="min-h-10 py-0 hover:no-underline">
              <div className="min-w-0">
                <h2 className="text-balance font-semibold text-[0.9375rem]">
                  Resultados calculados
                </h2>
                <p className="text-pretty text-sm font-normal text-muted-foreground">
                  Fórmulas e valores detalhados para auditoria.
                </p>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-4">
              {reviewHasResults ? (
                <ul className="divide-y">
                  {orderedReviewFormulas.map((formula) => (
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
                  Nenhum resultado calculado foi armazenado.
                </p>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      {reviewStandards.length > 0 && (
        <JobSection
          surface={surface}
          icon={TraceabilityChainIcon}
          title={
            <span className="inline-flex items-center gap-1.5">
              Padrões utilizados
              <InfoHint label="Sobre rastreabilidade metrológica">
                Cada medição se liga a referências reconhecidas por uma cadeia
                contínua e documentada de calibrações, e cada elo contribui para
                a incerteza do resultado.
              </InfoHint>
            </span>
          }
          description="Cada padrão traz certificado e incerteza próprios, que entram no orçamento de incerteza."
          adornment={
            <span className="text-muted-foreground text-sm tabular-nums">
              {reviewStandards.length}
            </span>
          }
        >
          <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5">
            {reviewStandards.map((standard) => (
              <li key={standard.id} className="p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-balance">
                      {standard.name}
                    </p>
                    {standard.type && (
                      <p className="text-xs text-muted-foreground">
                        {standard.type}
                      </p>
                    )}
                    <p className="inline-flex flex-wrap items-center gap-1 break-all text-sm text-muted-foreground">
                      Certificado: {standard.certificateNumber}
                      <InfoHint label="Sobre o certificado do padrão">
                        Número do certificado de calibração do padrão, que
                        comprova documentalmente a rastreabilidade.
                      </InfoHint>
                    </p>
                  </div>
                  <div className="shrink-0 text-left text-sm sm:text-right">
                    <p className="tabular-nums">
                      {formatStandardDate(standard.calibrationDate)}
                    </p>
                    {standard.uncertainty != null && (
                      <p className="inline-flex flex-wrap items-center gap-1 tabular-nums text-muted-foreground sm:justify-end">
                        U = {formatCalibrationValue(standard.uncertainty)}{' '}
                        {standard.uncertaintyUnit || ''} (k=
                        {standard.coverageFactor})
                        <InfoHint
                          label="Sobre incerteza e fator de abrangência"
                          side="left"
                        >
                          <span className="font-medium">U</span>: incerteza
                          expandida do padrão.{' '}
                          <span className="font-medium">k</span>: fator de
                          abrangência; k = 2 corresponde a cerca de 95% de
                          confiança. Soma-se ao orçamento de incerteza desta
                          calibração.
                        </InfoHint>
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </JobSection>
      )}
    </div>
  )
}

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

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
  formatCapturedReviewValue,
  formatPointLabel,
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
import { FittedCurve } from './fitted-curves-section'
import { JobSection } from './job-section'
import {
  CalibrationIcon,
  InToleranceIcon,
  MeasuringInstrumentIcon,
  TraceabilityChainIcon,
} from '@calibra-facil/ui/metrology-icons'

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
    linkedResults,
    fittedCurves,
  } = review
  const summaryUnit = displayUnitForReview('g')
  const withUnit = (label: string) =>
    summaryUnit ? `${label} (${summaryUnit})` : label
  const formatReadings = (readings: readonly unknown[]) =>
    readings.map((reading) => formatCapturedReviewValue(reading)).join(' / ')

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {reviewContextItems.length > 0 ? (
        <JobSection
          surface={surface}
          icon={MeasuringInstrumentIcon}
          title={t`Especificações do instrumento`}
          description={t`Congeladas na abertura; o certificado as reproduz.`}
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

      {adjustmentSummaryRows.length > 0 ? (
        <JobSection
          surface={surface}
          icon={InToleranceIcon}
          title={t`Antes e depois do ajuste`}
          description={t`Erro e margem de conformidade por ponto, nas duas fases.`}
          adornment={
            <span className="text-muted-foreground text-sm tabular-nums">
              {plural(
                { count: adjustmentSummaryRows.length },
                {
                  0: '0 pontos',
                  one: '# ponto',
                  other: '# pontos',
                },
              )}
            </span>
          }
        >
          {adjustmentSummaryRows.length > 0 ? (
            <TableFrame
              label={t`Antes e depois do ajuste`}
              headerTint
              pinFirstColumn
            >
              <TableHeader>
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
                  <TableHead numeric>{withUnit(t`Ponto`)}</TableHead>
                  <TableHead numeric className="ps-8">
                    {withUnit(t`Leituras`)}
                  </TableHead>
                  <TableHead numeric>{withUnit(t`Erro`)}</TableHead>
                  <TableHead numeric>{withUnit(t`Margem`)}</TableHead>
                  <TableHead numeric className="ps-8">
                    {withUnit(t`Leituras`)}
                  </TableHead>
                  <TableHead numeric>{withUnit(t`Erro`)}</TableHead>
                  <TableHead numeric>{withUnit(t`Margem`)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adjustmentSummaryRows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell numeric className="font-medium font-mono">
                      {formatPointLabel(row.point, {
                        resolution: review.assetResolution,
                        uncertainty:
                          row.afterUncertainty ?? row.beforeUncertainty,
                      })}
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
                    <TableCell empty={t`Sem tolerância`} numeric>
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
                    <TableCell empty={t`Sem tolerância`} numeric>
                      {renderMarginBadge(row.afterMargin)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          ) : (
            <p className="text-muted-foreground text-sm">
              <Trans>Não há pontos de indicação para resumir.</Trans>
            </p>
          )}
        </JobSection>
      ) : null}

      {fittedCurves.length > 0 ? (
        <JobSection
          surface={surface}
          icon={CalibrationIcon}
          title={t`Curvas ajustadas`}
          description={t`A curva que o método ajusta aos pontos desta calibração, com os parâmetros, os pontos, os resíduos e o valor aproximado com a sua incerteza.`}
        >
          <div className="space-y-8">
            {fittedCurves.map((curve) => (
              <FittedCurve key={curve.key} curve={curve} />
            ))}
          </div>
        </JobSection>
      ) : null}

      {linkedResults.length > 0 ? (
        <JobSection
          surface={surface}
          icon={CalibrationIcon}
          title={t`Resultados ligados`}
          description={t`Modelos avaliados juntos sobre as mesmas grandezas: a correlação entre os resultados, que a execução registra com a covariância exata.`}
        >
          <div className="space-y-5">
            {linkedResults.map((linked) => {
              const point = (linked.row ?? 0) + 1
              return (
                <TableFrame
                  key={linked.key}
                  label={
                    linked.row === null
                      ? t`Correlação entre os resultados`
                      : t`Correlação entre os resultados no ponto ${point}`
                  }
                  headerTint
                  pinFirstColumn
                >
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        {linked.row === null ? t`Resultado` : t`Ponto ${point}`}
                      </TableHead>
                      {linked.labels.map((label) => (
                        <TableHead key={label} className="text-end">
                          {label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linked.labels.map((label, rowIndex) => (
                      <TableRow key={label}>
                        <TableCell>{label}</TableCell>
                        {linked.labels.map((column, columnIndex) => (
                          <TableCell
                            key={column}
                            className="text-end font-mono tabular-nums"
                          >
                            {linked.correlation[rowIndex]?.[columnIndex] ?? '—'}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </TableFrame>
              )
            })}
          </div>
        </JobSection>
      ) : null}

      <JobSection
        surface={surface}
        icon={CalibrationIcon}
        title={t`Leituras registradas`}
        description={t`As tabelas do método, como foram capturadas na execução.`}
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
            <Trans>Nenhuma leitura foi registrada para esta calibração.</Trans>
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
                  <Trans>Resultados calculados</Trans>
                </h2>
                <p className="text-pretty text-sm font-normal text-muted-foreground">
                  <Trans>Fórmulas e valores detalhados para auditoria.</Trans>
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
                  <Trans>Nenhum resultado calculado foi armazenado.</Trans>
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
              <Trans>Padrões utilizados</Trans>
              <InfoHint label={t`Sobre rastreabilidade metrológica`}>
                <Trans>
                  Cada medição se liga a referências reconhecidas por uma cadeia
                  contínua e documentada de calibrações, e cada elo contribui
                  para a incerteza do resultado.
                </Trans>
              </InfoHint>
            </span>
          }
          description={t`Cada padrão traz certificado e incerteza próprios, que entram no orçamento de incerteza.`}
          adornment={
            <span className="text-muted-foreground text-sm tabular-nums">
              {reviewStandards.length}
            </span>
          }
        >
          <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5">
            {reviewStandards.map((standard) => {
              const certificateNumber = standard.certificateNumber
              return (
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
                        <Trans>Certificado: {certificateNumber}</Trans>
                        <InfoHint label={t`Sobre o certificado do padrão`}>
                          <Trans>
                            Número do certificado de calibração do padrão, que
                            comprova documentalmente a rastreabilidade.
                          </Trans>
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
                          {formatCalibrationValue(standard.coverageFactor)})
                          <InfoHint
                            label={t`Sobre incerteza e fator de abrangência`}
                            side="left"
                          >
                            <Trans>
                              <span className="font-medium">U</span>: incerteza
                              expandida do padrão.{' '}
                              <span className="font-medium">k</span>: fator de
                              abrangência; k = 2 corresponde a cerca de 95% de
                              confiança. Soma-se ao orçamento de incerteza desta
                              calibração.
                            </Trans>
                          </InfoHint>
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </JobSection>
      )}
    </div>
  )
}

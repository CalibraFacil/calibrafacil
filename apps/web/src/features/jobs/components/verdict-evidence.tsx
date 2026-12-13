import { useId } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { DECISION_RULE_LABELS } from '@calibra-facil/shared/decision-rule'
import { formatNumber } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Quantity, Readout } from '@calibra-facil/ui/readout'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import type { JobVerdict } from '@/features/jobs/detail-model'
import type { JobDetailData } from '@/features/jobs/job-detail-types'
import { VERDICT_PRESENTATION } from '@/features/jobs/verdict-presentation'

/**
 * The verdict of a calibration as Decisões shows it (spec §7.1 #9: rows,
 * hairlines, one Readout, never tinted tiles): the conformity as a status badge with its sentence, the expanded
 * uncertainty with k beside it, and the decision rule as a muted line under
 * a hairline. The record draws the same `JobVerdict` (`JobVerdictSummary`).
 */
export function VerdictRow({
  verdict,
  decisionRule,
  headingId: headingIdProp,
}: {
  verdict: JobVerdict
  /** What `decisionRuleText` returns for the job. */
  decisionRule: string | null
  /** The heading's id; a unique one per instance when omitted. */
  headingId?: string
}) {
  const generatedId = useId()
  const headingId = headingIdProp ?? generatedId
  const presentation = VERDICT_PRESENTATION[verdict.level]
  return (
    <section
      aria-labelledby={headingId}
      className="@container flex min-w-0 flex-col gap-3"
    >
      <div className="flex min-w-0 flex-col gap-4 @xl:flex-row @xl:items-start @xl:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h3 id={headingId} className="font-semibold text-[0.9375rem]">
            <Trans>Veredito de conformidade</Trans>
          </h3>
          <StatusBadge tone={presentation.tone} size="lg">
            {presentation.label}
          </StatusBadge>
          <p className="text-pretty text-muted-foreground text-sm">
            {presentation.description}
          </p>
        </div>
        {verdict.expandedUncertainty ? (
          <Readout
            className="shrink-0 @xl:items-end @xl:text-end"
            label={t`Incerteza expandida, maior ponto`}
            size="md"
            value={verdict.expandedUncertainty}
            caption={verdict.coverageFactor ?? undefined}
          />
        ) : null}
      </div>
      <p className="text-pretty border-t pt-3 text-sm">
        <span className="text-muted-foreground">{t`Regra de decisão:`} </span>
        {decisionRule ?? (
          <span className="text-muted-foreground">
            <Trans>
              o método não declara uma regra de decisão; vale a aceitação
              simples, como na aprovação.
            </Trans>
          </span>
        )}
      </p>
    </section>
  )
}

/**
 * What the verdict rests on, as plain rows: points and criteria (counts in
 * mono), the environment and the traceability. A finding (a point out of
 * tolerance, a failed criterion, an environment out of limits, no standard)
 * is written out in its tone's text colour; nothing is a tinted tile.
 * Unboxed (Decisões): rows and hairlines, no card around them.
 */
export function VerdictFacts({
  verdict,
  environment,
}: {
  verdict: JobVerdict
  /** What `environmentReadings` returns for the job. */
  environment: string | null
}) {
  return (
    <DetailsSection title={t`Evidência do veredito`}>
      <DetailsList className={UNBOXED_DETAILS_LIST}>
        <DetailsItem label={t`Pontos na tolerância`}>
          {verdict.pointsTotal > 0 ? (
            <FactValue
              count={`${verdict.pointsWithin}/${verdict.pointsTotal}`}
              finding={
                verdict.pointsOutOfTolerance > 0
                  ? outOfToleranceText(verdict.pointsOutOfTolerance)
                  : verdict.pointsConditional > 0
                    ? conditionalText(verdict.pointsConditional)
                    : null
              }
              tone={verdict.pointsOutOfTolerance > 0 ? 'critical' : 'warning'}
            />
          ) : (
            t`Sem pontos com tolerância`
          )}
        </DetailsItem>
        <DetailsItem label={t`Critérios atendidos`}>
          {verdict.criteriaTotal > 0 ? (
            <FactValue
              count={`${verdict.criteriaPassed}/${verdict.criteriaTotal}`}
              finding={
                verdict.criteriaFailed > 0
                  ? plural(
                      { count: verdict.criteriaFailed },
                      {
                        0: '0 reprovados',
                        one: '# reprovado',
                        other: '# reprovados',
                      },
                    )
                  : verdict.criteriaWarning > 0
                    ? t`com avisos`
                    : null
              }
              tone={verdict.criteriaFailed > 0 ? 'critical' : 'warning'}
            />
          ) : (
            t`Nenhum critério definido`
          )}
        </DetailsItem>
        <DetailsItem label={t`Ambiente`}>
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span
              className={cn(
                verdict.environment === 'out' && STATUS_TONE.warning.text,
              )}
            >
              {verdict.environment === 'within'
                ? t`Dentro dos limites`
                : verdict.environment === 'out'
                  ? t`Fora dos limites`
                  : t`Não registrado`}
            </span>
            {environment ? <EnvironmentReadings text={environment} /> : null}
          </span>
        </DetailsItem>
        <DetailsItem label={t`Rastreabilidade`}>
          {verdict.standardsCount > 0 ? (
            <StandardsCount count={verdict.standardsCount} />
          ) : (
            <span className={STATUS_TONE.critical.text}>
              <Trans>Nenhum padrão rastreável</Trans>
            </span>
          )}
        </DetailsItem>
      </DetailsList>
    </DetailsSection>
  )
}

/**
 * A `DetailsList` without its card: no outer border, fill or shadow, only
 * the 1 px row dividers (Decisões reads as one column of evidence).
 */
export const UNBOXED_DETAILS_LIST =
  'rounded-none border-0 bg-transparent px-0 shadow-none'

function outOfToleranceText(count: number) {
  return t`${count} fora da tolerância`
}

function conditionalText(count: number) {
  return t`${count} com veredito condicional`
}

/** "3 padrões", the count in tabular figures. */
function StandardsCount({ count }: { count: number }) {
  return (
    <span>
      <span className="text-[0.8125rem] tabular-nums">{count}</span>{' '}
      {plural(count, { 0: 'padrões', one: 'padrão', other: 'padrões' })}
    </span>
  )
}

function FactValue({
  count,
  finding,
  tone,
}: {
  count: string
  finding: string | null
  tone: 'critical' | 'warning'
}) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-[0.8125rem] tabular-nums">{count}</span>
      {finding ? (
        <span className={STATUS_TONE[tone].text}>{finding}</span>
      ) : null}
    </span>
  )
}

/**
 * The decision rule line: the method's own statement when it writes one,
 * else the name of the rule it declares; null when it declares none (simple
 * acceptance applies, as in the approval).
 */
export function decisionRuleText(
  job: Pick<JobDetailData, 'methodSnapshot'>,
  verdict: Pick<JobVerdict, 'decisionRule'>,
): string | null {
  const statement =
    job.methodSnapshot.certificateContent?.decisionRuleStatement?.trim()
  if (statement) return statement
  return verdict.decisionRule
    ? translateUiText(DECISION_RULE_LABELS[verdict.decisionRule])
    : null
}

/**
 * "22,0 °C · 53 %UR · 1.014 hPa" with each value in the foreground and its
 * unit muted (X2), from the text `environmentReadings` writes ("value unit"
 * parts joined by " · "), so every caller keeps passing that one string.
 */
function EnvironmentReadings({ text }: { text: string }) {
  const parts = text.split(' · ')
  return (
    <span className="text-[0.8125rem] tabular-nums">
      {parts.map((part, index) => {
        const space = part.indexOf(' ')
        return (
          <span key={part}>
            {index > 0 ? (
              <span className="text-muted-foreground"> · </span>
            ) : null}
            {space > 0 ? (
              <Quantity
                value={part.slice(0, space)}
                unit={part.slice(space + 1)}
              />
            ) : (
              part
            )}
          </span>
        )
      })}
    </span>
  )
}

/** The environment's readings ("20,1 °C · 45 %UR"), or null when none. */
export function environmentReadings(
  job: Pick<JobDetailData, 'environmentalSnapshot'>,
): string | null {
  const snapshot = job.environmentalSnapshot
  if (!snapshot) return null
  const parts = [
    snapshot.temperature != null
      ? `${formatNumber(snapshot.temperature, { decimals: 1 })} °C`
      : null,
    snapshot.humidity != null
      ? humidityReading(formatNumber(snapshot.humidity, { decimals: 0 }))
      : null,
    snapshot.pressure != null
      ? `${formatNumber(snapshot.pressure, { decimals: 0 })} hPa`
      : null,
  ].filter((part) => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

function humidityReading(humidity: string) {
  return t`${humidity} %UR`
}

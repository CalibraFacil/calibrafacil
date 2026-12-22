import { formatGroupedAtDecimalPlaces } from '@calibra-facil/shared/decimal'
import { useId } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  recordedConformity,
  type ConformityRecord,
} from '@calibra-facil/shared/decision-rule'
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
import {
  conformancePercentText,
  decisionRuleSummary,
} from '@/features/jobs/bench/bench-model'

export function VerdictRow({
  verdict,
  decisionRule,
  headingId: headingIdProp,
}: {
  verdict: JobVerdict
  decisionRule: string | null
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

export function VerdictFacts({
  verdict,
  environment,
}: {
  verdict: JobVerdict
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

export const UNBOXED_DETAILS_LIST =
  'rounded-none border-0 bg-transparent px-0 shadow-none'

function outOfToleranceText(count: number) {
  return t`${count} fora da tolerância`
}

function conditionalText(count: number) {
  return t`${count} com veredito condicional`
}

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

function claimText(record: ConformityRecord | null): string | null {
  if (record === null || record.ilacBound === null) return null
  const bound = conformancePercentText(record.ilacBound) ?? record.ilacBound
  if (!record.claimHolds) {
    return t`O limite de risco que a ILAC-G8 associa a esta banda de guarda supõe um único limite de tolerância e uma distribuição normal; calculado em cada ponto, na distribuição do resultado e contando cada limite de tolerância, ele não vale em todos os pontos; vale a probabilidade de conformidade de cada ponto.`
  }
  return record.risk === 'false_reject'
    ? t`Risco de falsa rejeição de no máximo ${bound} em cada ponto rejeitado, calculado na distribuição de cada resultado e contando cada limite de tolerância.`
    : t`Risco de falsa aceitação de no máximo ${bound} em cada ponto aceito, calculado na distribuição de cada resultado e contando cada limite de tolerância.`
}

export function decisionRuleText(
  job: Pick<JobDetailData, 'results'>,
  verdict: Pick<JobVerdict, 'decisionRule'>,
): string | null {
  if (verdict.decisionRule === null) return null
  const claim = claimText(recordedConformity(job.results))
  const summary = decisionRuleSummary(verdict.decisionRule)
  return claim === null ? summary : `${summary}. ${claim}`
}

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

export function environmentReadings(
  job: Pick<JobDetailData, 'environmentalSnapshot'>,
): string | null {
  const snapshot = job.environmentalSnapshot
  if (!snapshot) return null
  const parts = [
    snapshot.temperature != null
      ? `${formatGroupedAtDecimalPlaces(snapshot.temperature, 1)} °C`
      : null,
    snapshot.humidity != null
      ? humidityReading(
          formatGroupedAtDecimalPlaces(snapshot.humidity, 0) ?? '',
        )
      : null,
    snapshot.pressure != null
      ? `${formatGroupedAtDecimalPlaces(snapshot.pressure, 0)} hPa`
      : null,
  ].filter((part) => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

function humidityReading(humidity: string) {
  return t`${humidity} %UR`
}

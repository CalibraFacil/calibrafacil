import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { Link } from '@tanstack/react-router'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { COMPETENCE_STATUS } from '@calibra-facil/schemas/machines'
import { useCompetenceDetailData } from '@/features/personnel/queries'
import { CompetenceStatusBadge } from '@/features/personnel/components/status-badges'
import {
  COMPETENCE_WORKFLOW_STEPS,
  competenceExpiry,
  formatCompetenceDate,
  isTerminalInactiveStatus,
} from '@/features/personnel/detail-model'
import { LifecycleStepper } from '@/shared/lifecycle-stepper'
import { RecordSection } from '@/shared/record-section'

const INACTIVE_COPY = {
  SUSPENDED: {
    title: msg`Competência suspensa`,
    body: msg`O técnico não consta como qualificado neste escopo. Renove a competência para reativá-la.`,
    variant: 'error',
  },
  EXPIRED: {
    title: msg`Competência expirada`,
    body: msg`A validade terminou. Renove a competência para voltar a qualificar o técnico neste escopo.`,
    variant: 'error',
  },
  CANCELLED: {
    title: msg`Solicitação cancelada`,
    body: msg`O fluxo de qualificação foi encerrado. Para qualificar o técnico neste escopo, abra uma nova solicitação.`,
    variant: 'default',
  },
} as const satisfies Record<
  string,
  { title: MessageDescriptor; body: MessageDescriptor; variant: string }
>

export function CompetenceDetailPage({ id }: { id: string }) {
  const { data: comp } = useCompetenceDetailData(id)
  if (!comp) return null

  const inactive = isTerminalInactiveStatus(comp.status)
  const inactiveCopy =
    comp.status === 'SUSPENDED'
      ? INACTIVE_COPY.SUSPENDED
      : comp.status === 'EXPIRED'
        ? INACTIVE_COPY.EXPIRED
        : comp.status === 'CANCELLED'
          ? INACTIVE_COPY.CANCELLED
          : null
  const expiry = competenceExpiry(comp.status, comp.expiresAt)
  const trainingCount = comp.trainingRecords.length
  const stages = COMPETENCE_WORKFLOW_STEPS.map((value) => ({
    value,
    label: COMPETENCE_STATUS.label(value),
  }))
  const evaluatedByName = comp.evaluatedByName

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {inactiveCopy ? (
          <Alert variant={inactiveCopy.variant}>
            <AlertTitle>{i18n._(inactiveCopy.title)}</AlertTitle>
            <AlertDescription>{i18n._(inactiveCopy.body)}</AlertDescription>
          </Alert>
        ) : (
          <LifecycleStepper
            stages={stages}
            current={comp.status}
            complete={comp.status === 'ACTIVE'}
            aria-label={t`Etapas da qualificação`}
          />
        )}

        <StatStrip columns={3} aria-label={t`Qualificação`}>
          <SignalTile
            label={t`Qualificada em`}
            value={
              comp.qualifiedAt ? formatCompetenceDate(comp.qualifiedAt) : '—'
            }
            hint={
              evaluatedByName
                ? t`Avaliada por ${evaluatedByName}`
                : t`Ainda sem avaliação`
            }
          />
          <SignalTile
            label={t`Validade`}
            value={
              comp.expiresAt
                ? formatCompetenceDate(comp.expiresAt)
                : t`Sem validade`
            }
            tone={expiry?.tone}
            hint={
              expiry?.label ?? (inactive ? undefined : t`Sem data de expiração`)
            }
          />
          <SignalTile
            label={t`Treinamentos`}
            value={trainingCount}
            hint={t`vinculados a esta competência`}
            render={
              <Link to="/dashboard/personnel/$id/training" params={{ id }} />
            }
          />
        </StatStrip>

        <RecordSection
          title={t`Escopo`}
          description={
            assetTypeLabel(comp.assetTypeSlug, comp.assetTypeName) ??
            t`Escopo geral`
          }
        >
          <p className="whitespace-pre-wrap text-pretty text-sm">
            {comp.scopeDescription}
          </p>
        </RecordSection>

        {comp.notes ? (
          <RecordSection title={t`Observações`}>
            <p className="whitespace-pre-wrap text-pretty text-sm">
              {comp.notes}
            </p>
          </RecordSection>
        ) : null}
      </div>

      <aside className="flex min-w-0 flex-col gap-6">
        <DetailsSection title={t`Detalhes`}>
          <DetailsList>
            <DetailsItem label={t`Técnico`}>
              <span className="flex flex-col items-start">
                <span>{comp.userName ?? '—'}</span>
                {comp.userEmail ? (
                  <span className="text-muted-foreground text-xs">
                    {comp.userEmail}
                  </span>
                ) : null}
              </span>
            </DetailsItem>
            <DetailsItem label={t`Tipo de instrumento`}>
              {assetTypeLabel(comp.assetTypeSlug, comp.assetTypeName) ??
                t`Escopo geral`}
            </DetailsItem>
            <DetailsItem label={t`Status`}>
              <CompetenceStatusBadge status={comp.status} />
            </DetailsItem>
            <DetailsItem label={t`Solicitada por`}>
              {comp.requestedByName}
            </DetailsItem>
            <DetailsItem label={t`Avaliada por`}>
              {comp.evaluatedByName}
            </DetailsItem>
            {comp.approvedByName ? (
              <DetailsItem label={t`Aprovada por`}>
                {comp.approvedByName}
              </DetailsItem>
            ) : null}
            <DetailsItem label={t`Criada em`}>
              <span className="tabular-nums">
                {formatCompetenceDate(comp.createdAt)}
              </span>
            </DetailsItem>
          </DetailsList>
        </DetailsSection>
      </aside>
    </div>
  )
}

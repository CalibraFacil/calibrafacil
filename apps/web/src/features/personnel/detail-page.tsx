import { Link } from '@tanstack/react-router'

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

const STAGES = COMPETENCE_WORKFLOW_STEPS.map((value) => ({
  value,
  label: COMPETENCE_STATUS.label(value),
}))

const INACTIVE_COPY = {
  SUSPENDED: {
    title: 'Competência suspensa',
    body: 'O técnico não consta como qualificado neste escopo. Renove a competência para reativá-la.',
    variant: 'error',
  },
  EXPIRED: {
    title: 'Competência expirada',
    body: 'A validade terminou. Renove a competência para voltar a qualificar o técnico neste escopo.',
    variant: 'error',
  },
  CANCELLED: {
    title: 'Solicitação cancelada',
    body: 'O fluxo de qualificação foi encerrado. Para qualificar o técnico neste escopo, abra uma nova solicitação.',
    variant: 'default',
  },
} as const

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

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {inactiveCopy ? (
          <Alert variant={inactiveCopy.variant}>
            <AlertTitle>{inactiveCopy.title}</AlertTitle>
            <AlertDescription>{inactiveCopy.body}</AlertDescription>
          </Alert>
        ) : (
          <LifecycleStepper
            stages={STAGES}
            current={comp.status}
            complete={comp.status === 'ACTIVE'}
            aria-label="Etapas da qualificação"
          />
        )}

        <StatStrip columns={3} aria-label="Qualificação">
          <SignalTile
            label="Qualificada em"
            value={
              comp.qualifiedAt ? formatCompetenceDate(comp.qualifiedAt) : '—'
            }
            hint={
              comp.evaluatedByName
                ? `Avaliada por ${comp.evaluatedByName}`
                : 'Ainda sem avaliação'
            }
          />
          <SignalTile
            label="Validade"
            value={
              comp.expiresAt
                ? formatCompetenceDate(comp.expiresAt)
                : 'Sem validade'
            }
            tone={expiry?.tone}
            hint={
              expiry?.label ?? (inactive ? undefined : 'Sem data de expiração')
            }
          />
          <SignalTile
            label="Treinamentos"
            value={trainingCount}
            hint="vinculados a esta competência"
            render={
              <Link to="/dashboard/personnel/$id/training" params={{ id }} />
            }
          />
        </StatStrip>

        <RecordSection
          title="Escopo"
          description={comp.assetTypeName ?? 'Escopo geral'}
        >
          <p className="whitespace-pre-wrap text-pretty text-sm">
            {comp.scopeDescription}
          </p>
        </RecordSection>

        {comp.notes ? (
          <RecordSection title="Observações">
            <p className="whitespace-pre-wrap text-pretty text-sm">
              {comp.notes}
            </p>
          </RecordSection>
        ) : null}
      </div>

      <aside className="flex min-w-0 flex-col gap-6">
        <DetailsSection title="Detalhes">
          <DetailsList>
            <DetailsItem label="Técnico">
              <span className="flex flex-col items-start">
                <span>{comp.userName ?? '—'}</span>
                {comp.userEmail ? (
                  <span className="text-muted-foreground text-xs">
                    {comp.userEmail}
                  </span>
                ) : null}
              </span>
            </DetailsItem>
            <DetailsItem label="Tipo de instrumento">
              {comp.assetTypeName ?? 'Escopo geral'}
            </DetailsItem>
            <DetailsItem label="Status">
              <CompetenceStatusBadge status={comp.status} />
            </DetailsItem>
            <DetailsItem label="Solicitada por">
              {comp.requestedByName}
            </DetailsItem>
            <DetailsItem label="Avaliada por">
              {comp.evaluatedByName}
            </DetailsItem>
            {comp.approvedByName ? (
              <DetailsItem label="Aprovada por">
                {comp.approvedByName}
              </DetailsItem>
            ) : null}
            <DetailsItem label="Criada em">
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

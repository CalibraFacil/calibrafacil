import { Certificate01Icon } from '@hugeicons/core-free-icons'

import { COMPETENCE_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import { EmptyState } from '@calibra-facil/ui/empty'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useCompetenceDetailData } from '@/features/personnel/queries'
import { TrainingStatusBadge } from '@/features/personnel/components/status-badges'
import { TRAINING_TYPE_LABELS } from '@/features/personnel/detail-model'
import { RecordSection } from '@/shared/record-section'

export function TrainingTab({ id }: { id: string }) {
  const { data: comp, isLoading } = useCompetenceDetailData(id)

  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Carregando treinamentos"
        className="flex flex-col gap-3"
      >
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    )
  }

  const trainings = comp?.trainingRecords ?? []
  const competenceStatus = comp ? COMPETENCE_STATUS.parse(comp.status) : null

  if (trainings.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={Certificate01Icon}
          title="Nenhum treinamento vinculado"
          description={
            competenceStatus === 'REQUESTED'
              ? 'Atribua um treinamento para a qualificação seguir adiante.'
              : 'Os treinamentos atribuídos a esta competência aparecem aqui.'
          }
        />
      </div>
    )
  }

  return (
    <RecordSection
      title="Registros de treinamento"
      description={`${trainings.length} ${trainings.length === 1 ? 'treinamento vinculado' : 'treinamentos vinculados'}. O status da competência é independente do status de cada treinamento.`}
    >
      <ul className="-mx-4 flex flex-col divide-y border-t sm:-mx-5">
        {trainings.map((training) => (
          <li
            key={training.id}
            className="flex flex-col gap-3 px-4 py-4 sm:px-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-medium text-sm">{training.title}</h3>
              <TrainingStatusBadge status={training.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
              <Fact label="Tipo">
                {TRAINING_TYPE_LABELS[training.type] ?? training.type}
              </Fact>
              <Fact label="Início">
                <span className="tabular-nums">
                  {formatInstant(training.startDate, 'date')}
                </span>
              </Fact>
              <Fact label="Término">
                <span className="tabular-nums">
                  {formatInstant(training.endDate, 'date')}
                </span>
              </Fact>
              <Fact label="Horas">
                <span className="tabular-nums">
                  {training.hoursCompleted ?? 0} h
                </span>
              </Fact>
              {training.provider ? (
                <Fact label="Provedor">{training.provider}</Fact>
              ) : null}
              {training.score != null ? (
                <Fact label="Nota">
                  <span className="flex flex-wrap items-center gap-1.5 tabular-nums">
                    {training.score}
                    {training.passingScore != null
                      ? ` (mínimo ${training.passingScore})`
                      : ''}
                    {training.passed != null ? (
                      <StatusBadge tone={training.passed ? 'ok' : 'critical'}>
                        {training.passed ? 'Aprovado' : 'Reprovado'}
                      </StatusBadge>
                    ) : null}
                  </span>
                </Fact>
              ) : null}
            </dl>
            {training.description ? (
              <p className="whitespace-pre-wrap text-pretty text-muted-foreground text-sm">
                {training.description}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </RecordSection>
  )
}

function Fact({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

import { FileBadgeIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import { COMPETENCE_STATUS } from '@calibra-facil/schemas/machines'
import { formatCalendarDate } from '@calibra-facil/shared/format'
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
        aria-label={t`Carregando treinamentos`}
        className="flex flex-col gap-3"
      >
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    )
  }

  const trainings = comp?.trainingRecords ?? []
  const competenceStatus = comp ? COMPETENCE_STATUS.parse(comp.status) : null

  const trainingCount = trainings.length
  const linked = plural(trainingCount, {
    0: '0 treinamentos vinculados',
    one: '# treinamento vinculado',
    other: '# treinamentos vinculados',
  })

  if (trainings.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={FileBadgeIcon}
          title={t`Nenhum treinamento vinculado`}
          description={
            competenceStatus === 'REQUESTED'
              ? t`Atribua um treinamento para a qualificação seguir adiante.`
              : t`Os treinamentos atribuídos a esta competência aparecem aqui.`
          }
        />
      </div>
    )
  }

  return (
    <RecordSection
      title={t`Registros de treinamento`}
      description={t`${linked}. O status da competência é independente do status de cada treinamento.`}
    >
      <ul className="-mx-4 flex flex-col divide-y border-t sm:-mx-5">
        {trainings.map((training) => {
          const hours = training.hoursCompleted ?? 0
          const passingScore = training.passingScore
          return (
            <li
              key={training.id}
              className="flex flex-col gap-3 px-4 py-4 sm:px-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-medium text-sm">{training.title}</h3>
                <TrainingStatusBadge status={training.status} />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                <Fact label={t`Tipo`}>
                  {TRAINING_TYPE_LABELS[training.type] ?? training.type}
                </Fact>
                <Fact label={t({ message: 'Início', context: 'start date' })}>
                  <span className="tabular-nums">
                    {formatCalendarDate(training.startDate, 'date')}
                  </span>
                </Fact>
                <Fact label={t`Término`}>
                  <span className="tabular-nums">
                    {formatCalendarDate(training.endDate, 'date')}
                  </span>
                </Fact>
                <Fact label={t`Horas`}>
                  <span className="tabular-nums">{t`${hours} h`}</span>
                </Fact>
                {training.provider ? (
                  <Fact label={t`Provedor`}>{training.provider}</Fact>
                ) : null}
                {training.score != null ? (
                  <Fact label={t`Nota`}>
                    <span className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      {training.score}
                      {passingScore != null
                        ? ` ${t`(mínimo ${passingScore})`}`
                        : ''}
                      {training.passed != null ? (
                        <StatusBadge tone={training.passed ? 'ok' : 'critical'}>
                          {training.passed ? t`Aprovado` : t`Reprovado`}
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
          )
        })}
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

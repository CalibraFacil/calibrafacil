import { t } from '@lingui/core/macro'

import { useCompetenceAuditLogData } from '@/features/personnel/queries'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { auditLogTimelineEvents } from '@/components/record/audit-log-timeline'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { RecordSection } from '@/shared/record-section'

export function AuditTab({ id }: { id: string }) {
  const { data: logs, isLoading } = useCompetenceAuditLogData(id)

  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={t`Carregando o histórico`}
        className="flex flex-col gap-3"
      >
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    )
  }

  const timelineEvents = auditLogTimelineEvents(logs ?? [])

  return (
    <RecordSection
      title={t`Histórico de alterações`}
      description={t`Cada solicitação, treinamento, avaliação, suspensão e renovação desta competência, com autor e data.`}
    >
      <RecordTimeline
        label={t`Histórico de alterações`}
        title={null}
        entries={timelineEvents}
      />
    </RecordSection>
  )
}

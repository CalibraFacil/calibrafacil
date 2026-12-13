import { t } from '@lingui/core/macro'

import { useCompetenceAuditLogData } from '@/features/personnel/queries'
import {
  AuditTimeline,
  buildAuditTimelineEvents,
} from '@/components/audit-timeline'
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

  const timelineEvents = buildAuditTimelineEvents(logs ?? [])

  return (
    <RecordSection
      title={t`Histórico de alterações`}
      description={t`Cada solicitação, treinamento, avaliação, suspensão e renovação desta competência, com autor e data.`}
    >
      <AuditTimeline events={timelineEvents} showCard={false} />
    </RecordSection>
  )
}

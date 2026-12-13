import { msg, t } from '@lingui/core/macro'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { calibraApi } from '@/utils/api'
import { ASSET_OOT_EVENT_STATUS } from '@calibra-facil/schemas/machines'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
import { formatInstant } from '@calibra-facil/shared/format'
import { customerKeys } from '@/features/customers/keys'

const DECISION_LABELS: Record<string, MessageDescriptor> = {
  NO_IMPACT: msg`Sem impacto`,
  IMPACT_CONTAINED: msg`Impacto contido`,
  IMPACT_ESCALATED: msg`Impacto escalado`,
}

function assessedOnLabel(assessedAt: string | Date) {
  const day = formatInstant(assessedAt, 'date')
  return t`em ${day}`
}

function decisionLabel(decision: string) {
  const label = DECISION_LABELS[decision]
  return label ? i18n._(label) : decision
}

/**
 * Read-only lab view of the customer's asset OOT events and whether the
 * customer closed their ISO 9001 §7.1.5.2 impact-assessment loop.
 * The assessment itself is the customer's record, made in the portal.
 */
export function CustomerOotEventsPanel({ customerId }: { customerId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: customerKeys.ootEvents(customerId),
    queryFn: () =>
      calibraApi.customers.ootEvents({ params: { id: customerId } }),
  })

  const events = data?.data ?? []

  return (
    <section aria-labelledby="oot-events-title" className="space-y-3">
      <div>
        <h3 id="oot-events-title" className="font-semibold text-sm">
          {t`Fora de tolerância (as-found) — avaliação de impacto do cliente`}
        </h3>
        <p className="text-muted-foreground text-xs">
          {t`Eventos gerados na aprovação de certificados reprovados na condição "como recebido". A avaliação de impacto é registrada pelo cliente no portal.`}
        </p>
      </div>
      {isLoading ? (
        <TableState
          role="status"
          aria-label={t`Carregando eventos`}
          className="space-y-2 p-4"
        >
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </TableState>
      ) : events.length === 0 ? (
        <TableState className="p-4 text-muted-foreground text-sm">
          {t`Nenhum evento fora de tolerância registrado para este cliente.`}
        </TableState>
      ) : (
        <TableFrame label={t`Eventos fora de tolerância`} density="rich">
          <TableHeader>
            <TableRow>
              <TableHead>{t`Instrumento`}</TableHead>
              <TableHead>{t`Calibração`}</TableHead>
              <TableHead>{t`Detectado em`}</TableHead>
              <TableHead>{t`Avaliação do cliente`}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <TwoLineCell
                    truncate="md"
                    primary={
                      <Link
                        to="/dashboard/assets/$id"
                        params={{ id: String(event.assetId) }}
                        className="font-medium font-mono hover:underline"
                      >
                        {event.assetTag}
                      </Link>
                    }
                    secondary={event.assetName}
                  />
                </TableCell>
                <TableCell className="font-mono">
                  {event.jobIdentifier}
                </TableCell>
                <TableCell>{formatInstant(event.detectedAt, 'date')}</TableCell>
                <TableCell>
                  {event.status === 'ASSESSED' && event.assessmentDecision ? (
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          event.assessmentDecision === 'IMPACT_ESCALATED'
                            ? 'error'
                            : 'secondary'
                        }
                      >
                        {decisionLabel(event.assessmentDecision)}
                      </Badge>
                      {event.assessmentCreatedAt ? (
                        <span className="text-muted-foreground text-xs">
                          {assessedOnLabel(event.assessmentCreatedAt)}
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <StatusBadge
                      tone={ASSET_OOT_EVENT_STATUS.tone(event.status)}
                    >
                      {ASSET_OOT_EVENT_STATUS.label(event.status)}
                    </StatusBadge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableFrame>
      )}
    </section>
  )
}

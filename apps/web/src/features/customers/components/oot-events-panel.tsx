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

const DECISION_LABELS: Record<string, string> = {
  NO_IMPACT: 'Sem impacto',
  IMPACT_CONTAINED: 'Impacto contido',
  IMPACT_ESCALATED: 'Impacto escalado',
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
          Fora de tolerância (as-found) — avaliação de impacto do cliente
        </h3>
        <p className="text-muted-foreground text-xs">
          Eventos gerados na aprovação de certificados reprovados na condição
          "como recebido". A avaliação de impacto é registrada pelo cliente no
          portal.
        </p>
      </div>
      {isLoading ? (
        <TableState
          role="status"
          aria-label="Carregando eventos"
          className="space-y-2 p-4"
        >
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </TableState>
      ) : events.length === 0 ? (
        <TableState className="p-4 text-muted-foreground text-sm">
          Nenhum evento fora de tolerância registrado para este cliente.
        </TableState>
      ) : (
        <TableFrame label="Eventos fora de tolerância" density="rich">
          <TableHeader>
            <TableRow>
              <TableHead>Instrumento</TableHead>
              <TableHead>Calibração</TableHead>
              <TableHead>Detectado em</TableHead>
              <TableHead>Avaliação do cliente</TableHead>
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
                        {DECISION_LABELS[event.assessmentDecision] ??
                          event.assessmentDecision}
                      </Badge>
                      {event.assessmentCreatedAt ? (
                        <span className="text-muted-foreground text-xs">
                          em {formatInstant(event.assessmentCreatedAt, 'date')}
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

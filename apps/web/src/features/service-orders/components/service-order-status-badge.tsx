import {
  SERVICE_ORDER_QUOTE_STATUS,
  SERVICE_ORDER_STATUS,
  type ServiceOrderQuoteStatus,
  type ServiceOrderStatus,
} from '@calibra-facil/shared'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { STATUS_HELP } from '@/lib/status-help'

export function ServiceOrderStatusBadge({
  status,
  appearance = 'pill',
  className,
}: {
  status: ServiceOrderStatus
  appearance?: 'pill' | 'plain'
  className?: string
}) {
  return (
    <StatusBadge
      appearance={appearance}
      glyph={SERVICE_ORDER_STATUS.glyph(status)}
      tone={SERVICE_ORDER_STATUS.tone(status)}
      description={STATUS_HELP.serviceOrder[status]}
      className={className}
    >
      {SERVICE_ORDER_STATUS.label(status)}
    </StatusBadge>
  )
}

export function ServiceOrderQuoteStatusBadge({
  status,
  className,
}: {
  status: ServiceOrderQuoteStatus
  className?: string
}) {
  return (
    <StatusBadge
      glyph={SERVICE_ORDER_QUOTE_STATUS.glyph(status)}
      tone={SERVICE_ORDER_QUOTE_STATUS.tone(status)}
      description={STATUS_HELP.serviceOrderQuote[status]}
      className={className}
    >
      {SERVICE_ORDER_QUOTE_STATUS.label(status)}
    </StatusBadge>
  )
}

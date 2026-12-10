import { Link } from '@tanstack/react-router'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Alert02Icon,
  Calendar03Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  File02Icon,
  Notification01Icon,
  UserAdd02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { formatInstant } from '@calibra-facil/shared/format'

interface Notification {
  id: number
  type: string
  priority: string
  status: string
  title: string
  message: string
  actionUrl?: string | null
  createdAt: string
}

interface NotificationItemProps {
  notification: Notification
  onClick?: () => void
}

const notificationIcons = {
  JOB_SUBMITTED_FOR_REVIEW: File02Icon,
  JOB_APPROVED: CheckmarkCircle02Icon,
  JOB_REJECTED: CancelCircleIcon,
  JOB_ASSIGNED: UserAdd02Icon,
  CERTIFICATE_READY: File02Icon,
  CERTIFICATE_AMENDED: Alert02Icon,
  ASSET_DUE_FOR_RECALIBRATION: Calendar03Icon,
  STANDARD_EXPIRING: Alert02Icon,
  STANDARD_EXPIRED: Alert02Icon,
  JOB_OVERDUE: Alert02Icon,
  NC_CREATED: Alert02Icon,
  NC_ESCALATED_TO_CAPA: Alert02Icon,
  COMPETENCE_EXPIRING: Calendar03Icon,
  COMPETENCE_EXPIRED: Alert02Icon,
  COMPETENCE_REQUESTED: UserAdd02Icon,
  COMPETENCE_APPROVED: CheckmarkCircle02Icon,
} as const

// What the event means for the lab, painted through the shared status tones.
const notificationTones: Record<string, SignalTone> = {
  JOB_SUBMITTED_FOR_REVIEW: 'info',
  JOB_APPROVED: 'ok',
  JOB_REJECTED: 'critical',
  JOB_ASSIGNED: 'info',
  CERTIFICATE_READY: 'ok',
  CERTIFICATE_AMENDED: 'warning',
  ASSET_DUE_FOR_RECALIBRATION: 'warning',
  STANDARD_EXPIRING: 'warning',
  STANDARD_EXPIRED: 'critical',
  JOB_OVERDUE: 'critical',
  NC_CREATED: 'warning',
  NC_ESCALATED_TO_CAPA: 'critical',
  COMPETENCE_EXPIRING: 'warning',
  COMPETENCE_EXPIRED: 'critical',
  COMPETENCE_REQUESTED: 'info',
  COMPETENCE_APPROVED: 'ok',
}

export function NotificationItem({
  notification,
  onClick,
}: NotificationItemProps) {
  const icon =
    Object.entries(notificationIcons).find(
      ([type]) => type === notification.type,
    )?.[1] ?? Notification01Icon
  const tone = notificationTones[notification.type] ?? 'neutral'
  const isUnread = notification.status === 'UNREAD'

  const timeAgo = formatDistanceToNow(new Date(notification.createdAt), {
    addSuffix: true,
    locale: ptBR,
  })

  const content = (
    <div
      className={cn(
        'group flex items-start gap-3 rounded-lg px-3 py-3 transition-colors motion-reduce:transition-none hover:bg-accent/60',
      )}
    >
      <div
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background',
          STATUS_TONE[tone].icon,
        )}
      >
        <HugeiconsIcon icon={icon} className="size-4" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              'text-sm leading-snug',
              isUnread ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {notification.title}
          </p>
          {isUnread && (
            <span
              aria-hidden
              className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
            />
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {notification.message}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          <time
            dateTime={notification.createdAt}
            title={formatInstant(notification.createdAt, 'date-time')}
          >
            {timeAgo}
          </time>
          {isUnread && <span className="sr-only">Não lida</span>}
          {(notification.priority === 'HIGH' ||
            notification.priority === 'URGENT') && (
            <StatusBadge tone="critical">
              {notification.priority === 'URGENT'
                ? 'Urgente'
                : 'Alta prioridade'}
            </StatusBadge>
          )}
        </div>
      </div>
    </div>
  )

  if (notification.actionUrl) {
    return (
      <Link
        to={notification.actionUrl}
        onClick={onClick}
        className="block rounded-lg focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
      >
        {content}
      </Link>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
    >
      {content}
    </button>
  )
}

import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { dateFnsLocale } from '@calibra-facil/ui/date-fns-locale'
import {
  BellIcon,
  CalendarDaysIcon,
  CircleCheckIcon,
  CircleXIcon,
  FileTextIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  type LucideIcon,
} from 'lucide-react'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { formatInstant } from '@calibra-facil/shared/format'
import type { LabNotificationContent } from '@calibra-facil/contracts/notification-content'
import { notificationText } from './notification-text'

interface Notification {
  id: number
  type: string
  priority: string
  status: string
  content: LabNotificationContent
  actionUrl?: string | null
  createdAt: string
}

interface NotificationItemProps {
  notification: Notification
  onClick?: () => void
}

const notificationIcons = {
  JOB_SUBMITTED_FOR_REVIEW: FileTextIcon,
  JOB_APPROVED: CircleCheckIcon,
  JOB_REJECTED: CircleXIcon,
  JOB_ASSIGNED: UserPlusIcon,
  CERTIFICATE_READY: FileTextIcon,
  CERTIFICATE_ISSUED: FileTextIcon,
  CERTIFICATE_AMENDED: TriangleAlertIcon,
  SERVICE_ORDER_QUOTE_APPROVED: CircleCheckIcon,
  SERVICE_ORDER_QUOTE_REJECTED: CircleXIcon,
  ASSET_DUE_FOR_RECALIBRATION: CalendarDaysIcon,
  STANDARD_EXPIRING: TriangleAlertIcon,
  STANDARD_EXPIRED: TriangleAlertIcon,
  JOB_OVERDUE: TriangleAlertIcon,
  NC_CREATED: TriangleAlertIcon,
  NC_ESCALATED_TO_CAPA: TriangleAlertIcon,
  COMPETENCE_EXPIRING: CalendarDaysIcon,
  COMPETENCE_EXPIRED: TriangleAlertIcon,
  COMPETENCE_REQUESTED: UserPlusIcon,
  COMPETENCE_APPROVED: CircleCheckIcon,
} as const

const notificationTones: Record<string, SignalTone> = {
  JOB_SUBMITTED_FOR_REVIEW: 'info',
  JOB_APPROVED: 'ok',
  JOB_REJECTED: 'critical',
  JOB_ASSIGNED: 'info',
  CERTIFICATE_READY: 'ok',
  CERTIFICATE_ISSUED: 'ok',
  CERTIFICATE_AMENDED: 'warning',
  SERVICE_ORDER_QUOTE_APPROVED: 'ok',
  SERVICE_ORDER_QUOTE_REJECTED: 'warning',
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

export function notificationVisual(type: string): {
  icon: LucideIcon
  tone: SignalTone
} {
  const icon =
    Object.entries(notificationIcons).find(([entry]) => entry === type)?.[1] ??
    BellIcon
  return { icon, tone: notificationTones[type] ?? 'neutral' }
}

export function NotificationItem({
  notification,
  onClick,
}: NotificationItemProps) {
  const { icon: Icon, tone } = notificationVisual(notification.type)
  const isUnread = notification.status === 'UNREAD'

  const timeAgo = formatDistanceToNow(new Date(notification.createdAt), {
    addSuffix: true,
    locale: dateFnsLocale(),
  })

  const content = (
    <div
      className={cn(
        'group flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors motion-reduce:transition-none hover:bg-accent/60',
      )}
    >
      <div
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background',
          STATUS_TONE[tone].icon,
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              'text-sm leading-snug',
              isUnread ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {notificationText(notification.content).title}
          </p>
          {isUnread && (
            <span
              aria-hidden
              className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
            />
          )}
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">
          {notificationText(notification.content).message}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <time
            dateTime={notification.createdAt}
            title={formatInstant(notification.createdAt, 'date-time')}
          >
            {timeAgo}
          </time>
          {isUnread && <span className="sr-only">{t`Não lida`}</span>}
          {notification.priority === 'URGENT' && (
            <StatusBadge tone="critical">{t`Urgente`}</StatusBadge>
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

export function openNotificationCenter() {
  if (typeof document === 'undefined') return
  const trigger = document.querySelector('[data-notification-center-trigger]')
  if (trigger instanceof HTMLElement) {
    trigger.focus()
    trigger.click()
  }
}

export function NotificationNoticeRow({
  notification,
  onOpen,
}: {
  notification: Notification
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(false)
  const isUnread = notification.status === 'UNREAD'
  const timeAgo = formatDistanceToNow(new Date(notification.createdAt), {
    addSuffix: true,
    locale: dateFnsLocale(),
  })
  const bodyId = `notice-${notification.id}-body`
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setOpen((current) => !current)
          if (!open) onOpen?.()
        }}
        className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2 text-left text-sm outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none"
      >
        <span
          aria-hidden
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            isUnread ? 'bg-primary' : 'bg-transparent',
          )}
        />
        <span
          className={cn(
            'min-w-0 max-w-1/2 shrink-0 truncate',
            isUnread ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          {notificationText(notification.content).title}
        </span>
        {open ? (
          <span className="min-w-0 flex-1" />
        ) : (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {notificationText(notification.content).message}
          </span>
        )}
        {notification.priority === 'URGENT' ? (
          <StatusBadge tone="critical" className="shrink-0">
            {t`Urgente`}
          </StatusBadge>
        ) : null}
        <time
          dateTime={notification.createdAt}
          title={formatInstant(notification.createdAt, 'date-time')}
          className="shrink-0 text-muted-foreground text-xs tabular-nums"
        >
          {timeAgo}
        </time>
        {isUnread ? (
          <span className="sr-only">
            {', '}
            {t`não lida`}
          </span>
        ) : null}
      </button>
      <div
        id={bodyId}
        hidden={!open}
        className="flex flex-col items-start gap-2 px-4 pb-3 ps-8 text-muted-foreground text-sm"
      >
        <p className="text-pretty">
          {notificationText(notification.content).message}
        </p>
        {notification.actionUrl ? (
          <Link
            to={notification.actionUrl}
            className={buttonVariants({ variant: 'outline', size: 'xs' })}
          >
            {t`Abrir`}
          </Link>
        ) : null}
      </div>
    </div>
  )
}

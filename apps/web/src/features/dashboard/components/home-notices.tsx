import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { t } from '@lingui/core/macro'
import { dateFnsLocale } from '@calibra-facil/ui/date-fns-locale'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Card } from '@calibra-facil/ui/card'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'

import { notificationKeys } from '@/features/notifications/keys'
import { openNotificationCenter } from '@/features/notifications/notification-item'
import {
  useNotificationCenterData,
  useUnreadNotificationsData,
} from '@/features/notifications/queries'
import { calibraApi } from '@/utils/api'

const NOTICES_SHOWN = 5

/**
 * Avisos: the latest notifications, inside the home (spec §2.1: the
 * notifications are the inbox). Each notice leads with what it is about (the
 * message: "Laticínios … enviou a solicitação #5"), so five notices of one
 * event type stay apart in the narrow column; the event type and the time sit
 * under it. A click shows the link and marks it read, as the bell does. The bell keeps the full history: the same reads and cache keys
 * as its popover, so opening one refreshes the other.
 */
export function HomeNotices({
  organizationKey,
  enabled,
}: {
  organizationKey: string
  enabled: boolean
}) {
  const queryClient = useQueryClient()
  const inbox = useNotificationCenterData({
    organizationKey,
    enabled,
    page: 1,
    unreadOnly: false,
  })
  const unread = useUnreadNotificationsData({ organizationKey, enabled })
  const markRead = useMutation({
    mutationFn: (ids: number[]) =>
      calibraApi.notifications.markRead({ body: { notificationIds: ids } }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: notificationKeys.organization(organizationKey),
      }),
    onError: () =>
      toast.error(
        t`Não foi possível marcar a notificação como lida. Tente novamente.`,
      ),
  })

  const notices = (inbox.data?.data ?? []).slice(0, NOTICES_SHOWN)
  const unreadCount = unread.data?.count ?? 0
  const headingId = 'home-notices'

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center gap-2">
        <h2 id={headingId} className="text-sm font-semibold">
          {t`Avisos`}
        </h2>
        {unreadCount > 0 ? (
          <span className="text-sm text-muted-foreground tabular-nums">
            {unreadCount}
            <span className="sr-only"> {t`não lidos`}</span>
          </span>
        ) : null}
      </div>
      {inbox.isPending && enabled ? (
        <Card size="sm" aria-busy="true" className="gap-3 p-4">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </Card>
      ) : inbox.isError ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar os avisos agora.`}
        </p>
      ) : notices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t`Nenhum aviso por aqui.`}</p>
      ) : (
        <Card size="sm" className="overflow-hidden">
          <ul className="divide-y">
            {notices.map((notification) => (
              <li key={notification.id}>
                <HomeNoticeRow
                  notification={notification}
                  onOpen={() => {
                    if (notification.status === 'UNREAD' && !markRead.isPending)
                      markRead.mutate([notification.id])
                  }}
                />
              </li>
            ))}
          </ul>
          <div className="flex border-t px-2 py-1">
            <Button
              variant="ghost"
              size="sm"
              className="ms-auto text-muted-foreground hover:text-foreground"
              onClick={openNotificationCenter}
            >
              {t`Ver todos no sino`}
            </Button>
          </div>
        </Card>
      )}
    </section>
  )
}

type HomeNotice = {
  id: number
  priority: string
  status: string
  title: string
  message: string
  actionUrl?: string | null
  createdAt: string
}

/**
 * One notice: the message first (two lines at most), then the event type
 * and the time, muted. Opening it marks it read and offers the link.
 */
function HomeNoticeRow({
  notification,
  onOpen,
}: {
  notification: HomeNotice
  onOpen: () => void
}) {
  const [open, setOpen] = useState(false)
  const isUnread = notification.status === 'UNREAD'
  const timeAgo = formatDistanceToNow(new Date(notification.createdAt), {
    addSuffix: true,
    locale: dateFnsLocale(),
  })
  const bodyId = `home-notice-${notification.id}-body`
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setOpen((current) => !current)
          if (!open) onOpen()
        }}
        className="flex min-h-11 w-full items-start gap-2.5 px-4 py-2.5 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none"
      >
        <span
          aria-hidden
          className={cn(
            'mt-2 size-1.5 shrink-0 rounded-full',
            isUnread ? 'bg-primary' : 'bg-transparent',
          )}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              'text-sm text-pretty',
              open ? undefined : 'line-clamp-2',
              isUnread ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {notification.message}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">{notification.title}</span>
            <span aria-hidden>·</span>
            <time
              dateTime={notification.createdAt}
              title={formatInstant(notification.createdAt, 'date-time')}
              className="shrink-0 tabular-nums"
            >
              {timeAgo}
            </time>
          </span>
        </span>
        {notification.priority === 'URGENT' ? (
          <StatusBadge tone="critical" className="shrink-0">
            {t`Urgente`}
          </StatusBadge>
        ) : null}
        {isUnread ? <span className="sr-only">{t`, não lida`}</span> : null}
      </button>
      <div
        id={bodyId}
        hidden={!open}
        className="flex flex-col items-start gap-2 px-4 pb-3 ps-8 text-sm text-muted-foreground"
      >
        {notification.actionUrl ? (
          <Link
            to={notification.actionUrl}
            className={buttonVariants({ variant: 'outline', size: 'xs' })}
          >
            {t`Abrir`}
          </Link>
        ) : (
          <p>{t`Este aviso não tem página vinculada.`}</p>
        )}
      </div>
    </div>
  )
}

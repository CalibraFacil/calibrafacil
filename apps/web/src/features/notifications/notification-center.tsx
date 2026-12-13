import { plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BellIcon, CircleCheckIcon, SettingsIcon } from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { NotificationItem } from './notification-item'
import {
  useNotificationCenterData,
  useUnreadNotificationsData,
} from './queries'
import { useDesktopNotificationBridge } from './desktop-bridge'
import { isDesktopRuntime } from '@/runtime/desktop'
import { Button } from '@calibra-facil/ui/button'
import { Badge } from '@calibra-facil/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
  PopoverDescription,
} from '@calibra-facil/ui/popover'
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@calibra-facil/ui/tabs'
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@calibra-facil/ui/empty'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Separator } from '@calibra-facil/ui/separator'
import { Spinner } from '@calibra-facil/ui/spinner'
import { calibraApi } from '@/utils/api'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { notificationKeys } from '@/features/notifications/keys'

/**
 * `indicator`: `count` puts the unread number on the bell; `dot` (the lab
 * shell's rail, spec §2.1: numbers live in the views panel, the rail only
 * signals) shows a dot and keeps the number in the name and tooltip.
 */
export function NotificationCenter({
  indicator = 'count',
}: {
  indicator?: 'count' | 'dot'
} = {}) {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  // Remount the inbox when its scope changes, including any pending UI state.
  return (
    <ScopedNotificationCenter
      key={`${activeOrganizationId}:${isContextSwitching}`}
      organizationKey={activeOrganizationId ?? 'no-org'}
      enabled={Boolean(activeOrganizationId) && !isContextSwitching}
      indicator={indicator}
    />
  )
}

function ScopedNotificationCenter({
  organizationKey,
  enabled,
  indicator,
}: {
  organizationKey: string
  enabled: boolean
  indicator: 'count' | 'dot'
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()
  const count = useUnreadNotificationsData({ organizationKey, enabled })
  // Mirrors the same feed to the OS taskbar badge and native notifications.
  // Scoped here so it starts and stops with the organization the centre is
  // showing — a badge counting another tenant's unread would be worse than no
  // badge at all.
  useDesktopNotificationBridge({
    enabled: enabled && isDesktopRuntime(),
    organizationKey,
  })
  const inbox = useNotificationCenterData({
    organizationKey,
    enabled: enabled && isOpen,
    page,
    unreadOnly: filter === 'unread',
  })
  const unreadCount = enabled ? (count.data?.count ?? 0) : 0
  const notifications = inbox.data?.data ?? []
  const pagination = inbox.data?.pagination
  const rangeStart = pagination ? (page - 1) * pagination.limit + 1 : 0
  const rangeEnd = pagination
    ? Math.min(page * pagination.limit, pagination.total)
    : 0
  const rangeTotal = pagination?.total ?? 0
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: notificationKeys.organization(organizationKey),
    })
  const markRead = useMutation({
    mutationFn: (ids: number[]) =>
      calibraApi.notifications.markRead({ body: { notificationIds: ids } }),
    onSuccess: async () => {
      setPage(1)
      await refresh()
    },
    onError: () =>
      toast.error(
        t`Não foi possível marcar a notificação como lida. Tente novamente.`,
      ),
  })
  const markAll = useMutation({
    mutationFn: () => calibraApi.notifications.markAllRead(),
    onSuccess: async () => {
      setPage(1)
      await refresh()
      toast.success(t`Todas as notificações foram marcadas como lidas.`)
    },
    onError: () =>
      toast.error(
        t`Não foi possível marcar as notificações como lidas. Tente novamente.`,
      ),
  })
  const busy = markRead.isPending || markAll.isPending

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open)
        if (!open) setPage(1)
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            data-notification-center-trigger=""
            disabled={!enabled}
            aria-label={
              unreadCount > 0
                ? plural(unreadCount, {
                    0: 'Notificações, 0 não lidas',
                    one: 'Notificações, # não lida',
                    other: 'Notificações, # não lidas',
                  })
                : t`Notificações`
            }
            title={
              indicator === 'dot' && unreadCount > 0
                ? plural(unreadCount, {
                    0: '0 não lidas',
                    one: '# não lida',
                    other: '# não lidas',
                  })
                : undefined
            }
          />
        }
      >
        <BellIcon aria-hidden="true" />
        {unreadCount > 0 && indicator === 'dot' ? (
          <span
            aria-hidden="true"
            data-slot="notification-dot"
            className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand ring-2 ring-sidebar"
          />
        ) : null}
        {unreadCount > 0 && indicator === 'count' && (
          <Badge
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-4 px-1 text-[10px] tabular-nums ring-2 ring-background sm:h-4 sm:min-w-4"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </Badge>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        className="flex max-h-[min(44rem,var(--available-height))] w-[min(28rem,calc(100vw-1rem))] gap-0 overflow-hidden rounded-xl p-0 shadow-xl motion-reduce:animate-none"
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5">
          <div className="flex flex-col gap-1">
            <PopoverTitle className="text-lg font-semibold tracking-tight">
              {t`Notificações`}
            </PopoverTitle>
            <PopoverDescription className="text-xs leading-relaxed">
              {t`Acompanhe o que acontece no laboratório.`}
            </PopoverDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t`Preferências de notificação`}
            render={
              <Link
                to="/dashboard/settings/notifications"
                onClick={() => setIsOpen(false)}
              />
            }
          >
            <SettingsIcon aria-hidden="true" />
          </Button>
        </div>
        <Tabs
          value={filter}
          onValueChange={(value) => {
            setFilter(String(value))
            setPage(1)
          }}
          className="min-h-0 gap-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3">
            <TabsList variant="underline" aria-label={t`Filtrar notificações`}>
              <TabsTrigger value="all">{t`Todas`}</TabsTrigger>
              <TabsTrigger value="unread">
                {t`Não lidas`}
                {unreadCount > 0 && (
                  <Badge variant="secondary" className="px-1.5 tabular-nums">
                    {unreadCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              disabled={!unreadCount || busy || !enabled}
              onClick={() => markAll.mutate()}
            >
              {markAll.isPending ? (
                <Spinner />
              ) : (
                <CircleCheckIcon aria-hidden="true" data-icon="inline-start" />
              )}
              {t`Marcar todas como lidas`}
            </Button>
          </div>
          <Separator />
          {['all', 'unread'].map((value) => (
            <TabsContent
              key={value}
              value={value}
              className="min-h-0 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
            >
              {inbox.isPending ? (
                <div role="status" className="flex flex-col gap-5 p-5">
                  <span className="sr-only">{t`Carregando notificações`}</span>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex gap-3">
                      <Skeleton className="size-9 shrink-0 rounded-lg" />
                      <div className="flex flex-1 flex-col gap-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : inbox.isError ? (
                <div className="p-5">
                  <Alert>
                    <AlertDescription>
                      {t`Não foi possível carregar as notificações.`}
                    </AlertDescription>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      disabled={inbox.isFetching}
                      onClick={() => void inbox.refetch()}
                    >
                      {t`Tentar novamente`}
                    </Button>
                  </Alert>
                </div>
              ) : notifications.length === 0 ? (
                <Empty className="min-h-64 px-6 py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      {filter === 'unread' ? (
                        <CircleCheckIcon aria-hidden="true" />
                      ) : (
                        <BellIcon aria-hidden="true" />
                      )}
                    </EmptyMedia>
                    <EmptyTitle>
                      {filter === 'unread'
                        ? t`Tudo em dia`
                        : t`Nenhuma notificação por aqui`}
                    </EmptyTitle>
                    <EmptyDescription>
                      {filter === 'unread'
                        ? t`Você já leu todas as notificações. Novas atualizações aparecerão aqui.`
                        : t`Atualizações de calibrações, certificados e prazos aparecerão aqui.`}
                    </EmptyDescription>
                  </EmptyHeader>
                  {filter === 'unread' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFilter('all')
                        setPage(1)
                      }}
                    >
                      {t`Ver todas`}
                    </Button>
                  )}
                </Empty>
              ) : (
                <ul
                  className="flex flex-col gap-1 p-2"
                  aria-label={t`Notificações`}
                >
                  {notifications.map((notification) => (
                    <li key={notification.id}>
                      <NotificationItem
                        notification={notification}
                        onClick={() => {
                          if (
                            notification.status === 'UNREAD' &&
                            !busy &&
                            enabled
                          )
                            markRead.mutate([notification.id])
                          if (notification.actionUrl) setIsOpen(false)
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          ))}
        </Tabs>
        <Separator />
        <div className="flex shrink-0 items-center justify-between gap-3 bg-muted/30 px-5 py-3">
          <p
            role="status"
            className="text-xs text-muted-foreground tabular-nums"
          >
            {pagination && pagination.total > 0
              ? t`${rangeStart}–${rangeEnd} de ${rangeTotal}`
              : t`Sua caixa de entrada`}
          </p>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={page === 1 || inbox.isFetching || busy}
              onClick={() => setPage((current) => current - 1)}
            >
              {t`Anterior`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={
                !pagination ||
                page >= pagination.totalPages ||
                inbox.isFetching ||
                busy
              }
              onClick={() => setPage((current) => current + 1)}
            >
              {t`Próxima`}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

import { plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { formatDistanceToNow } from 'date-fns'
import {
  ArrowLeftIcon,
  BellIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  InboxIcon,
  SettingsIcon,
} from 'lucide-react'

import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { dateFnsLocale } from '@calibra-facil/ui/date-fns-locale'
import { EmptyState } from '@calibra-facil/ui/empty'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SplitView, useListNavigation } from '@calibra-facil/ui/split-view'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'
import type { NotificationSummary } from '@calibra-facil/client-runtime'

import { ListHeader } from '@/components/list/list-header'
import { SavedViewTabs } from '@/components/list/saved-view-tabs'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'
import { calibraApi } from '@/utils/api'

import { notificationKeys } from './keys'
import { notificationVisual } from './notification-item'
import { useUnreadNotificationsData } from './queries'

export type InboxFilter = 'all' | 'unread'

export type InboxSearch = { filter?: InboxFilter; item?: number }

const PAGE_SIZE = 30

export function validateInboxSearch(
  search: Record<string, unknown>,
): InboxSearch {
  const filter = search.filter === 'unread' ? 'unread' : undefined
  const raw = search.item
  const item =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && /^\d+$/.test(raw)
        ? Number(raw)
        : undefined
  return {
    ...(filter ? { filter } : {}),
    ...(item !== undefined && Number.isSafeInteger(item) ? { item } : {}),
  }
}

function timeAgo(iso: string) {
  return formatDistanceToNow(new Date(iso), {
    addSuffix: true,
    locale: dateFnsLocale(),
  })
}

export function InboxPage({
  filter,
  item,
  onChange,
}: {
  filter: InboxFilter
  item: number | undefined
  onChange: (next: InboxSearch, options?: { replace?: boolean }) => void
}) {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const organizationKey = activeOrganizationId ?? 'no-org'
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const queryClient = useQueryClient()
  const singleKeys = useSingleKeyShortcuts()
  const [page, setPage] = useState(1)
  const unreadOnly = filter === 'unread'

  const unread = useUnreadNotificationsData({ organizationKey, enabled })
  const unreadCount = unread.data?.count ?? 0
  const inbox = useQuery({
    queryKey: notificationKeys.inbox(organizationKey, {
      page,
      unreadOnly,
    }),
    queryFn: () =>
      calibraApi.notifications.listRecent({
        query: {
          page,
          limit: PAGE_SIZE,
          ...(unreadOnly ? { status: 'UNREAD' as const } : {}),
        },
      }),
    enabled,
    staleTime: 5_000,
  })
  const notifications = inbox.data?.data ?? []
  const pagination = inbox.data?.pagination
  const totalPages = pagination?.totalPages ?? 1
  const [readHere, setReadHere] = useState<ReadonlySet<number>>(new Set())

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: notificationKeys.organization(organizationKey),
    })
  const markRead = useMutation({
    mutationFn: (ids: number[]) =>
      calibraApi.notifications.markRead({ body: { notificationIds: ids } }),
    onSuccess: () => refresh(),
    onError: (_error, ids) => {
      setReadHere((previous) => {
        const next = new Set(previous)
        for (const id of ids) next.delete(id)
        return next
      })
      toast.error(
        t`Não foi possível marcar a notificação como lida. Tente novamente.`,
      )
    },
  })
  const markAll = useMutation({
    mutationFn: () => calibraApi.notifications.markAllRead(),
    onSuccess: async () => {
      await refresh()
      toast.success(t`Todas as notificações foram marcadas como lidas.`)
    },
    onError: () =>
      toast.error(
        t`Não foi possível marcar as notificações como lidas. Tente novamente.`,
      ),
  })

  const isUnread = (notification: NotificationSummary) =>
    notification.status === 'UNREAD' && !readHere.has(notification.id)

  const select = (id: number, replace = false) => {
    const notification = notifications.find((entry) => entry.id === id)
    if (notification && isUnread(notification) && enabled) {
      setReadHere((previous) => new Set(previous).add(id))
      markRead.mutate([id])
    }
    onChange({ ...(unreadOnly ? { filter } : {}), item: id }, { replace })
  }

  const ids = notifications.map((entry) => String(entry.id))
  const navigation = useListNavigation({
    ids,
    selectedId: item === undefined ? null : String(item),
    onSelect: (id) => select(Number(id), true),
    label: t`Notificações`,
    global: singleKeys,
  })
  const selected = notifications.find((entry) => entry.id === item)

  const tabs = [
    { value: 'all' as const, label: t`Todas` },
    {
      value: 'unread' as const,
      label: t`Não lidas`,
      ...(unreadCount > 0 ? { count: unreadCount } : {}),
    },
  ]

  const list = inbox.isPending ? (
    <div role="status" className="flex flex-col gap-4 p-4">
      <span className="sr-only">{t`Carregando notificações`}</span>
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  ) : inbox.isError ? (
    <EmptyState
      size="sm"
      icon={BellIcon}
      title={t`Não foi possível carregar as notificações.`}
      description={t`Verifique a conexão e tente de novo.`}
      primaryAction={{
        label: t`Tentar novamente`,
        onClick: () => void inbox.refetch(),
        disabled: inbox.isFetching,
      }}
    />
  ) : notifications.length === 0 ? (
    unreadOnly ? (
      <EmptyState
        size="sm"
        icon={CircleCheckIcon}
        title={t`Tudo em dia`}
        description={t`Você já leu todas as notificações.`}
        primaryAction={{
          label: t`Ver todas`,
          onClick: () => onChange({}),
        }}
      />
    ) : (
      <EmptyState
        size="sm"
        icon={InboxIcon}
        title={t`Nenhuma notificação por aqui`}
        description={t`Atualizações de calibrações, certificados e prazos aparecerão aqui.`}
        primaryAction={{
          label: t`Preferências de notificação`,
          render: <Link to="/dashboard/settings/notifications" />,
        }}
      />
    )
  ) : (
    <div className="flex flex-col">
      <ul {...navigation.listProps} className="flex flex-col p-1.5">
        {notifications.map((notification) => {
          const { icon: Icon, tone } = notificationVisual(notification.type)
          const unreadRow = isUnread(notification)
          const id = String(notification.id)
          return (
            <li
              key={notification.id}
              {...navigation.getItemProps(id)}
              className={cn(
                'flex gap-3 rounded-lg px-2.5 py-2.5',
                navigation.itemClassName(item === notification.id),
              )}
            >
              <span
                className={cn(
                  'mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border bg-background',
                  STATUS_TONE[tone].icon,
                )}
              >
                <Icon aria-hidden className="size-3.5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate text-sm',
                      unreadRow ? 'font-medium' : 'text-muted-foreground',
                    )}
                  >
                    {notification.title}
                  </span>
                  <time
                    dateTime={notification.createdAt}
                    className="shrink-0 text-muted-foreground text-xs tabular-nums"
                  >
                    {timeAgo(notification.createdAt)}
                  </time>
                </span>
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-muted-foreground text-xs">
                    {notification.message}
                  </span>
                  {unreadRow ? (
                    <>
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full bg-brand"
                      />
                      <span className="sr-only">{t`Não lida`}</span>
                    </>
                  ) : null}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
          <p className="text-muted-foreground text-xs tabular-nums">
            {t`Página ${page} de ${totalPages}`}
          </p>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={page === 1 || inbox.isFetching}
              onClick={() => setPage((current) => current - 1)}
            >
              {t`Anterior`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={page >= pagination.totalPages || inbox.isFetching}
              onClick={() => setPage((current) => current + 1)}
            >
              {t`Próxima`}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )

  const detail = selected ? (
    <NotificationReader
      notification={selected}
      onBack={() => onChange(unreadOnly ? { filter } : {})}
    />
  ) : (
    <EmptyState
      className="h-full"
      icon={InboxIcon}
      title={t`Nenhuma notificação selecionada`}
      description={t`Escolha uma notificação na lista para lê-la aqui.`}
    />
  )

  return (
    <div className="-mx-(--page-gutter) -mt-6 -mb-10 flex h-[calc(100svh-3rem)] min-h-0 flex-col md:h-svh lg:-mt-8">
      <KeyboardShortcuts
        shortcuts={[
          {
            id: 'inbox.next',
            binding: { keys: ['j'] },
            label: t`Próxima notificação`,
            group: t`Caixa de entrada`,
          },
          {
            id: 'inbox.previous',
            binding: { keys: ['k'] },
            label: t`Notificação anterior`,
            group: t`Caixa de entrada`,
          },
        ]}
      />
      <div className="flex flex-col gap-3 border-b px-(--page-gutter) pt-6 pb-3 lg:pt-8">
        <ListHeader
          title={t`Caixa de entrada`}
          media={<InboxIcon aria-hidden />}
          facts={
            unreadCount > 0
              ? [
                  {
                    id: 'unread',
                    tone: 'info',
                    label: plural(unreadCount, {
                      0: 'Nenhuma não lida',
                      one: '# não lida',
                      other: '# não lidas',
                    }),
                    onSelect: () => onChange({ filter: 'unread' }),
                  },
                ]
              : []
          }
          description={t`Avisos de calibrações, certificados e prazos do laboratório.`}
          primaryAction={
            <Button
              variant="outline"
              disabled={!unreadCount || markAll.isPending || !enabled}
              onClick={() => markAll.mutate()}
            >
              <CircleCheckIcon aria-hidden />
              {t`Marcar todas como lidas`}
            </Button>
          }
          secondaryActions={[
            {
              label: t`Preferências de notificação`,
              icon: SettingsIcon,
              render: <Link to="/dashboard/settings/notifications" />,
            },
          ]}
        />
        <SavedViewTabs
          label={t`Filtrar notificações`}
          value={filter}
          onValueChange={(next: InboxFilter) => {
            setPage(1)
            onChange(next === 'unread' ? { filter: next } : {})
          }}
          views={tabs}
        />
      </div>
      <SplitView
        className="min-h-0 flex-1"
        listWidth="380px"
        listLabel={t`Notificações`}
        detailLabel={t`Notificação`}
        mobilePane={selected ? 'detail' : 'list'}
        list={list}
        detail={detail}
      />
    </div>
  )
}

function NotificationReader({
  notification,
  onBack,
}: {
  notification: NotificationSummary
  onBack: () => void
}) {
  const { icon: Icon, tone } = notificationVisual(notification.type)
  const when = formatInstant(notification.createdAt, 'date-time')
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-5 px-(--page-gutter) py-6 md:px-8">
      <Button
        variant="ghost"
        size="sm"
        className="-ms-2 self-start md:hidden"
        onClick={onBack}
      >
        <ArrowLeftIcon aria-hidden />
        {t`Notificações`}
      </Button>
      <header className="flex items-start gap-3">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg border bg-background',
            STATUS_TONE[tone].icon,
          )}
        >
          <Icon aria-hidden className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold text-lg leading-snug tracking-tight">
            {notification.title}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
            <time dateTime={notification.createdAt}>{when}</time>
            <span aria-hidden>·</span>
            <span>{timeAgo(notification.createdAt)}</span>
            {notification.priority === 'URGENT' ? (
              <StatusBadge tone="critical">{t`Urgente`}</StatusBadge>
            ) : null}
          </p>
        </div>
      </header>
      <p className="text-pretty text-sm leading-relaxed">
        {notification.message}
      </p>
      {notification.actionUrl ? (
        <div>
          <Button render={<Link to={notification.actionUrl} />}>
            <ExternalLinkIcon aria-hidden />
            {t`Abrir registro`}
          </Button>
        </div>
      ) : null}
    </article>
  )
}

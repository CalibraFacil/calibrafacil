import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { NotificationSummary } from '@calibra-facil/client-runtime'

import { calibraApi } from '@/utils/api'
import { unreadNotificationsQueryOptions } from './queries'
import { notificationKeys } from '@/features/notifications/keys'
import { notificationText } from './notification-text'

const PUBLISHED_ENTRY_LIMIT = 20

export function toPublishedEntries(notifications: NotificationSummary[]) {
  return notifications.slice(0, PUBLISHED_ENTRY_LIMIT).map((notification) => ({
    id: notification.id,
    ...notificationText(notification.content),
    status: notification.status,
    actionUrl: notification.actionUrl ?? null,
  }))
}

export function useDesktopNotificationBridge({
  enabled,
  organizationKey,
}: {
  enabled: boolean
  organizationKey: string
}) {
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: notificationKeys.desktopBridge(organizationKey),
    enabled,
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
    notifyOnChangeProps: [],
    queryFn: async () => {
      const bridge = window.calibraBridge
      if (!bridge) return { published: false }

      const [unread, recent] = await Promise.all([
        queryClient.fetchQuery({
          ...unreadNotificationsQueryOptions(organizationKey),
          staleTime: 30_000,
        }),
        calibraApi.notifications.listRecent({
          query: {
            page: 1,
            limit: PUBLISHED_ENTRY_LIMIT,
            status: 'UNREAD',
          },
        }),
      ])

      const entries = recent.data ?? []

      await bridge
        .publishNotifications({
          organizationKey,
          unreadCount: unread.count,
          highWaterMarkId: highestNotificationId(entries),
          entries: toPublishedEntries(entries),
        })
        .catch(() => undefined)

      return { published: true }
    },
  })
}

function highestNotificationId(
  notifications: readonly { id: number }[],
): number | null {
  let highest: number | null = null

  for (const notification of notifications) {
    if (highest === null || notification.id > highest) highest = notification.id
  }

  return highest
}

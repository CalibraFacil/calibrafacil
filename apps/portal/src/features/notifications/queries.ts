import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  PortalNotificationFeedResponse,
  PortalNotificationPreferencesResponse,
} from "@calibra-facil/contracts/portal-client";
import type { PortalNotificationType } from "@calibra-facil/schemas";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalNotificationsApi } from "@/lib/portal-clients/notifications";

export type NotificationFeedPage = PortalNotificationFeedResponse;
export type PortalNotificationItem = NotificationFeedPage["data"][number];

export type NotificationPreferences = PortalNotificationPreferencesResponse;
export type NotificationChannels =
  NotificationPreferences["preferences"][string];

export function useUnreadNotificationCount() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.notificationCount,
    queryFn: async (): Promise<number> => {
      const result = await portalNotificationsApi.unreadCount(undefined, {
        serverErrorMessage: true,
      });
      return result.count;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useNotificationFeed(enabled: boolean) {
  const keys = usePortalKeys();
  return useInfiniteQuery({
    queryKey: keys.notificationFeed,
    queryFn: async ({
      pageParam,
    }: {
      pageParam: number | undefined;
    }): Promise<NotificationFeedPage> => {
      return portalNotificationsApi.list(
        { query: { limit: 20, cursor: pageParam } },
        { serverErrorMessage: true },
      );
    },
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    staleTime: 15_000,
  });
}

function useInvalidateNotifications() {
  const keys = usePortalKeys();
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.notificationFeed }),
      queryClient.invalidateQueries({
        queryKey: keys.notificationCount,
      }),
    ]);
  };
}

export function useMarkNotificationsRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: async (notificationIds: Array<number>): Promise<void> => {
      await portalNotificationsApi.markRead(
        { body: { notificationIds } },
        { serverErrorMessage: true },
      );
    },
    onSuccess: invalidate,
  });
}

export function useMarkAllNotificationsRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      await portalNotificationsApi.markAllRead(undefined, {
        serverErrorMessage: true,
      });
    },
    onSuccess: invalidate,
  });
}

export function useNotificationPreferences() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.notificationPreferences,
    queryFn: async (): Promise<NotificationPreferences> => {
      return portalNotificationsApi.preferences(undefined, {
        serverErrorMessage: true,
      });
    },
  });
}

export type UpdatePreferencesInput = {
  digestFrequency?: NotificationPreferences["digestFrequency"];
  emailEnabled?: boolean;
  preferences?: Partial<Record<PortalNotificationType, NotificationChannels>>;
};

export function useUpdateNotificationPreferences() {
  const keys = usePortalKeys();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: UpdatePreferencesInput,
    ): Promise<NotificationPreferences> => {
      return portalNotificationsApi.updatePreferences(
        { body: input },
        { serverErrorMessage: true },
      );
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({
        queryKey: keys.notificationPreferences,
      });
      const previous = queryClient.getQueryData<NotificationPreferences>(
        keys.notificationPreferences,
      );
      if (previous) {
        queryClient.setQueryData<NotificationPreferences>(
          keys.notificationPreferences,
          {
            digestFrequency: input.digestFrequency ?? previous.digestFrequency,
            emailEnabled: input.emailEnabled ?? previous.emailEnabled,
            preferences: { ...previous.preferences, ...input.preferences },
          },
        );
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          keys.notificationPreferences,
          context.previous,
        );
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: keys.notificationPreferences,
      });
    },
  });
}

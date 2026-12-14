import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PortalOotNotificationsResponse } from "@calibra-facil/contracts/portal-client";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalApi } from "@/lib/portal-api";

export type OotNotification = PortalOotNotificationsResponse["data"][number];

export function useOotNotifications() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.ootNotifications,
    queryFn: () => portalApi.ootNotifications.list(),
    staleTime: 60_000,
  });
}

export function useAcknowledgeOotNotification() {
  const keys = usePortalKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      await portalApi.ootNotifications.acknowledge({ params: { token: id } });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: keys.ootNotifications,
      });
    },
  });
}

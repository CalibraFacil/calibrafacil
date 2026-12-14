import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PortalOotNotificationsResponse } from "@calibra-facil/contracts/portal-client";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalOotNotificationsApi } from "@/lib/portal-clients/oot-notifications";

export type OotNotification = PortalOotNotificationsResponse["data"][number];

export function useOotNotifications() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.ootNotifications,
    queryFn: () => portalOotNotificationsApi.list(),
    staleTime: 60_000,
  });
}

export function useAcknowledgeOotNotification() {
  const keys = usePortalKeys();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      await portalOotNotificationsApi.acknowledge({ params: { token: id } });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: keys.ootNotifications,
      });
    },
  });
}

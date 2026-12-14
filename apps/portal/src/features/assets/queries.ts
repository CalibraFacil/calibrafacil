import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usePortalKeys } from "@/lib/portal-keys";
import { retryUnlessClientError } from "@/lib/api-fetch";
import type { AssetDetail, IntervalInsight } from "./types";
import { portalAssetsApi } from "@/lib/portal-clients/assets";

export function useAssetDetail(
  assetId: string,
  options: { enabled?: boolean } = {},
) {
  const keys = usePortalKeys();
  return useQuery({
    enabled: options.enabled,
    queryKey: keys.asset(assetId),
    queryFn: async (): Promise<AssetDetail> => {
      const result = await portalAssetsApi.get({ params: { id: assetId } });
      return result.data;
    },
    retry: retryUnlessClientError,
  });
}

export function useIntervalInsight(assetId: number) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.intervalInsight(assetId),
    queryFn: (): Promise<IntervalInsight> =>
      portalAssetsApi.intervalInsight({ params: { id: assetId } }),
    staleTime: 60_000,
  });
}

type SetIntervalInput = {
  intervalMonths: number;
  rationale: string;
  source?: "customer" | "engine";
};

export function useSetAssetInterval(
  assetId: number,
  callbacks: { onSuccess?: () => void; onError?: (error: Error) => void } = {},
) {
  const queryClient = useQueryClient();
  const keys = usePortalKeys();
  return useMutation({
    mutationFn: async (body: SetIntervalInput): Promise<void> => {
      await portalAssetsApi.setInterval({ params: { id: assetId }, body });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.assetDetails });
      queryClient.invalidateQueries({ queryKey: keys.fleetAssets });
      queryClient.invalidateQueries({ queryKey: keys.intervalInsights });
      callbacks.onSuccess?.();
    },
    onError: callbacks.onError,
  });
}

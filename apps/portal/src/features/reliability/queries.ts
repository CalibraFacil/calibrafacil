import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usePortalKeys } from "@/lib/portal-keys";
import type {
  AssetDriftSeries,
  FleetAnalytics,
  FleetAnalyticsBucket,
  OotEvent,
  OotEventStatus,
} from "./types";
import { portalAssetsApi } from "@/lib/portal-clients/assets";
import { portalReliabilityApi } from "@/lib/portal-clients/reliability";

export type FleetAnalyticsParams = {
  periodMonths: number;
  bucket: FleetAnalyticsBucket;
  unitId?: number;
};

async function fetchFleetAnalytics(
  params: FleetAnalyticsParams,
): Promise<FleetAnalytics> {
  return portalReliabilityApi.fleetAnalytics({
    query: {
      periodMonths: params.periodMonths,
      bucket: params.bucket,
      unitId: params.unitId || undefined,
    },
  });
}

export function useFleetAnalytics(params: FleetAnalyticsParams) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.fleetAnalytics(params),
    queryFn: () => fetchFleetAnalytics(params),
    staleTime: 60_000,
  });
}

export function useDriftSeries(assetId: number) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.driftSeries(assetId),
    queryFn: (): Promise<AssetDriftSeries> =>
      portalAssetsApi.driftSeries({ params: { id: assetId } }),
    staleTime: 60_000,
  });
}

export function useOotEvents(status?: OotEventStatus) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.ootEventsByStatus(status),
    queryFn: async (): Promise<Array<OotEvent>> => {
      const payload = await portalReliabilityApi.ootEvents({
        query: { status },
      });
      return payload.data;
    },
    staleTime: 60_000,
  });
}

type OotAssessmentInput = Parameters<
  typeof portalReliabilityApi.assessOotEvent
>[0]["body"];

export function useAssessOotEvent(
  eventId: number,
  callbacks: { onSuccess: () => void; onError: (error: Error) => void },
) {
  const queryClient = useQueryClient();
  const keys = usePortalKeys();
  return useMutation({
    mutationFn: async (body: OotAssessmentInput): Promise<void> => {
      await portalReliabilityApi.assessOotEvent({
        params: { id: eventId },
        body,
      });
    },
    onSuccess: () => {
      callbacks.onSuccess();
      queryClient.invalidateQueries({ queryKey: keys.ootEvents });
    },
    onError: callbacks.onError,
  });
}

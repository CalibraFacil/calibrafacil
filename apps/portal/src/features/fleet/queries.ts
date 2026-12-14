import { useQuery } from "@tanstack/react-query";

import { keepPreviousDataInScope } from "@calibra-facil/shared/query-scope";
import { usePortalKeys } from "@/lib/portal-keys";
import { retryUnlessClientError } from "@/lib/api-fetch";
import type { CalibrationFilter } from "@/lib/calibration-status";
import type { FleetAssetsResponse, FleetSortBy } from "./types";
import { portalAssetsApi } from "@/lib/portal-clients/assets";
import { portalDashboardApi } from "@/lib/portal-clients/dashboard";

export type FleetAssetsParams = {
  page: number;
  limit: number;
  query?: string;
  dueStatus?: CalibrationFilter;
  sortBy: FleetSortBy;
  sortDir: "asc" | "desc";
  unitId?: number;
};

async function fetchFleetAssets(
  params: FleetAssetsParams,
): Promise<FleetAssetsResponse> {
  return portalAssetsApi.list({
    query: {
      page: params.page,
      limit: params.limit,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
      query: params.query || undefined,
      dueStatus: params.dueStatus || undefined,
      unitId: params.unitId || undefined,
    },
  });
}

export function useFleetAssets(params: FleetAssetsParams) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.fleetAssetsPage(params),
    queryFn: () => fetchFleetAssets(params),
    placeholderData: keepPreviousDataInScope(keys.fleetAssets),
    retry: retryUnlessClientError,
  });
}

export function usePortalUnits() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.units,
    queryFn: () => portalDashboardApi.units(),
    staleTime: 60_000,
  });
}

import { useQuery } from "@tanstack/react-query";

import type { PortalOverviewResponse } from "@calibra-facil/contracts/portal-client";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalAssetsApi } from "@/lib/portal-clients/assets";
import { portalDashboardApi } from "@/lib/portal-clients/dashboard";

export type PortalOverview = PortalOverviewResponse;

async function fetchOverview(): Promise<PortalOverview> {
  return portalDashboardApi.overview();
}

export function useOverview() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.overview,
    queryFn: fetchOverview,
    staleTime: 60_000,
  });
}

export function useUnitSummary() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.unitSummary,
    queryFn: () => portalDashboardApi.unitsSummary(),
    staleTime: 60_000,
  });
}

export const UPCOMING_LIMIT = 5;

export function useUpcomingDue() {
  const keys = usePortalKeys();
  const query = {
    page: 1,
    limit: UPCOMING_LIMIT,
    dueStatus: "due_soon",
    sortBy: "nextCalibrationDate",
    sortDir: "asc",
  } as const;
  return useQuery({
    queryKey: keys.fleetAssetsPage(query),
    queryFn: () => portalAssetsApi.list({ query }),
    staleTime: 60_000,
  });
}

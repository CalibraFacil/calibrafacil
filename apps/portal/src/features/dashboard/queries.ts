import { useQuery } from "@tanstack/react-query";

import type { PortalOverviewResponse } from "@calibra-facil/contracts/portal-client";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalApi } from "@/lib/portal-api";

export type PortalOverview = PortalOverviewResponse;

async function fetchOverview(): Promise<PortalOverview> {
  return portalApi.dashboard.overview();
}

export function useOverview() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.overview,
    queryFn: fetchOverview,
    staleTime: 60_000,
  });
}

/** Per-unit calibration breakdown; more than one unit only in group mode. */
export function useUnitSummary() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.unitSummary,
    queryFn: () => portalApi.dashboard.unitsSummary(),
    staleTime: 60_000,
  });
}

/** How many upcoming dues Início lists; the rest are one click away. */
export const UPCOMING_LIMIT = 5;

/**
 * The instruments due in the next 30 days, soonest first: the same filter
 * as Instrumentos `?dueStatus=due_soon`, so its total is the fleet strip's
 * "Vencem em 30 dias" and the list the "Ver todos" link opens.
 */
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
    queryFn: () => portalApi.assets.list({ query }),
    staleTime: 60_000,
  });
}

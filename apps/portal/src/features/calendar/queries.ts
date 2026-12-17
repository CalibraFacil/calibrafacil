import { useQuery } from "@tanstack/react-query";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalDashboardApi } from "@/lib/portal-clients/dashboard";

export type CalendarDueAsset = {
  id: number;
  publicId: string;
  name: string;
  tag: string;
  assetTypeName: string;
  assetTypeSlug: string;
  nextCalibrationDate: string;
  inLab: boolean;
};

type CalendarResponse = {
  data: Array<CalendarDueAsset>;
};

async function fetchCalendar(
  from: string,
  to: string,
  unitId?: number,
): Promise<CalendarResponse> {
  return portalDashboardApi.calendar({ query: { from, to, unitId } });
}

export function useCalendarDues(from: string, to: string, unitId?: number) {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.calendar(from, to, unitId),
    queryFn: () => fetchCalendar(from, to, unitId),
    staleTime: 60_000,
  });
}

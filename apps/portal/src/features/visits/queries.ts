import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  PortalVisit,
  PortalVisitsResponse,
} from "@calibra-facil/contracts/portal-client";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalVisitsApi } from "@/lib/portal-clients/visits";

export type { PortalVisit };

type PortalVisitPreferredWindow = NonNullable<
  PortalVisit["rescheduleRequest"]
>["preferredWindows"][number];

export type PortalVisitReschedulePeriod = PortalVisitPreferredWindow["period"];

function fetchVisits(): Promise<PortalVisitsResponse> {
  return portalVisitsApi.list();
}

export function usePortalVisits() {
  const keys = usePortalKeys();
  return useQuery({
    queryKey: keys.visits,
    queryFn: fetchVisits,
    staleTime: 60_000,
  });
}

function useInvalidateVisits() {
  const keys = usePortalKeys();
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: keys.visits });
  };
}

export function useConfirmVisitPresence() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: async (visitId: number): Promise<void> => {
      await portalVisitsApi.confirm(
        { params: { id: visitId } },
        { serverErrorMessage: true },
      );
    },
    onSuccess: invalidate,
  });
}

export type RequestVisitRescheduleInput = {
  visitId: number;
  reason: string;
  preferredWindows: Array<PortalVisitPreferredWindow>;
};

export function useRequestVisitReschedule() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: async ({
      visitId,
      reason,
      preferredWindows,
    }: RequestVisitRescheduleInput): Promise<void> => {
      await portalVisitsApi.requestReschedule(
        {
          params: { id: visitId },
          body: {
            reason: reason.trim() === "" ? null : reason.trim(),
            preferredWindows,
          },
        },
        { serverErrorMessage: true },
      );
    },
    onSuccess: invalidate,
  });
}

export const PREFERRED_PERIOD_LABELS: Record<
  PortalVisitReschedulePeriod,
  MessageDescriptor
> = {
  MORNING: msg`Manhã`,
  AFTERNOON: msg`Tarde`,
  ANY: msg`Qualquer horário`,
};

export function isVisitActionable(visit: PortalVisit): boolean {
  if (visit.status !== "PROPOSED" && visit.status !== "CONFIRMED") {
    return false;
  }
  if (!visit.scheduledAt) return false;
  return new Date(visit.scheduledAt).getTime() > Date.now();
}

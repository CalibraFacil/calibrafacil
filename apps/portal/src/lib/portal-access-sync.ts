import type { QueryClient } from "@tanstack/react-query";
import type { PortalAccessesResponse } from "@calibra-facil/contracts/portal-client";
import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";

import { parseAccessId } from "./portal-access-storage";
import { portalPublicKeys } from "./portal-keys";
import { cancelPortalQueries, removePortalQueries } from "./portal-query-keys";

export async function adoptActiveAccess(
  queryClient: QueryClient,
  accessId: number,
) {
  queryClient.setQueryData<PortalAccessesResponse>(
    portalPublicKeys.accesses,
    (current) =>
      current?.map((access) => ({ ...access, active: access.id === accessId })),
  );
  removePortalQueries(queryClient, String(accessId));
  await queryClient.invalidateQueries({ queryKey: portalPublicKeys.accesses });
}

export function watchOtherTabAccess(
  queryClient: QueryClient,
  setActiveAccess: (accessId: number) => Promise<unknown>,
  target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
): () => void {
  const onStorage = (event: Event) => {
    if (!(event instanceof StorageEvent)) return;
    if (event.key !== PORTAL_ACCESS_KEY) return;
    const accessId = parseAccessId(event.newValue);
    if (accessId === null) return;
    void (async () => {
      await cancelPortalQueries(queryClient);
      try {
        await setActiveAccess(accessId);
      } catch {}
      await adoptActiveAccess(queryClient, accessId);
    })();
  };
  target.addEventListener("storage", onStorage);
  return () => target.removeEventListener("storage", onStorage);
}

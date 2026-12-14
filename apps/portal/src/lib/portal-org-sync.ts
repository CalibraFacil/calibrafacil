import type { QueryClient } from "@tanstack/react-query";
import { PORTAL_ORG_KEY } from "@calibra-facil/shared/client-storage-keys";

import { cancelPortalQueries, removePortalQueries } from "./portal-query-keys";

export function watchOtherTabOrganization(
  queryClient: QueryClient,
  setActive: (input: { organizationId: string }) => Promise<unknown>,
  target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
): () => void {
  const onStorage = (event: Event) => {
    if (!(event instanceof StorageEvent)) return;
    const { key, newValue } = event;
    if (key !== PORTAL_ORG_KEY || !newValue) return;
    void (async () => {
      await cancelPortalQueries(queryClient);
      try {
        await setActive({ organizationId: newValue });
      } catch {}
      removePortalQueries(queryClient, newValue);
    })();
  };
  target.addEventListener("storage", onStorage);
  return () => target.removeEventListener("storage", onStorage);
}

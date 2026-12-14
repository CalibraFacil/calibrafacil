import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";

import { portalQueryKey } from "./portal-query-keys";
import type { PortalQueryKeyBuilder } from "./portal-query-keys";

const PortalOrgContext = createContext<string | null>(null);

export function PortalOrgProvider({
  organizationId,
  children,
}: {
  organizationId: string | null;
  children: ReactNode;
}) {
  return (
    <PortalOrgContext.Provider value={organizationId}>
      {children}
    </PortalOrgContext.Provider>
  );
}

function usePortalOrgId(): string | null {
  return useContext(PortalOrgContext);
}

export function usePortalQueryKey(): PortalQueryKeyBuilder {
  const organizationId = usePortalOrgId();
  return useMemo(
    () =>
      (...parts) =>
        portalQueryKey(organizationId, ...parts),
    [organizationId],
  );
}

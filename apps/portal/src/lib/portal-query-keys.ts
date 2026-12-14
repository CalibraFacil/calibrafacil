import type { QueryClient } from "@tanstack/react-query";

const PORTAL_QUERY_ROOT = "portal";

const PORTAL_ROOT_KEY = [PORTAL_QUERY_ROOT] as const;

const NO_ORGANIZATION = "no-organization";

export function portalQueryKey(
  organizationId: string | null,
  ...parts: ReadonlyArray<unknown>
): ReadonlyArray<unknown> {
  return [PORTAL_QUERY_ROOT, organizationId ?? NO_ORGANIZATION, ...parts];
}

export type PortalQueryKeyBuilder = (
  ...parts: ReadonlyArray<unknown>
) => ReadonlyArray<unknown>;

export function cancelPortalQueries(queryClient: QueryClient) {
  return queryClient.cancelQueries({ queryKey: PORTAL_ROOT_KEY });
}

export function removePortalQueries(
  queryClient: QueryClient,
  keepOrganizationId: string,
) {
  queryClient.removeQueries({
    predicate: (query) =>
      query.queryKey[0] === PORTAL_QUERY_ROOT &&
      query.queryKey[1] !== keepOrganizationId,
  });
}

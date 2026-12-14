import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { portalShellApi } from "@/lib/portal-clients/shell";
import { portalPublicKeys } from "@/lib/portal-keys";

export interface PortalBranding {
  name: string | null;
  logo: string | null;
}

const DEFAULT_BRANDING: PortalBranding = { name: null, logo: null };

async function fetchBranding(): Promise<PortalBranding> {
  try {
    return await portalShellApi.branding();
  } catch {
    return DEFAULT_BRANDING;
  }
}

export function brandingQueryOptions() {
  return queryOptions({
    queryKey: portalPublicKeys.branding,
    queryFn: fetchBranding,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export const BRANDING_FIRST_PAINT_WAIT_MS = 800;

export function prefetchBranding(queryClient: QueryClient): Promise<void> {
  return queryClient.prefetchQuery(brandingQueryOptions());
}

export async function settleBrandingForFirstPaint(
  queryClient: QueryClient,
  waitMs: number = BRANDING_FIRST_PAINT_WAIT_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });

  try {
    await Promise.race([prefetchBranding(queryClient), budget]);
  } finally {
    clearTimeout(timer);
  }
}

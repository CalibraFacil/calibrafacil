import { sanitizeInternalRedirect } from "@calibra-facil/shared/internal-redirect";

import { portalRedirectPrefixes } from "./route-registry";

const ALLOWED_PREFIXES = portalRedirectPrefixes();

export function sanitizePortalRedirect(value: string | undefined): string {
  return sanitizeInternalRedirect(value, {
    fallback: "/",
    allowedPrefixes: ALLOWED_PREFIXES,
    blockedPrefixes: ["/sign-in"],
  });
}

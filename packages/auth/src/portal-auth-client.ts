import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient as createBetterAuthClient } from "better-auth/react";

import { desktopAuthFetch, getApiBaseURL } from "./auth-client-transport";

export const portalAuthClient = createBetterAuthClient({
  baseURL: getApiBaseURL(),
  basePath: "/api/auth/portal",
  fetchOptions: {
    credentials: "include",
    customFetchImpl: desktopAuthFetch,
  },
  sessionOptions: {
    refetchOnWindowFocus: false,
  },
  plugins: [magicLinkClient()],
});

export const portalSignOut = portalAuthClient.signOut;
export const usePortalSession = portalAuthClient.useSession;
let inflightPortalSession: ReturnType<
  typeof portalAuthClient.getSession
> | null = null;
export const getPortalSession = () => {
  inflightPortalSession ??= portalAuthClient.getSession().finally(() => {
    inflightPortalSession = null;
  });
  return inflightPortalSession;
};

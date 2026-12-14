// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./vite-env.d.ts" />
import {
  adminClient,
  emailOTPClient,
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient as createBetterAuthClient } from "better-auth/react";
import { ssoClient } from "@better-auth/sso/client";
import { ac, platformAc, platformRoles, roles } from "./access";

function getApiBaseURL(): string {
  if (typeof window !== "undefined") {
    if (isDesktopRuntime()) {
      return (
        import.meta.env.VITE_DESKTOP_AUTH_API_URL ??
        import.meta.env.VITE_API_URL ??
        "http://localhost:3000"
      );
    }

    if (import.meta.env.VITE_API_URL) {
      return import.meta.env.VITE_API_URL;
    }

    return window.location.origin;
  }

  return "http://localhost:3000";
}

function isDesktopRuntime() {
  return (
    typeof window !== "undefined" &&
    ((typeof window.calibraBridge === "object" &&
      window.calibraBridge != null) ||
      window.navigator.userAgent.includes("Electron"))
  );
}

async function desktopAuthFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (!isDesktopRuntime() || !window.calibraBridge?.authFetch) {
    return fetch(input, init);
  }

  const request = new Request(input, init);
  const body =
    request.method === "GET" || request.method === "HEAD"
      ? null
      : await request.clone().text();
  const response = await window.calibraBridge.authFetch({
    url: request.url,
    method: request.method,
    headers: [...request.headers.entries()],
    body,
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

const organizationPluginConfig = organizationClient({
  ac,
  roles,
  schema: {
    organization: {
      additionalFields: {
        type: {
          type: "string",
          defaultValue: "LAB",
          input: false,
        },
        cnpj: { type: "string", input: false },
        accreditationNumber: { type: "string", input: false },
        accreditationBodyCode: { type: "string", input: false },
        accreditationBody: { type: "string", input: false },
        accreditationActive: {
          type: "boolean",
          input: false,
          required: false,
          defaultValue: false,
        },
        accreditationValidFrom: {
          type: "string",
          input: false,
          required: false,
        },
        accreditationValidUntil: {
          type: "string",
          input: false,
          required: false,
        },
        street: { type: "string", input: false },
        number: { type: "string", input: false },
        complement: { type: "string", input: false },
        neighbourhood: { type: "string", input: false },
        city: { type: "string", input: false },
        state: { type: "string", input: false },
        cep: { type: "string", input: false },
        phone: { type: "string", input: false },
        email: { type: "string", input: false },
        website: { type: "string", input: false },
        technicalManagerName: { type: "string", input: false },
        technicalManagerTitle: { type: "string", input: false },
        timeZone: {
          type: "string",
          input: false,
          required: false,
          defaultValue: "America/Sao_Paulo",
        },
        country: { type: "string", input: false, required: false },
        countryConfirmed: {
          type: "boolean",
          input: false,
          required: false,
          defaultValue: false,
        },
      },
    },
  },
});

export const labAuthClient = createBetterAuthClient({
  baseURL: getApiBaseURL(),
  basePath: "/api/auth/lab",
  fetchOptions: {
    credentials: "include",
    customFetchImpl: desktopAuthFetch,
  },
  sessionOptions: {
    refetchOnWindowFocus: false,
  },
  plugins: [
    passkeyClient(),
    magicLinkClient(),
    emailOTPClient(),
    adminClient({
      ac: platformAc,
      roles: platformRoles,
    }),
    organizationPluginConfig,
    ssoClient({ domainVerification: { enabled: true } }),
  ],
});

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
  plugins: [magicLinkClient(), organizationPluginConfig],
});

export const {
  signIn,
  signOut,
  useSession,
  useListOrganizations,
  useActiveOrganization,
  organization,
  updateUser,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  revokeSessions,
  deleteUser,
} = labAuthClient;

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
export const usePortalListOrganizations = portalAuthClient.useListOrganizations;
export const usePortalActiveOrganization =
  portalAuthClient.useActiveOrganization;
export const portalOrganization = portalAuthClient.organization;
export const labPasskey = labAuthClient.passkey;

export async function hasPermission(
  permissions: Parameters<
    typeof labAuthClient.organization.hasPermission
  >[0]["permissions"],
): Promise<boolean> {
  const result = await labAuthClient.organization.hasPermission({
    permissions,
  });
  return result.data?.success ?? false;
}

export function checkRolePermission(
  role: Parameters<
    typeof labAuthClient.organization.checkRolePermission
  >[0]["role"],
  permissions: NonNullable<
    Parameters<
      typeof labAuthClient.organization.checkRolePermission
    >[0]["permissions"]
  >,
): boolean {
  return labAuthClient.organization.checkRolePermission({
    role,
    permissions,
  });
}

import {
  emailOTPClient,
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient as createBetterAuthClient } from "better-auth/react";
import { ssoClient } from "@better-auth/sso/client";
import { ac, roles } from "./access";
import { desktopAuthFetch, getApiBaseURL } from "./auth-client-transport";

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
    organizationPluginConfig,
    ssoClient({ domainVerification: { enabled: true } }),
  ],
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
} = labAuthClient;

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

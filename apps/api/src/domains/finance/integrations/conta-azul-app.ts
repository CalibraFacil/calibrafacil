import { orgDb } from "../../../lib/org-db";
import { and, eq } from "drizzle-orm";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { integrationOAuthApp } from "@calibra-facil/db/schema";
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
} from "./credentials";

import {
  buildContaAzulOAuthConfig,
  type ContaAzulAppCredentials,
  ContaAzulAppMissingError,
  type ContaAzulOAuthConfig,
  type ContaAzulOAuthEnv,
  getServerContaAzulCredentials,
  resolveContaAzulRedirectUri,
} from "./conta-azul-oauth";

type ContaAzulAppSource = "organization" | "server";

export interface ContaAzulAppSummary {
  source: ContaAzulAppSource | null;
  clientId: string | null;
  clientSecretLast4: string | null;
  redirectUri: string;
  updatedAt: string | null;
}

function organizationAppCondition(organizationId: string) {
  return and(
    eq(integrationOAuthApp.organizationId, organizationId),
    eq(integrationOAuthApp.provider, "conta_azul"),
  );
}

async function resolveContaAzulAppCredentials(
  params: {
    organizationId: string;
    env: ContaAzulOAuthEnv;
  },
  executor: OrgDb,
): Promise<(ContaAzulAppCredentials & { source: ContaAzulAppSource }) | null> {
  const [row] = await executor
    .select({
      clientId: integrationOAuthApp.clientId,
      encryptedClientSecret: integrationOAuthApp.encryptedClientSecret,
      clientSecretIv: integrationOAuthApp.clientSecretIv,
    })
    .from(integrationOAuthApp)
    .where(organizationAppCondition(params.organizationId))
    .limit(1);
  if (row) {
    return {
      source: "organization",
      clientId: row.clientId,
      clientSecret: decryptIntegrationSecret(
        row.encryptedClientSecret,
        row.clientSecretIv,
        params.env,
      ),
    };
  }
  const server = getServerContaAzulCredentials(params.env);
  return server ? { source: "server", ...server } : null;
}

export async function resolveContaAzulOAuthConfig(params: {
  organizationId: string;
  env: ContaAzulOAuthEnv;
}): Promise<ContaAzulOAuthConfig | null> {
  const credentials = await orgDb(params.organizationId).transaction((o) =>
    resolveContaAzulAppCredentials(params, o),
  );
  return credentials
    ? buildContaAzulOAuthConfig(credentials, params.env)
    : null;
}

export async function requireContaAzulOAuthConfig(params: {
  organizationId: string;
  env: ContaAzulOAuthEnv;
}): Promise<ContaAzulOAuthConfig> {
  const config = await resolveContaAzulOAuthConfig(params);
  if (!config) {
    throw new ContaAzulAppMissingError();
  }
  return config;
}

export async function getContaAzulAppSummary(params: {
  organizationId: string;
  env: ContaAzulOAuthEnv;
}): Promise<ContaAzulAppSummary> {
  return orgDb(params.organizationId).transaction(async (o) => {
    const redirectUri = resolveContaAzulRedirectUri(params.env);
    const [row] = await o
      .select({
        clientId: integrationOAuthApp.clientId,
        clientSecretLast4: integrationOAuthApp.clientSecretLast4,
        updatedAt: integrationOAuthApp.updatedAt,
      })
      .from(integrationOAuthApp)
      .where(organizationAppCondition(params.organizationId))
      .limit(1);

    if (row) {
      return {
        source: "organization",
        clientId: row.clientId,
        clientSecretLast4: row.clientSecretLast4,
        redirectUri,
        updatedAt: row.updatedAt.toISOString(),
      };
    }

    return {
      source: getServerContaAzulCredentials(params.env) ? "server" : null,
      clientId: null,
      clientSecretLast4: null,
      redirectUri,
      updatedAt: null,
    };
  });
}

export async function saveContaAzulAppCredentials(
  params: {
    organizationId: string;
    actorUserId: string;
    credentials: ContaAzulAppCredentials;
    env: ContaAzulOAuthEnv;
  },
  executor: OrgDb,
) {
  const { encryptedSecret, secretIv } = encryptIntegrationSecret(
    params.credentials.clientSecret,
    params.env,
  );
  const values = {
    clientId: params.credentials.clientId,
    encryptedClientSecret: encryptedSecret,
    clientSecretIv: secretIv,
    clientSecretLast4: params.credentials.clientSecret.slice(-4),
    updatedBy: params.actorUserId,
  };
  await executor
    .insert(integrationOAuthApp)
    .values({
      id: crypto.randomUUID(),
      organizationId: params.organizationId,
      provider: "conta_azul",
      ...values,
    })
    .onConflictDoUpdate({
      target: [
        integrationOAuthApp.organizationId,
        integrationOAuthApp.provider,
      ],
      set: { ...values, updatedAt: new Date() },
    });
}

export async function deleteContaAzulAppCredentials(
  params: {
    organizationId: string;
  },
  executor: OrgDb,
): Promise<boolean> {
  const deleted = await executor
    .delete(integrationOAuthApp)
    .where(organizationAppCondition(params.organizationId))
    .returning();
  return deleted.length > 0;
}

export { ContaAzulAppMissingError };

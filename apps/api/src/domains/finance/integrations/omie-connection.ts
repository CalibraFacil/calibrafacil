import type { OrgDb } from "@calibra-facil/db/for-org";
import { organizationIntegration } from "@calibra-facil/db/schema";
import type { ContaAzulReferencePage } from "@calibra-facil/shared";
import { isRecord } from "@calibra-facil/shared/record";
import { INTEGRATION_MACHINE } from "@calibra-facil/schemas/machines";
import { and, eq, inArray } from "drizzle-orm";
import { notFound } from "../../../lib/domain-errors";
import { orgDb } from "../../../lib/org-db";
import { decryptIntegrationSecret } from "./credentials";
import type { IntegrationsEnv } from "./integrations-env";
import {
  OmieClient,
  readOmieId,
  type OmieClientOptions,
  type OmieCredentials,
} from "./omie-client";
import { getIntegrationRecord, writeIntegrationEvent } from "./records";
import type { GenericConnectionRecord } from "./types";

/**
 * The connection-level pieces of the Omie integration: the sealed credentials,
 * the laboratory's Omie record, the client built from it, the connection test,
 * the reference lists the defaults are picked from and the move to
 * ACTION_REQUIRED when Omie refuses the credentials.
 */

/** The app key and secret, sealed together in `integration_connection.encrypted_secret`. */
export function serializeOmieCredentials(credentials: OmieCredentials) {
  return JSON.stringify({
    appKey: credentials.appKey.trim(),
    appSecret: credentials.appSecret.trim(),
  });
}

function parseOmieCredentials(serialized: string): OmieCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("Credenciais do Omie ilegíveis; conecte novamente");
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.appKey !== "string" ||
    typeof parsed.appSecret !== "string" ||
    !parsed.appKey ||
    !parsed.appSecret
  ) {
    throw new Error("Credenciais do Omie incompletas; conecte novamente");
  }
  return { appKey: parsed.appKey, appSecret: parsed.appSecret };
}

export function lastFour(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 4 ? trimmed.slice(-4) : trimmed;
}

/**
 * The laboratory's Omie integration with its connection; 404
 * `integration_not_found` when the id names none of theirs or another
 * provider's. `executor`: the caller's org-bound handle, when it has one.
 */
export async function requireLabOmieIntegration(
  organizationId: string,
  integrationId: string,
  executor?: OrgDb,
) {
  const record = executor
    ? await getIntegrationRecord(organizationId, integrationId, executor)
    : await orgDb(organizationId).transaction((o) =>
        getIntegrationRecord(organizationId, integrationId, o),
      );
  if (!record || record.integration.provider !== "omie") {
    throw notFound("integration_not_found", "Integração Omie não encontrada");
  }
  return record;
}

export function createOmieClientForRecord(
  params: {
    record: GenericConnectionRecord;
    env: IntegrationsEnv;
  } & Partial<Omit<OmieClientOptions, "appKey" | "appSecret">>,
) {
  const { record, env, ...options } = params;
  const credentials = parseOmieCredentials(
    decryptIntegrationSecret(
      record.connection.encryptedSecret,
      record.connection.secretIv,
      env,
    ),
  );
  return new OmieClient({ ...options, ...credentials });
}

/**
 * Checks a pair of credentials against Omie (`ListarEmpresas`, read-only) and
 * returns the company they open. Throws the classified `OmieApiError`.
 */
export async function checkOmieCredentials(
  credentials: OmieCredentials,
  options: Partial<Omit<OmieClientOptions, "appKey" | "appSecret">> = {},
) {
  const client = new OmieClient({ ...options, ...credentials });
  const page = await client.listCompanies();
  const company = page.items[0] ?? null;
  return {
    companyName: company?.name ?? null,
    companyCnpj: company?.cnpj ?? null,
  };
}

/**
 * Omie refused the stored credentials: the integration needs the lab
 * (`require_action` of INTEGRATION_MACHINE) and says why.
 */
export async function markOmieActionRequired(
  params: {
    integrationId: string;
    organizationId: string;
    message: string;
  },
  executor: OrgDb,
) {
  await executor
    .update(organizationIntegration)
    .set({
      status: "ACTION_REQUIRED",
      lastValidationError: params.message,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(organizationIntegration.id, params.integrationId),
        eq(organizationIntegration.organizationId, params.organizationId),
        inArray(
          organizationIntegration.status,
          INTEGRATION_MACHINE.allowedFrom("require_action"),
        ),
      ),
    );
  await writeIntegrationEvent(
    {
      integrationId: params.integrationId,
      organizationId: params.organizationId,
      level: "error",
      event: "integration.omie.action_required",
      message: params.message,
      details: { provider: "omie" },
    },
    executor,
  );
}

function textOf(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The revenue categories or bank accounts of the lab's Omie, for the defaults. */
export async function listOmieCatalog(params: {
  client: OmieClient;
  catalog: "categories" | "accounts";
}): Promise<ContaAzulReferencePage> {
  if (params.catalog === "categories") {
    const page = await params.client.listRevenueCategories();
    return {
      domain: "categories",
      items: page.items.flatMap((item) => {
        const code = textOf(item.codigo);
        if (!code || item.totalizadora === "S") return [];
        return [
          {
            id: code,
            name: textOf(item.descricao) ?? code,
            code,
            active: item.conta_inativa !== "S",
            metadata: { provider: "omie" },
          },
        ];
      }),
      nextCursor: null,
    };
  }

  const page = await params.client.listAccounts();
  return {
    domain: "accounts",
    items: page.items.flatMap((item) => {
      const id = readOmieId(item, "nCodCC");
      if (!id) return [];
      return [
        {
          id,
          name: textOf(item.descricao) ?? id,
          code: textOf(item.codigo_banco),
          active: item.inativo !== "S",
          metadata: {
            provider: "omie",
            type: textOf(item.tipo_conta_corrente),
          },
        },
      ];
    }),
    nextCursor: null,
  };
}

import { createHash, randomBytes } from "node:crypto";
import { DEFAULT_API_URL } from "@calibra-facil/config/origin-defaults";
import type {
  ConnectEInvoiceDeliveryInput,
  EInvoiceConnectionConfigInput,
  EInvoiceConnectionDto,
} from "@calibra-facil/contracts/einvoice-delivery";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  accountingContactLink,
  einvoiceConnection,
  einvoiceTransmission,
  organization,
  organizationUnit,
} from "@calibra-facil/db/schema";
import {
  createOutboundFetch,
  REMOTE_API_OUTBOUND_OPTIONS,
} from "@calibra-facil/shared/safe-outbound-fetch";
import {
  isDeliveryError,
  serializeHoldedCredential,
  verifyConnection,
  type DeliveryContext,
  type DeliveryFetch,
} from "@calibra-facil/einvoice-delivery";
import { INTEGRATION_MACHINE } from "@calibra-facil/schemas/machines";
import {
  EINVOICE_DELIVERY_PROVIDER_SPECS,
  einvoiceDeliveryChannelOf,
  einvoiceDeliveryProvidersForCountry,
  type EInvoiceConnectionConfig,
  type FattureInCloudConnectionConfig,
  type MoloniConnectionConfig,
  type QuickBooksConnectionConfig,
  type XeroConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  conflict,
  invalid,
  notFound,
  unprocessable,
} from "../../../lib/domain-errors";
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
} from "../integrations/credentials";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { writeOrganizationIntegrationEvent } from "../integrations/records";
import { deliveryErrorText } from "./errors";

export type ConnectionRow = typeof einvoiceConnection.$inferSelect;

type MasterKeyEnv = Pick<IntegrationsEnv, "INTEGRATIONS_MASTER_KEY">;

let outboundFetch: DeliveryFetch | null = null;

function deliveryFetch(): DeliveryFetch {
  outboundFetch ??= createOutboundFetch(REMOTE_API_OUTBOUND_OPTIONS);
  return outboundFetch;
}

let fetchOverride: DeliveryFetch | null = null;

export function setDeliveryFetchForTests(fetcher: DeliveryFetch | null) {
  fetchOverride = fetcher;
}

export function currentDeliveryFetch(): DeliveryFetch {
  return fetchOverride ?? deliveryFetch();
}

export function deliveryContext(
  row: Pick<
    ConnectionRow,
    "environment" | "config" | "encryptedSecret" | "secretIv"
  >,
  env: MasterKeyEnv,
): DeliveryContext {
  return {
    fetch: currentDeliveryFetch(),
    environment: row.environment,
    config: row.config,
    secret:
      row.encryptedSecret && row.secretIv
        ? decryptIntegrationSecret(row.encryptedSecret, row.secretIv, env)
        : null,
  };
}

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export function webhookUrlOf(
  env: Pick<IntegrationsEnv, "API_URL">,
  publicId: string,
) {
  const apiUrl = env.API_URL?.trim() || DEFAULT_API_URL;
  return `${apiUrl.replace(/\/+$/, "")}/api/einvoice-delivery/webhooks/${publicId}`;
}

export async function connectionDtos(
  o: OrgDb,
  rows: readonly ConnectionRow[],
  env: Pick<IntegrationsEnv, "API_URL">,
): Promise<EInvoiceConnectionDto[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [units, counts] = await Promise.all([
    o
      .select({ id: organizationUnit.id, name: organizationUnit.name })
      .from(organizationUnit)
      .where(
        inArray(
          organizationUnit.id,
          rows.map((row) => row.unitId),
        ),
      ),
    o
      .select({
        connectionId: einvoiceTransmission.connectionId,
        open: sql<number>`count(*) filter (where ${einvoiceTransmission.status} in ('QUEUED','SUBMITTED','DELIVERED','IN_REVIEW'))`.mapWith(
          Number,
        ),
        failed:
          sql<number>`count(*) filter (where ${einvoiceTransmission.status} = 'FAILED')`.mapWith(
            Number,
          ),
      })
      .from(einvoiceTransmission)
      .where(inArray(einvoiceTransmission.connectionId, ids))
      .groupBy(einvoiceTransmission.connectionId),
  ]);
  return rows.map((row) => {
    const tally = counts.find((entry) => entry.connectionId === row.id);
    return {
      id: row.id,
      unitId: row.unitId,
      unitName: units.find((unit) => unit.id === row.unitId)?.name ?? "",
      provider: row.provider,
      channel: row.channel,
      environment: row.environment,
      status: row.status,
      config: row.config,
      secretHint: row.secretHint,
      accountName: row.accountName,
      webhookUrl:
        EINVOICE_DELIVERY_PROVIDER_SPECS[row.provider].webhooks &&
        !EINVOICE_DELIVERY_PROVIDER_SPECS[row.provider].oauth &&
        row.webhookTokenHash
          ? webhookUrlOf(env, row.publicId)
          : null,
      lastValidatedAt: iso(row.lastValidatedAt),
      lastValidationError: row.lastValidationError,
      lastPolledAt: iso(row.lastPolledAt),
      authorizationExpiresAt: iso(row.authorizationExpiresAt),
      openTransmissions: tally?.open ?? 0,
      failedTransmissions: tally?.failed ?? 0,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function listConnectionRows(o: OrgDb, organizationId: string) {
  return o
    .select()
    .from(einvoiceConnection)
    .where(eq(einvoiceConnection.organizationId, organizationId))
    .orderBy(einvoiceConnection.unitId, einvoiceConnection.channel);
}

export async function listUnitsWithProviders(o: OrgDb, organizationId: string) {
  const [[lab], units] = await Promise.all([
    o
      .select({ country: organization.country })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1),
    o
      .select({
        id: organizationUnit.id,
        name: organizationUnit.name,
        country: organizationUnit.country,
      })
      .from(organizationUnit)
      .where(
        and(
          eq(organizationUnit.organizationId, organizationId),
          eq(organizationUnit.status, "ACTIVE"),
        ),
      )
      .orderBy(organizationUnit.name),
  ]);
  return units.map((unit) => {
    const country = unit.country ?? lab?.country ?? null;
    return {
      id: unit.id,
      name: unit.name,
      country,
      providers: einvoiceDeliveryProvidersForCountry(country),
    };
  });
}

export async function requireConnection(
  o: OrgDb,
  organizationId: string,
  id: string,
): Promise<ConnectionRow> {
  const [row] = await o
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.organizationId, organizationId),
        eq(einvoiceConnection.id, id),
      ),
    )
    .limit(1);
  if (!row) {
    throw notFound(
      "einvoice_connection_not_found",
      "Integração não encontrada",
    );
  }
  return row;
}

function lastFour(value: string): string {
  const compact = value.replace(/\s/g, "");
  return compact.slice(-4);
}

function secretToStore(input: ConnectEInvoiceDeliveryInput): string | null {
  const config = input.config;
  if (!EINVOICE_DELIVERY_PROVIDER_SPECS[config.provider].hasSecret) return null;
  if (!input.secret) {
    throw invalid(
      "einvoice_secret_missing",
      "Informe a chave de acesso do provedor",
    );
  }
  if (
    config.provider === "afnor_pa" &&
    config.authMode === "client_credentials"
  ) {
    if (!input.clientId) {
      throw invalid("einvoice_client_id_missing", "Informe o client ID");
    }
    return JSON.stringify({
      clientId: input.clientId,
      clientSecret: input.secret,
    });
  }
  if (config.provider === "holded") {
    return serializeHoldedCredential({
      apiKey: input.secret,
      webhookSecret: null,
    });
  }
  return input.secret;
}

export async function checkCredentials(
  config: EInvoiceConnectionConfig,
  environment: ConnectionRow["environment"],
  secret: string | null,
) {
  try {
    return await verifyConnection({
      fetch: currentDeliveryFetch(),
      environment,
      config,
      secret,
    });
  } catch (error) {
    if (isDeliveryError(error)) {
      throw unprocessable(
        "einvoice_credentials_rejected",
        deliveryErrorText(error.code, error.providerCode, error.message),
      );
    }
    throw error;
  }
}

function newWebhookToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("hex");
  return { token, hash: hashWebhookToken(token) };
}

export function hashWebhookToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function saveConnection(
  o: OrgDb,
  input: {
    organizationId: string;
    userId: string;
    memberId: string;
    body: ConnectEInvoiceDeliveryInput;
    accountName: string | null;
    env: MasterKeyEnv;
  },
): Promise<{ row: ConnectionRow; webhookToken: string | null }> {
  const { body } = input;
  const config = body.config;
  const provider = config.provider;
  if (EINVOICE_DELIVERY_PROVIDER_SPECS[provider].oauth) {
    throw invalid(
      "einvoice_oauth_required",
      "Este provedor se conecta pela autorização na conta dele",
    );
  }
  const channel = einvoiceDeliveryChannelOf(provider);
  const units = await listUnitsWithProviders(o, input.organizationId);
  const unit = units.find((entry) => entry.id === body.unitId);
  if (!unit) {
    throw notFound("unit_not_found", "Unidade não encontrada");
  }
  if (!unit.providers.includes(provider)) {
    throw invalid(
      "einvoice_provider_not_offered",
      "Este provedor não atende o país da unidade",
    );
  }
  const secret = secretToStore(body);
  const encrypted = secret ? encryptIntegrationSecret(secret, input.env) : null;
  const webhook = EINVOICE_DELIVERY_PROVIDER_SPECS[provider].webhooks
    ? newWebhookToken()
    : null;
  const [existing] = await o
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.organizationId, input.organizationId),
        eq(einvoiceConnection.unitId, body.unitId),
        eq(einvoiceConnection.channel, channel),
      ),
    )
    .limit(1)
    .for("update");
  const now = new Date();
  const values = {
    provider,
    channel,
    environment: body.environment,
    config,
    encryptedSecret: encrypted?.encryptedSecret ?? null,
    secretIv: encrypted?.secretIv ?? null,
    secretHint: secret && body.secret ? lastFour(body.secret) : null,
    webhookTokenHash: webhook?.hash ?? null,
    accountName: input.accountName,
    lastValidatedAt: now,
    lastValidationError: null,
    disabledAt: null,
    updatedBy: input.userId,
    updatedAt: now,
  };
  let row: ConnectionRow | undefined;
  if (existing) {
    [row] = await o
      .update(einvoiceConnection)
      .set({
        ...values,
        status: INTEGRATION_MACHINE.requireTargetOf(
          existing.status,
          "reconnect",
        ),
        pollCursor: existing.provider === provider ? existing.pollCursor : null,
      })
      .where(eq(einvoiceConnection.id, existing.id))
      .returning();
  } else {
    [row] = await o
      .insert(einvoiceConnection)
      .values({
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        unitId: body.unitId,
        status: "ACTIVE",
        createdBy: input.userId,
        ...values,
      })
      .returning();
  }
  if (!row) throw conflict("einvoice_connection_conflict", "Tente de novo");
  await writeOrganizationIntegrationEvent(
    {
      organizationId: input.organizationId,
      actorUserId: input.userId,
      actorMemberId: input.memberId,
      action: existing
        ? "einvoice_delivery.reconnected"
        : "einvoice_delivery.connected",
      entityId: row.id,
      details: {
        provider,
        channel,
        unitId: body.unitId,
        environment: body.environment,
        secretHint: row.secretHint,
      },
    },
    o,
  );
  return { row, webhookToken: webhook?.token ?? null };
}

function keptRemoteFields(
  next: EInvoiceConnectionConfigInput,
  current: EInvoiceConnectionConfig,
): EInvoiceConnectionConfig {
  if (
    next.provider === "quickbooks_online" &&
    current.provider === next.provider
  ) {
    return {
      ...next,
      realmId: current.realmId,
      companyCountry: current.companyCountry,
    };
  }
  if (next.provider === "xero" && current.provider === next.provider) {
    const tenantId = current.tenants.some(
      (tenant) => tenant.id === next.tenantId,
    )
      ? next.tenantId
      : current.tenantId;
    return { ...next, tenantId, tenants: current.tenants };
  }
  if (
    next.provider === "fatture_in_cloud" &&
    current.provider === next.provider
  ) {
    const companyId = current.companies.some(
      (company) => company.id === next.companyId,
    )
      ? next.companyId
      : current.companyId;
    return {
      ...next,
      companyId,
      companies: current.companies,
      subscriptionId: current.subscriptionId,
    };
  }
  if (next.provider === "moloni" && current.provider === next.provider) {
    const companyId = current.companies.some(
      (company) => company.id === next.companyId,
    )
      ? next.companyId
      : current.companyId;
    const sameProduct =
      companyId === current.companyId &&
      next.productReference === current.productReference;
    return {
      ...next,
      companyId,
      companies: current.companies,
      productId: sameProduct ? current.productId : next.productId,
    };
  }
  if (next.provider === "holded" && current.provider === next.provider) {
    return { ...next, webhookId: current.webhookId };
  }
  return next;
}

export type OAuthConnectionConfig =
  | QuickBooksConnectionConfig
  | XeroConnectionConfig
  | FattureInCloudConnectionConfig
  | MoloniConnectionConfig;

function remoteAccountOf(config: EInvoiceConnectionConfig) {
  if (config.provider === "xero") return config.tenantId;
  if (config.provider === "quickbooks_online") return config.realmId;
  if (config.provider === "fatture_in_cloud" || config.provider === "moloni") {
    return config.companyId;
  }
  return null;
}

export async function saveOAuthConnection(
  o: OrgDb,
  input: {
    organizationId: string;
    userId: string;
    memberId: string;
    unitId: number;
    environment: ConnectionRow["environment"];
    remoteAccountId: string;
    accountName: string | null;
    config: OAuthConnectionConfig;
    tokens: {
      encryptedSecret: string;
      secretIv: string;
      authorizationExpiresAt: Date | null;
    };
  },
): Promise<ConnectionRow> {
  const provider = input.config.provider;
  const channel = einvoiceDeliveryChannelOf(provider);
  const units = await listUnitsWithProviders(o, input.organizationId);
  const unit = units.find((entry) => entry.id === input.unitId);
  if (!unit) throw notFound("unit_not_found", "Unidade não encontrada");
  if (!unit.providers.includes(provider)) {
    throw invalid(
      "einvoice_provider_not_offered",
      "Este provedor não atende o país da unidade",
    );
  }
  const [existing] = await o
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.organizationId, input.organizationId),
        eq(einvoiceConnection.unitId, input.unitId),
        eq(einvoiceConnection.channel, channel),
      ),
    )
    .limit(1)
    .for("update");
  const sameAccount =
    existing?.provider === provider &&
    existing.remoteAccountId === input.remoteAccountId;
  const config =
    sameAccount && existing
      ? keptMappings(existing.config, input.config)
      : input.config;
  const now = new Date();
  const values = {
    provider,
    channel,
    environment: input.environment,
    config,
    encryptedSecret: input.tokens.encryptedSecret,
    secretIv: input.tokens.secretIv,
    secretHint: null,
    webhookTokenHash: null,
    remoteAccountId: input.remoteAccountId,
    authorizationExpiresAt: input.tokens.authorizationExpiresAt,
    accountName: input.accountName,
    lastValidatedAt: now,
    lastValidationError: null,
    disabledAt: null,
    updatedBy: input.userId,
    updatedAt: now,
  };
  let row: ConnectionRow | undefined;
  if (existing) {
    [row] = await o
      .update(einvoiceConnection)
      .set({
        ...values,
        status: INTEGRATION_MACHINE.requireTargetOf(
          existing.status,
          "reconnect",
        ),
        pollCursor: null,
      })
      .where(eq(einvoiceConnection.id, existing.id))
      .returning();
    if (!sameAccount) {
      await o
        .delete(accountingContactLink)
        .where(eq(accountingContactLink.connectionId, existing.id));
    }
  } else {
    [row] = await o
      .insert(einvoiceConnection)
      .values({
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        unitId: input.unitId,
        status: "ACTIVE",
        createdBy: input.userId,
        ...values,
      })
      .returning();
  }
  if (!row) throw conflict("einvoice_connection_conflict", "Tente de novo");
  await writeOrganizationIntegrationEvent(
    {
      organizationId: input.organizationId,
      actorUserId: input.userId,
      actorMemberId: input.memberId,
      action: existing
        ? "einvoice_delivery.reconnected"
        : "einvoice_delivery.connected",
      entityId: row.id,
      details: {
        provider,
        channel,
        unitId: input.unitId,
        environment: input.environment,
        remoteAccountId: input.remoteAccountId,
        accountName: input.accountName,
      },
    },
    o,
  );
  return row;
}

function keptMappings(
  existing: EInvoiceConnectionConfig,
  next: OAuthConnectionConfig,
): OAuthConnectionConfig {
  if (
    next.provider === "quickbooks_online" &&
    existing.provider === "quickbooks_online"
  ) {
    return {
      ...existing,
      realmId: next.realmId,
      companyCountry: next.companyCountry,
    };
  }
  if (next.provider === "xero" && existing.provider === "xero") {
    return { ...existing, tenantId: next.tenantId, tenants: next.tenants };
  }
  if (
    next.provider === "fatture_in_cloud" &&
    existing.provider === "fatture_in_cloud"
  ) {
    return {
      ...existing,
      companyId: next.companyId,
      companies: next.companies,
    };
  }
  if (next.provider === "moloni" && existing.provider === "moloni") {
    return {
      ...existing,
      companyId: next.companyId,
      companies: next.companies,
    };
  }
  return next;
}

export async function updateConnection(
  o: OrgDb,
  input: {
    row: ConnectionRow;
    userId: string;
    memberId: string;
    environment: ConnectionRow["environment"];
    config: EInvoiceConnectionConfigInput;
  },
): Promise<ConnectionRow> {
  const config = keptRemoteFields(input.config, input.row.config);
  if (config.provider !== input.row.provider) {
    throw invalid(
      "einvoice_provider_mismatch",
      "Para trocar de provedor, conecte o novo provedor",
    );
  }
  const oauth = EINVOICE_DELIVERY_PROVIDER_SPECS[config.provider].oauth;
  const remoteAccountId = remoteAccountOf(config);
  if (
    remoteAccountId !== null &&
    input.row.remoteAccountId !== null &&
    remoteAccountId !== input.row.remoteAccountId
  ) {
    await o
      .delete(accountingContactLink)
      .where(eq(accountingContactLink.connectionId, input.row.id));
  }
  const [row] = await o
    .update(einvoiceConnection)
    .set({
      config,
      ...(oauth && remoteAccountId !== null ? { remoteAccountId } : {}),
      environment: oauth ? input.row.environment : input.environment,
      updatedBy: input.userId,
      updatedAt: new Date(),
    })
    .where(eq(einvoiceConnection.id, input.row.id))
    .returning();
  if (!row) throw conflict("einvoice_connection_conflict", "Tente de novo");
  await writeOrganizationIntegrationEvent(
    {
      organizationId: row.organizationId,
      actorUserId: input.userId,
      actorMemberId: input.memberId,
      action: "einvoice_delivery.updated",
      entityId: row.id,
      details: { provider: row.provider, environment: row.environment },
    },
    o,
  );
  return row;
}

export async function recordValidation(
  o: OrgDb,
  row: ConnectionRow,
  outcome:
    | { ok: true; accountName: string | null }
    | { ok: false; message: string },
): Promise<ConnectionRow> {
  const [updated] = await o
    .update(einvoiceConnection)
    .set(
      outcome.ok
        ? {
            lastValidatedAt: new Date(),
            lastValidationError: null,
            accountName: outcome.accountName ?? row.accountName,
            ...(row.status === "ACTION_REQUIRED"
              ? {
                  status: INTEGRATION_MACHINE.requireTargetOf(
                    row.status,
                    "recover",
                  ),
                }
              : {}),
          }
        : {
            lastValidationError: outcome.message,
            status: INTEGRATION_MACHINE.requireTargetOf(
              row.status,
              "require_action",
            ),
          },
    )
    .where(
      and(
        eq(einvoiceConnection.id, row.id),
        eq(einvoiceConnection.status, row.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "status_transition_conflict",
      "A integração mudou enquanto era testada; tente de novo",
    );
  }
  return updated;
}

export async function setEnabled(
  o: OrgDb,
  input: {
    row: ConnectionRow;
    enabled: boolean;
    userId: string;
    memberId: string;
  },
): Promise<ConnectionRow> {
  const { row } = input;
  if (input.enabled && row.status === "ACTION_REQUIRED") {
    throw conflict(
      "einvoice_connection_action_required",
      "Troque a chave antes de reativar a integração",
    );
  }
  const target = INTEGRATION_MACHINE.requireTargetOf(
    row.status,
    input.enabled ? "enable" : "disable",
  );
  if (target === row.status) return row;
  const [updated] = await o
    .update(einvoiceConnection)
    .set({
      status: target,
      disabledAt: input.enabled ? null : new Date(),
      updatedBy: input.userId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(einvoiceConnection.id, row.id),
        eq(einvoiceConnection.status, row.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "status_transition_conflict",
      "A integração mudou; tente de novo",
    );
  }
  await writeOrganizationIntegrationEvent(
    {
      organizationId: row.organizationId,
      actorUserId: input.userId,
      actorMemberId: input.memberId,
      action: input.enabled
        ? "einvoice_delivery.enabled"
        : "einvoice_delivery.disabled",
      entityId: row.id,
      details: { provider: row.provider },
    },
    o,
  );
  return updated;
}

export async function disconnect(
  o: OrgDb,
  input: { row: ConnectionRow; userId: string; memberId: string },
): Promise<ConnectionRow> {
  const { row } = input;
  const [updated] = await o
    .update(einvoiceConnection)
    .set({
      status: INTEGRATION_MACHINE.requireTargetOf(row.status, "disable"),
      encryptedSecret: null,
      secretIv: null,
      secretHint: null,
      webhookTokenHash: null,
      disabledAt: new Date(),
      updatedBy: input.userId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(einvoiceConnection.id, row.id),
        eq(einvoiceConnection.status, row.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "status_transition_conflict",
      "A integração mudou; tente de novo",
    );
  }
  await writeOrganizationIntegrationEvent(
    {
      organizationId: row.organizationId,
      actorUserId: input.userId,
      actorMemberId: input.memberId,
      action: "einvoice_delivery.disconnected",
      entityId: row.id,
      details: { provider: row.provider },
    },
    o,
  );
  return updated;
}

import { integrationEndpoints } from "@calibra-facil/contracts";
import {
  integrationConnection,
  integrationObjectLink,
  integrationSyncCursor,
  organizationIntegration,
} from "@calibra-facil/db/schema";
import { INTEGRATION_MACHINE } from "@calibra-facil/schemas/machines";
import { normalizeOmieConnectionConfig } from "@calibra-facil/shared";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { and, eq, sql } from "drizzle-orm";
import { isDatabaseError } from "../../../lib/db-errors";
import {
  conflict,
  DomainError,
  invalid,
  unprocessable,
} from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  type AuthVariables,
  requireLabProtected,
  requireOrgType,
  requireRole,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import { encryptIntegrationSecret } from "../integrations/credentials";
import { findOtherActiveFinancialErp } from "../integrations/integration-access";
import { pollOmieReceivables } from "../integrations/omie-billing-poll";
import { isOmieApiError } from "../integrations/omie-client";
import {
  checkOmieCredentials,
  createOmieClientForRecord,
  lastFour,
  listOmieCatalog,
  requireLabOmieIntegration,
  serializeOmieCredentials,
} from "../integrations/omie-connection";
import {
  writeIntegrationEvent,
  writeOrganizationIntegrationEvent,
} from "../integrations/records";
import type { IntegrationsBindings } from "../integrations/conta-azul-route";

/**
 * The Omie routes of Settings → Integrations (`/api/integrations/omie/*` and
 * `/api/integrations/:id/omie/*`). Validation, sync, schedule, toggle, runs
 * and drift are the shared integration routes (`./integrations.ts`).
 */
export const omieIntegrationsRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: IntegrationsBindings;
}>();

const adminOnly = [
  ...requireLabProtected,
  requireOrgType("LAB"),
  requireRole(["admin", "owner"]),
];

/** An Omie failure as the route's answer (422 for refused credentials). */
function omieFailure(error: unknown): unknown {
  if (isDatabaseError(error)) return error;
  if (isOmieApiError(error)) {
    if (error.kind === "auth" || error.kind === "addon_missing") {
      return unprocessable("omie_credentials_rejected", error.message);
    }
    if (
      error.kind === "unavailable" ||
      error.kind === "rate_limited" ||
      error.kind === "blocked" ||
      error.kind === "redundant"
    ) {
      return new DomainError({
        code: "omie_unavailable",
        status: 503,
        message: error.message,
      });
    }
  }
  return invalid("integration_request_failed", errorMessage(error));
}

async function requireActiveOmie(organizationId: string, id: string) {
  const record = await requireLabOmieIntegration(organizationId, id);
  if (record.integration.status !== "ACTIVE") {
    throw conflict(
      "integration_inactive",
      "A integração Omie precisa estar ativa para esta operação",
    );
  }
  return record;
}

mount(
  omieIntegrationsRouter,
  "/api/integrations",
  integrationEndpoints.connectOmie,
  adminOnly,
  async (c, { body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const organizationId = member.organizationId;

    const existingId = await orgDb(organizationId).transaction(async (o) => {
      const [row] = await o
        .select({ id: organizationIntegration.id })
        .from(organizationIntegration)
        .where(
          and(
            eq(organizationIntegration.organizationId, organizationId),
            eq(organizationIntegration.type, "financial_erp"),
            eq(organizationIntegration.provider, "omie"),
          ),
        )
        .limit(1);
      return row?.id ?? null;
    });
    const other = await orgDb(organizationId).transaction((o) =>
      findOtherActiveFinancialErp(
        { organizationId, exceptIntegrationId: existingId },
        o,
      ),
    );
    if (other) {
      throw conflict(
        "integration_erp_already_active",
        `Desative a integração ${other.name} antes de conectar o Omie: o Omie não fica ativo junto com outro ERP financeiro.`,
      );
    }

    // Omie answers the pair before anything is stored.
    let company: Awaited<ReturnType<typeof checkOmieCredentials>>;
    try {
      company = await checkOmieCredentials(body);
    } catch (error) {
      throw omieFailure(error);
    }

    const encrypted = encryptIntegrationSecret(
      serializeOmieCredentials(body),
      c.env,
    );

    const integrationId = await withOrg(
      organizationId,
      requestActor(c),
      async ({ o, tx }) => {
        // Two first-time connects of the same lab must not both insert.
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${`integration:omie:${organizationId}`}, 0))`,
        );
        const [existing] = await o
          .select({
            integration: organizationIntegration,
            connection: integrationConnection,
          })
          .from(organizationIntegration)
          .leftJoin(
            integrationConnection,
            eq(integrationConnection.integrationId, organizationIntegration.id),
          )
          .where(
            and(
              eq(organizationIntegration.organizationId, organizationId),
              eq(organizationIntegration.type, "financial_erp"),
              eq(organizationIntegration.provider, "omie"),
            ),
          )
          .limit(1);

        const previous = existing?.connection
          ? normalizeOmieConnectionConfig(existing.connection.config)
          : null;
        const config = normalizeOmieConnectionConfig({
          ...previous,
          appKeyLast4: lastFour(body.appKey),
          connectedCompanyName: company.companyName,
          connectedCompanyCnpj: company.companyCnpj,
        });
        const id = existing?.integration.id ?? crypto.randomUUID();

        if (existing) {
          // Credentials of another company: the old links and cursors name
          // records of that company, so they go (re-sync after).
          const companyChanged =
            Boolean(previous?.connectedCompanyCnpj) &&
            previous?.connectedCompanyCnpj !== company.companyCnpj;
          if (companyChanged) {
            await o
              .delete(integrationObjectLink)
              .where(eq(integrationObjectLink.integrationId, id));
            await o
              .delete(integrationSyncCursor)
              .where(eq(integrationSyncCursor.integrationId, id));
          }
          await o
            .update(organizationIntegration)
            .set({
              // `reconnect` of INTEGRATION_MACHINE: active from any status.
              status: INTEGRATION_MACHINE.requireTargetOf(
                existing.integration.status,
                "reconnect",
              ),
              lastValidatedAt: new Date(),
              lastValidationError: null,
              disabledAt: null,
              updatedBy: session.user.id,
              updatedAt: new Date(),
            })
            .where(eq(organizationIntegration.id, id));
        } else {
          await o.insert(organizationIntegration).values({
            id,
            organizationId,
            type: "financial_erp",
            provider: "omie",
            name: "Omie",
            status: "ACTIVE",
            lastValidatedAt: new Date(),
            createdBy: session.user.id,
            updatedBy: session.user.id,
          });
        }

        if (existing?.connection) {
          await o
            .update(integrationConnection)
            .set({
              config,
              encryptedSecret: encrypted.encryptedSecret,
              secretIv: encrypted.secretIv,
              updatedBy: session.user.id,
              updatedAt: new Date(),
            })
            .where(eq(integrationConnection.id, existing.connection.id));
        } else {
          await o.insert(integrationConnection).values({
            id: crypto.randomUUID(),
            integrationId: id,
            organizationId,
            credentialType: "bearer",
            config,
            encryptedSecret: encrypted.encryptedSecret,
            secretIv: encrypted.secretIv,
            createdBy: session.user.id,
            updatedBy: session.user.id,
          });
        }

        await writeIntegrationEvent(
          {
            integrationId: id,
            organizationId,
            level: "info",
            event: "integration.omie.connected",
            message: company.companyName
              ? `Omie conectado: ${company.companyName}`
              : "Omie conectado",
            details: {
              provider: "omie",
              appKeyLast4: config.appKeyLast4,
              companyCnpj: company.companyCnpj,
            },
          },
          o,
        );
        await writeOrganizationIntegrationEvent(
          {
            organizationId,
            actorUserId: session.user.id,
            actorMemberId: member.id,
            action: "integration.omie.connected",
            entityId: id,
            details: { provider: "omie", appKeyLast4: config.appKeyLast4 },
          },
          o,
        );
        return id;
      },
    );

    return { integrationId, companyName: company.companyName };
  },
);

mount(
  omieIntegrationsRouter,
  "/api/integrations",
  integrationEndpoints.updateOmieConfig,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const record = await requireLabOmieIntegration(
      member.organizationId,
      params.id,
    );
    const current = normalizeOmieConnectionConfig(record.connection.config);
    const pick = <T>(value: T | undefined, fallback: T) =>
      value === undefined ? fallback : value;
    const next = normalizeOmieConnectionConfig({
      ...current,
      defaultCategoryCode: pick(
        body.defaultCategoryCode,
        current.defaultCategoryCode,
      ),
      defaultAccountId: pick(body.defaultAccountId, current.defaultAccountId),
      billingMode: body.billingMode ?? current.billingMode,
      serviceOrderStage: body.serviceOrderStage ?? current.serviceOrderStage,
      defaultMunicipalServiceCode: pick(
        body.defaultMunicipalServiceCode,
        current.defaultMunicipalServiceCode,
      ),
      defaultLc116Code: pick(body.defaultLc116Code, current.defaultLc116Code),
      enabledTargets: { ...current.enabledTargets, ...body.enabledTargets },
    });

    await withOrg(member.organizationId, requestActor(c), async ({ o }) => {
      await o
        .update(integrationConnection)
        .set({
          config: next,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(eq(integrationConnection.integrationId, params.id));
      await writeIntegrationEvent(
        {
          integrationId: params.id,
          organizationId: member.organizationId,
          level: "info",
          event: "integration.omie.config_updated",
          message: "Configuração do Omie atualizada",
          details: { provider: "omie", fields: Object.keys(body) },
        },
        o,
      );
      await writeOrganizationIntegrationEvent(
        {
          organizationId: member.organizationId,
          actorUserId: session.user.id,
          actorMemberId: member.id,
          action: "integration.omie.config_updated",
          entityId: params.id,
          details: { provider: "omie", fields: Object.keys(body) },
        },
        o,
      );
    });

    return { success: true };
  },
);

mount(
  omieIntegrationsRouter,
  "/api/integrations",
  integrationEndpoints.listOmieCatalog,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const record = await requireActiveOmie(member.organizationId, params.id);
    try {
      return await listOmieCatalog({
        client: createOmieClientForRecord({ record, env: c.env }),
        catalog: params.catalog,
      });
    } catch (error) {
      throw omieFailure(error);
    }
  },
);

mount(
  omieIntegrationsRouter,
  "/api/integrations",
  integrationEndpoints.pollOmie,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    await requireActiveOmie(member.organizationId, params.id);
    try {
      const result = await pollOmieReceivables({
        integrationId: params.id,
        organizationId: member.organizationId,
        env: c.env,
        limit: body.limit,
      });
      await orgDb(member.organizationId).transaction((o) =>
        writeOrganizationIntegrationEvent(
          {
            organizationId: member.organizationId,
            actorUserId: session.user.id,
            actorMemberId: member.id,
            action: "integration.omie.payment_poll",
            entityId: params.id,
            details: {
              processedCount: result.processedCount,
              updatedCount: result.updatedCount,
            },
          },
          o,
        ),
      );
      return result;
    } catch (error) {
      if (!isDatabaseError(error)) {
        await orgDb(member.organizationId).transaction((o) =>
          writeIntegrationEvent(
            {
              integrationId: params.id,
              organizationId: member.organizationId,
              level: "error",
              event: "integration.omie.payment_poll.failed",
              message: errorMessage(error),
              details: { provider: "omie", trigger: "manual" },
            },
            o,
          ),
        );
      }
      throw omieFailure(error);
    }
  },
);

mount(
  omieIntegrationsRouter,
  "/api/integrations",
  integrationEndpoints.disconnectOmie,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const id = params.id;
    await requireLabOmieIntegration(member.organizationId, id);

    await withOrg(member.organizationId, requestActor(c), async ({ o }) => {
      // Links and cursors name records of the disconnected company.
      await o
        .delete(integrationObjectLink)
        .where(eq(integrationObjectLink.integrationId, id));
      await o
        .delete(integrationSyncCursor)
        .where(eq(integrationSyncCursor.integrationId, id));
      await o
        .delete(integrationConnection)
        .where(eq(integrationConnection.integrationId, id));
      await o
        .update(organizationIntegration)
        .set({
          status: "DISABLED",
          disabledAt: new Date(),
          lastValidationError: null,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(eq(organizationIntegration.id, id));
      await writeIntegrationEvent(
        {
          integrationId: id,
          organizationId: member.organizationId,
          level: "info",
          event: "integration.omie.disconnected",
          message: "Omie desconectado",
          details: { provider: "omie" },
        },
        o,
      );
      await writeOrganizationIntegrationEvent(
        {
          organizationId: member.organizationId,
          actorUserId: session.user.id,
          actorMemberId: member.id,
          action: "integration.omie.disconnected",
          entityId: id,
          details: { provider: "omie" },
        },
        o,
      );
    });

    return { success: true };
  },
);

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
import { and, eq, isNull } from "drizzle-orm";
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
  requireRole,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import { encryptIntegrationSecret } from "../integrations/credentials";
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
import { recordIntegrationFailure } from "../integrations/failure";
import type { IntegrationsBindings } from "../integrations/conta-azul-route";
import {
  buildCompanyCheck,
  listIntegrationLabUnits,
} from "../integrations/unit-coverage";
import {
  lockFinancialErpScopes,
  refuseOverlappingFinancialErp,
} from "../integrations/unit-scope";

export const omieIntegrationsRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: IntegrationsBindings;
}>();

const adminOnly = [...requireLabProtected, requireRole(["admin", "owner"])];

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
    const unitId = body.unitId;
    const sameScope =
      unitId === null
        ? isNull(organizationIntegration.unitId)
        : eq(organizationIntegration.unitId, unitId);

    await orgDb(organizationId).transaction(async (o) => {
      const [row] = await o
        .select({ id: organizationIntegration.id })
        .from(organizationIntegration)
        .where(
          and(
            eq(organizationIntegration.organizationId, organizationId),
            eq(organizationIntegration.type, "financial_erp"),
            eq(organizationIntegration.provider, "omie"),
            sameScope,
          ),
        )
        .limit(1);
      await refuseOverlappingFinancialErp(
        { organizationId, unitId, exceptIntegrationId: row?.id ?? null },
        o,
      );
    });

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
        await lockFinancialErpScopes(tx, organizationId);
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
              sameScope,
            ),
          )
          .limit(1);
        await refuseOverlappingFinancialErp(
          {
            organizationId,
            unitId,
            exceptIntegrationId: existing?.integration.id ?? null,
          },
          o,
        );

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
              status: INTEGRATION_MACHINE.requireTargetOf(
                existing.integration.status,
                "reconnect",
              ),
              lastValidatedAt: new Date(),
              lastValidationFailure: null,
              disabledAt: null,
              updatedBy: session.user.id,
              updatedAt: new Date(),
            })
            .where(eq(organizationIntegration.id, id));
        } else {
          await o.insert(organizationIntegration).values({
            id,
            organizationId,
            unitId,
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
            content: {
              key: "provider_connected",
              provider: "omie",
              companyName: company.companyName,
            },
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
        const companyCheck = buildCompanyCheck(
          {
            provider: "omie",
            unitId,
            config,
          },
          await listIntegrationLabUnits(o, organizationId),
        );
        if (companyCheck.status === "mismatch") {
          await writeIntegrationEvent(
            {
              integrationId: id,
              organizationId,
              level: "warning",
              event: "integration.company_mismatch",
              content: {
                key: "company_mismatch",
                provider: "omie",
                accountTaxId: companyCheck.accountCnpj,
                units: companyCheck.units
                  .filter((unit) => unit.matches === false)
                  .map((unit) => ({ name: unit.unitName, taxId: unit.cnpj })),
              },
              details: {
                provider: "omie",
                accountCnpj: companyCheck.accountCnpj,
                unitIds: companyCheck.units
                  .filter((unit) => unit.matches === false)
                  .map((unit) => unit.unitId),
              },
            },
            o,
          );
        }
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
          content: { key: "provider_config_updated", provider: "omie" },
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
              content: {
                key: "poll_failed",
                provider: "omie",
                poll: "paymentStatusPolling",
                failure: recordIntegrationFailure(error, {
                  integrationId: params.id,
                  surface: "omie-payment-poll",
                }),
              },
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
          lastValidationFailure: null,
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
          content: { key: "provider_disconnected", provider: "omie" },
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

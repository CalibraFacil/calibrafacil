import { einvoiceDeliveryEndpoints } from "@calibra-facil/contracts/einvoice-delivery";
import { einvoiceConnection } from "@calibra-facil/db/schema";
import {
  isDeliveryError,
  legalInvoiceFile,
  listLexwareCategories,
  oauthAuthorizationUrl,
} from "@calibra-facil/einvoice-delivery";
import type { CfdiSendOptions } from "@calibra-facil/shared/clearance";
import {
  einvoiceDeliveryProviderName,
  isLegalInvoiceProvider,
  isOAuthEInvoiceDeliveryProvider,
  type EInvoiceDeliveryChannel,
} from "@calibra-facil/shared/einvoice-delivery";
import { eq } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  conflict,
  DomainError,
  invalid,
  notFound,
} from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import {
  memberTimeZone,
  readLabSession,
  requireLabProtected,
  requireOrgType,
  requireRole,
  type AuthVariables,
  type MemberData,
} from "../../../middleware/permission";
import { createRouter } from "../../../server/router";
import { requireDocumentInUnitScope } from "../billing-document-access";
import {
  checkCredentials,
  connectionDtos,
  deliveryContext,
  disconnect,
  listConnectionRows,
  listUnitsWithProviders,
  recordValidation,
  replaceCsd,
  requireConnection,
  saveConnection,
  secretToStore,
  setEnabled,
  updateConnection,
} from "../einvoice-delivery/connections";
import { buildDatevExport } from "../einvoice-delivery/datev-export";
import { deliveryErrorText } from "../einvoice-delivery/errors";
import type { SubjectKind } from "../einvoice-delivery/plan";
import {
  fattureInCloudChallengeAllowed,
  isWebhookAddress,
  receiveAccountingWebhook,
  receiveFattureInCloudWebhook,
  receiveWebhook,
} from "../einvoice-delivery/webhook";
import {
  ensureFattureInCloudSubscription,
  legalInvoiceOptions,
  registerHoldedWebhook,
  removeLegalInvoiceWebhooks,
  resolveMoloniProduct,
} from "../einvoice-delivery/legal-connect";
import {
  OAUTH_NONCE_COOKIE,
  createOAuthState,
  oauthApp,
  oauthAppStates,
  oauthNonceCookieOptions,
  oauthReturnUrl,
  resolveDeliveryContext,
} from "../einvoice-delivery/accounting-auth";
import {
  accountingOptions,
  accountingProviderFailure,
  completeOAuth,
  revokeAuthorization,
} from "../einvoice-delivery/accounting-connect";
import {
  attemptTransmission,
  clearanceReceiptOf,
  loadSubject,
  queuePaymentComplement,
  queueTransmission,
  refreshTransmission,
  reloadTransmission,
  requeueTransmission,
  requestCancellation,
  requireTransmission,
  subjectDelivery,
  toTransmissionDto,
} from "../einvoice-delivery/transmissions";
import type { IntegrationsBindings } from "../integrations/conta-azul-route";
import { writeOrganizationIntegrationEvent } from "../integrations/records";
import type { NfseSigningEnv } from "../nfse/credential";

type DeliveryBindings = IntegrationsBindings & NfseSigningEnv;

type Bindings = { Variables: AuthVariables; Bindings: DeliveryBindings };

const DELIVERY = "/api/einvoice-delivery";
const DOCUMENTS = "/api/finance/documents";
const CREDIT_NOTES = "/api/finance/credit-notes";

export const einvoiceDeliveryRouter = createRouter<Bindings>();
export const financeDocumentDeliveryRouter = createRouter<Bindings>();
export const financeCreditNoteDeliveryRouter = createRouter<Bindings>();

const adminOnly = [
  ...requireLabProtected,
  requireOrgType("LAB"),
  requireRole(["admin", "owner"]),
];

function onlyDto<T>(dtos: T[]): T {
  const [dto] = dtos;
  if (!dto) throw conflict("einvoice_connection_conflict", "Tente de novo");
  return dto;
}

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.listConnections,
  adminOnly,
  async (c) => {
    const member = c.get("member");
    return orgDb(member.organizationId).transaction(async (o) => {
      const [rows, units] = await Promise.all([
        listConnectionRows(o, member.organizationId),
        listUnitsWithProviders(o, member.organizationId),
      ]);
      return {
        data: await connectionDtos(o, rows, c.env),
        oauthApps: oauthAppStates(c.env),
        units,
      };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.connect,
  adminOnly,
  async (c, { body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const secret = secretToStore(body);
    const verified = await checkCredentials(
      body.config,
      body.environment,
      secret,
    );
    const saved = await orgDb(member.organizationId).transaction((o) =>
      saveConnection(o, {
        organizationId: member.organizationId,
        userId: session.user.id,
        memberId: member.id,
        body,
        accountName: verified.accountName,
        env: c.env,
      }),
    );
    if (saved.row.provider === "holded") {
      await registerHoldedWebhook(saved.row, saved.webhookToken, c.env);
    }
    return orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(
        o,
        member.organizationId,
        saved.row.id,
      );
      return {
        data: onlyDto(await connectionDtos(o, [row], c.env)),
        webhookToken: saved.webhookToken,
      };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.updateConnection,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const current = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    let config = body.config;
    if (config.provider === "moloni") {
      try {
        config = await resolveMoloniProduct(current, config, c.env);
      } catch (error) {
        throw providerFailure(error, "Moloni");
      }
    }
    const updated = await orgDb(member.organizationId).transaction(
      async (o) => {
        const row = await requireConnection(
          o,
          member.organizationId,
          params.id,
        );
        return updateConnection(o, {
          row,
          userId: session.user.id,
          memberId: member.id,
          environment: body.environment,
          config,
        });
      },
    );
    if (
      updated.config.provider === "fatture_in_cloud" &&
      updated.remoteAccountId !== current.remoteAccountId
    ) {
      await ensureFattureInCloudSubscription(updated, c.env);
    }
    return orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(o, member.organizationId, params.id);
      return { data: onlyDto(await connectionDtos(o, [row], c.env)) };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.testConnection,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    if (row.status === "DISABLED") {
      throw conflict(
        "einvoice_connection_disabled",
        "Reative a integração antes de testá-la",
      );
    }
    let outcome:
      | { ok: true; accountName: string | null }
      | { ok: false; message: string };
    try {
      const context = await resolveDeliveryContext(row, c.env);
      const verified = await checkCredentials(
        context.config,
        context.environment,
        context.secret,
      );
      outcome = { ok: true, accountName: verified.accountName };
    } catch (error) {
      if (isDeliveryError(error)) {
        outcome = {
          ok: false,
          message: deliveryErrorText(
            error.code,
            error.providerCode,
            error.message,
          ),
        };
      } else if (error instanceof DomainError) {
        outcome = { ok: false, message: error.message };
      } else {
        throw error;
      }
    }
    return orgDb(member.organizationId).transaction(async (o) => {
      const updated = await recordValidation(o, row, outcome);
      return { data: onlyDto(await connectionDtos(o, [updated], c.env)) };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.setConnectionEnabled,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    return orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(o, member.organizationId, params.id);
      const updated = await setEnabled(o, {
        row,
        enabled: body.enabled,
        userId: session.user.id,
        memberId: member.id,
      });
      return { data: onlyDto(await connectionDtos(o, [updated], c.env)) };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.disconnect,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const current = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    await removeLegalInvoiceWebhooks(current, c.env);
    await revokeAuthorization(current, c.env);
    return orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(o, member.organizationId, params.id);
      const updated = await disconnect(o, {
        row,
        userId: session.user.id,
        memberId: member.id,
      });
      return { data: onlyDto(await connectionDtos(o, [updated], c.env)) };
    });
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.replaceCsd,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    return orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(o, member.organizationId, params.id);
      const updated = await replaceCsd(o, {
        row,
        csd: body,
        userId: session.user.id,
        memberId: member.id,
        env: c.env,
      });
      return { data: onlyDto(await connectionDtos(o, [updated], c.env)) };
    });
  },
);

function providerFailure(error: unknown, provider: string): unknown {
  if (!isDeliveryError(error)) return error;
  return new DomainError({
    code: "einvoice_provider_error",
    status: 502,
    message: `${provider}: ${deliveryErrorText(error.code, error.providerCode, error.message)}`,
  });
}

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.listLexwareCategories,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    const context = deliveryContext(row, c.env);
    const config = context.config;
    if (config.provider !== "lexware_office") {
      throw invalid(
        "einvoice_not_lexware",
        "Esta integração não é do Lexware Office",
      );
    }
    try {
      return { data: await listLexwareCategories({ ...context, config }) };
    } catch (error) {
      throw providerFailure(error, "Lexware Office");
    }
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.startAccountingOAuth,
  adminOnly,
  async (c, { params, body }) => {
    const member = c.get("member");
    const session = c.get("session");
    const provider = params.provider;
    if (!oauthApp(provider, c.env)) {
      throw conflict(
        "einvoice_oauth_app_missing",
        `Este servidor ainda não tem o aplicativo do ${einvoiceDeliveryProviderName(provider)} configurado`,
      );
    }
    const units = await orgDb(member.organizationId).transaction((o) =>
      listUnitsWithProviders(o, member.organizationId),
    );
    const unit = units.find((entry) => entry.id === body.unitId);
    if (!unit) throw notFound("unit_not_found", "Unidade não encontrada");
    if (!unit.providers.includes(provider)) {
      throw invalid(
        "einvoice_provider_not_offered",
        "Este provedor não atende o país da unidade",
      );
    }
    const app = oauthApp(provider, c.env);
    if (!app) throw conflict("einvoice_oauth_app_missing", "Tente de novo");
    const { state, nonce } = createOAuthState(
      {
        provider,
        organizationId: member.organizationId,
        userId: session.user.id,
        unitId: unit.id,
        returnTo: body.returnTo,
      },
      c.env,
    );
    await orgDb(member.organizationId).transaction((o) =>
      writeOrganizationIntegrationEvent(
        {
          organizationId: member.organizationId,
          actorUserId: session.user.id,
          actorMemberId: member.id,
          action: "einvoice_delivery.oauth_started",
          entityId: provider,
          details: { provider, unitId: unit.id },
        },
        o,
      ),
    );
    setCookie(
      c,
      OAUTH_NONCE_COOKIE,
      nonce,
      oauthNonceCookieOptions(provider, c.env),
    );
    return { data: { url: oauthAuthorizationUrl(provider, app, state) } };
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.getAccountingOptions,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    if (row.status === "DISABLED") {
      throw conflict(
        "einvoice_connection_disabled",
        "Reative a integração antes de configurá-la",
      );
    }
    try {
      return { data: await accountingOptions(row, c.env) };
    } catch (error) {
      throw accountingProviderFailure(
        error,
        einvoiceDeliveryProviderName(row.provider),
      );
    }
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.getLegalInvoiceOptions,
  adminOnly,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireConnection(o, member.organizationId, params.id),
    );
    if (row.status === "DISABLED") {
      throw conflict(
        "einvoice_connection_disabled",
        "Reative a integração antes de configurá-la",
      );
    }
    try {
      return { data: await legalInvoiceOptions(row, c.env) };
    } catch (error) {
      throw providerFailure(error, einvoiceDeliveryProviderName(row.provider));
    }
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.getLegalInvoiceFile,
  async (c, { params }) => {
    const member = c.get("member");
    const { row, connection } = await orgDb(member.organizationId).transaction(
      async (o) => {
        const found = await requireTransmission(o, member, params.id);
        const [owner] = await o
          .select()
          .from(einvoiceConnection)
          .where(eq(einvoiceConnection.id, found.connectionId))
          .limit(1);
        return { row: found, connection: owner ?? null };
      },
    );
    if (
      !connection ||
      !isLegalInvoiceProvider(connection.provider) ||
      !row.providerReference
    ) {
      throw notFound(
        "einvoice_transmission_not_found",
        "Este envio não tem documento no emissor",
      );
    }
    let file: Awaited<ReturnType<typeof legalInvoiceFile>>;
    try {
      file = await legalInvoiceFile(
        await resolveDeliveryContext(connection, c.env),
        row.providerReference,
        row.billingDocumentId !== null ? "invoice" : "credit_note",
        params.file,
      );
    } catch (error) {
      throw providerFailure(
        error,
        einvoiceDeliveryProviderName(connection.provider),
      );
    }
    if (!file) {
      throw notFound(
        "einvoice_transmission_not_found",
        "O emissor não oferece este arquivo",
      );
    }
    return new Response(
      new Blob([new Uint8Array(file.bytes)], { type: file.mimeType }),
      {
        headers: {
          "content-type": file.mimeType,
          "content-disposition": `attachment; filename="${file.fileName}"`,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  },
);

export const accountingOAuthCallbackRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: IntegrationsBindings;
}>().get("/:provider/callback", async (c) => {
  const provider = c.req.param("provider");
  const cookieNonce = getCookie(c, OAUTH_NONCE_COOKIE) ?? null;
  if (isOAuthEInvoiceDeliveryProvider(provider)) {
    const { path, secure } = oauthNonceCookieOptions(provider, c.env);
    deleteCookie(c, OAUTH_NONCE_COOKIE, { path, secure });
  }
  const outcome = await completeOAuth(
    {
      provider,
      code: c.req.query("code") ?? null,
      state: c.req.query("state") ?? null,
      realmId: c.req.query("realmId") ?? null,
      error: c.req.query("error") ?? null,
      cookieNonce,
      session: await readLabSession(c),
    },
    c.env,
  );
  return c.redirect(
    oauthReturnUrl(
      c.env,
      outcome.returnTo,
      outcome.ok
        ? { result: "connected", provider: outcome.provider }
        : { result: "error", reason: outcome.reason },
    ),
  );
});

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.getDatevExport,
  async (c, { params, query }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await orgDb(member.organizationId).transaction(async (o) => {
      const row = await requireConnection(o, member.organizationId, params.id);
      requireDocumentInUnitScope(member, row.unitId);
      const config = row.config;
      if (config.provider !== "datev") {
        throw invalid("einvoice_not_datev", "Esta integração não é do DATEV");
      }
      if (row.status !== "ACTIVE") {
        throw conflict(
          "einvoice_connection_inactive",
          "A integração DATEV está desativada",
        );
      }
      const built = await buildDatevExport(o, {
        organizationId: member.organizationId,
        unitId: row.unitId,
        config,
        from: query.from,
        to: query.to,
        timeZone: memberTimeZone(member),
        exportedBy: session.user.name,
        now: new Date(),
      });
      await o
        .update(einvoiceConnection)
        .set({ lastPolledAt: new Date() })
        .where(eq(einvoiceConnection.id, row.id));
      await writeOrganizationIntegrationEvent(
        {
          organizationId: member.organizationId,
          actorUserId: session.user.id,
          actorMemberId: member.id,
          action: "einvoice_delivery.datev_exported",
          entityId: row.id,
          details: {
            from: query.from,
            to: query.to,
            documents: built.documents,
            lines: built.lines,
          },
        },
        o,
      );
      return built;
    });
    const fileName = `DATEV_${query.from}_${query.to}.zip`;
    return new Response(
      new Blob([new Uint8Array(result.archive)], { type: "application/zip" }),
      {
        headers: {
          "content-type": "application/zip",
          "content-disposition": `attachment; filename="${fileName}"`,
          "cache-control": "private, no-store",
        },
      },
    );
  },
);

async function deliveryOf(member: MemberData, kind: SubjectKind, id: number) {
  return orgDb(member.organizationId).transaction(async (o) => {
    const subject = await loadSubject(
      o,
      member,
      kind,
      id,
      memberTimeZone(member),
    );
    return subjectDelivery(o, member.organizationId, subject);
  });
}

const KSEF_FIRST_POLL_MS = 2_000;

let firstPollDelay = KSEF_FIRST_POLL_MS;

export function setFirstPollDelayForTests(ms: number) {
  firstPollDelay = ms;
}

async function followUp(
  member: MemberData,
  env: DeliveryBindings,
  transmissionId: number,
) {
  const row = await reloadTransmission(member.organizationId, transmissionId);
  if (!row || row.provider !== "ksef" || row.status !== "SUBMITTED") return;
  await new Promise((resolve) => setTimeout(resolve, firstPollDelay));
  await refreshTransmission(member.organizationId, row, env).catch(() => null);
}

async function send(
  member: MemberData,
  env: DeliveryBindings,
  kind: SubjectKind,
  id: number,
  channel: EInvoiceDeliveryChannel,
  options: CfdiSendOptions | null,
) {
  const transmissionId = await queueTransmission({
    organizationId: member.organizationId,
    member,
    kind,
    id,
    channel,
    timeZone: memberTimeZone(member),
    options,
  });
  await attemptTransmission(member.organizationId, transmissionId, env);
  await followUp(member, env, transmissionId);
  return deliveryOf(member, kind, id);
}

mount(
  financeDocumentDeliveryRouter,
  DOCUMENTS,
  einvoiceDeliveryEndpoints.getDocumentDelivery,
  async (c, { params }) => ({
    data: await deliveryOf(c.get("member"), "invoice", params.id),
  }),
);

mount(
  financeDocumentDeliveryRouter,
  DOCUMENTS,
  einvoiceDeliveryEndpoints.sendDocument,
  async (c, { params, body }) => ({
    data: await send(
      c.get("member"),
      c.env,
      "invoice",
      params.id,
      body.channel,
      body.options ?? null,
    ),
  }),
);

mount(
  financeDocumentDeliveryRouter,
  DOCUMENTS,
  einvoiceDeliveryEndpoints.sendPaymentComplement,
  async (c, { params, body }) => {
    const member = c.get("member");
    const transmissionId = await queuePaymentComplement({
      organizationId: member.organizationId,
      member,
      documentId: params.id,
      receiptId: params.receiptId,
      paymentForm: body.paymentForm,
      timeZone: memberTimeZone(member),
    });
    await attemptTransmission(member.organizationId, transmissionId, c.env);
    return { data: await deliveryOf(member, "invoice", params.id) };
  },
);

mount(
  financeCreditNoteDeliveryRouter,
  CREDIT_NOTES,
  einvoiceDeliveryEndpoints.getCreditNoteDelivery,
  async (c, { params }) => ({
    data: await deliveryOf(c.get("member"), "credit_note", params.id),
  }),
);

mount(
  financeCreditNoteDeliveryRouter,
  CREDIT_NOTES,
  einvoiceDeliveryEndpoints.sendCreditNote,
  async (c, { params, body }) => ({
    data: await send(
      c.get("member"),
      c.env,
      "credit_note",
      params.id,
      body.channel,
      body.options ?? null,
    ),
  }),
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.retryTransmission,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction(async (o) => {
      const found = await requireTransmission(o, member, params.id);
      return requeueTransmission(o, found, member.userId);
    });
    await attemptTransmission(member.organizationId, row.id, c.env);
    const reloaded = await reloadTransmission(member.organizationId, row.id);
    return { data: toTransmissionDto(reloaded ?? row) };
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.refreshTransmission,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireTransmission(o, member, params.id),
    );
    if (row.status === "QUEUED") {
      await attemptTransmission(member.organizationId, row.id, c.env);
      const reloaded = await reloadTransmission(member.organizationId, row.id);
      return { data: toTransmissionDto(reloaded ?? row) };
    }
    try {
      const updated = await refreshTransmission(
        member.organizationId,
        row,
        c.env,
      );
      return { data: toTransmissionDto(updated) };
    } catch (error) {
      throw providerFailure(error, einvoiceDeliveryProviderName(row.provider));
    }
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.cancelTransmission,
  async (c, { params, body }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireTransmission(o, member, params.id),
    );
    try {
      const updated = await requestCancellation({
        organizationId: member.organizationId,
        row,
        reason: body.reason,
        replacement: body.replacement,
        userId: member.userId,
        env: c.env,
      });
      return { data: toTransmissionDto(updated) };
    } catch (error) {
      throw providerFailure(error, einvoiceDeliveryProviderName(row.provider));
    }
  },
);

mount(
  einvoiceDeliveryRouter,
  DELIVERY,
  einvoiceDeliveryEndpoints.getTransmissionReceipt,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireTransmission(o, member, params.id),
    );
    const receipt = clearanceReceiptOf(row);
    if (!receipt) {
      throw notFound(
        "einvoice_transmission_not_found",
        "Este envio ainda não tem comprovante",
      );
    }
    return new Response(receipt.xml, {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "content-disposition": `attachment; filename="${receipt.fileName}"`,
        "cache-control": "private, no-store",
      },
    });
  },
);

const MAX_WEBHOOK_BYTES = 256 * 1024;

function tooLarge(header: string | undefined): boolean {
  const length = Number(header ?? "0");
  return Number.isFinite(length) && length > MAX_WEBHOOK_BYTES;
}

export const einvoiceDeliveryWebhookRouter = createRouter<{
  Bindings: IntegrationsBindings;
}>()
  .post("/quickbooks", async (c) => {
    if (tooLarge(c.req.header("content-length"))) return c.body(null, 413);
    const result = await receiveAccountingWebhook({
      provider: "quickbooks_online",
      body: await c.req.text(),
      signature: c.req.header("intuit-signature"),
      env: c.env,
    });
    return c.body(null, result === "accepted" ? 200 : 401);
  })
  .post("/xero", async (c) => {
    if (tooLarge(c.req.header("content-length"))) return c.body(null, 413);
    const result = await receiveAccountingWebhook({
      provider: "xero",
      body: await c.req.text(),
      signature: c.req.header("x-xero-signature"),
      env: c.env,
    });
    return c.body(null, result === "accepted" ? 200 : 401);
  })
  .get("/fatture-in-cloud", (c) => {
    const challenge =
      c.req.header("x-fic-verification-challenge") ??
      c.req.query("x-fic-verification-challenge") ??
      null;
    if (
      !challenge ||
      !/^[A-Za-z0-9]{8,256}$/.test(challenge) ||
      !fattureInCloudChallengeAllowed(c.req.header("authorization"), c.env)
    ) {
      return c.body(null, 401);
    }
    return c.json({ verification: challenge });
  })
  .post("/fatture-in-cloud", async (c) => {
    if (tooLarge(c.req.header("content-length"))) return c.body(null, 413);
    const result = await receiveFattureInCloudWebhook({
      authorization: c.req.header("authorization"),
      type: c.req.header("ce-type"),
      subject: c.req.header("ce-subject"),
      body: await c.req.text(),
      env: c.env,
    });
    return c.body(null, result === "accepted" ? 200 : 401);
  })
  .post("/:publicId/:token", async (c) => {
    const length = Number(c.req.header("content-length") ?? "0");
    if (Number.isFinite(length) && length > MAX_WEBHOOK_BYTES) {
      throw new DomainError({
        code: "payload_too_large",
        status: 413,
        message: "Payload too large",
      });
    }
    const publicId = c.req.param("publicId");
    const token = c.req.param("token");
    const accepted =
      isWebhookAddress(publicId, token) &&
      (await receiveWebhook({
        publicId,
        token,
        body: await c.req.text(),
        signature: c.req.header("x-holded-webhook-signature"),
        env: c.env,
      }));
    if (!accepted) {
      throw notFound("not_found", "Endereço de webhook desconhecido");
    }
    return c.body(null, 204);
  });

import { nfseEndpoints } from "@calibra-facil/contracts";
import {
  financialAuditLog,
  nfseFiscalProfile,
  service,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import { lc116ItemOf, simplesActivityMismatch } from "@calibra-facil/schemas";
import { and, eq } from "drizzle-orm";
import {
  conflict,
  invalid,
  notFound,
  unprocessable,
} from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { type OrgContext, withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  requireRole,
  type AuthVariables,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import {
  checkOpenedCertificate,
  loadUnitNfseCredential,
  openWalletCertificate,
  type NfseSigningEnv,
} from "../nfse/credential";
import {
  applyNfseImport,
  fetchNfseForImport,
  requireImportableNfse,
  storeImportedNfseXml,
} from "../nfse/import";
import {
  applyNfseCancellation,
  registerNfseCancellation,
  requireCancelableNfse,
} from "../nfse/cancel";
import {
  checkNfseIssue,
  confirmNfseDraft,
  prepareNfseDrafts,
  type NfseDpsReadingEnv,
  resendNfse,
} from "../nfse/issue";
import {
  applyHeldNfseClosure,
  confirmForeignNote,
  requireHeldNfse,
} from "../nfse/close-held";
import { resolveDpsNumbering } from "../nfse/guards";
import { nfseProviderFor } from "../nfse/provider-factory";
import {
  insertLinkedNfse,
  linesOf,
  listNfseOfBillingDocument,
  loadOrganizationRef,
  prepareNfseLink,
  removeNfseRecord,
  requestNfseDanfse,
  requireNfseDocument,
  storeLinkedNfseFiles,
  toNfseDocumentDto,
} from "../nfse/documents";
import {
  listServiceFiscalCodes,
  loadNfseEmitter,
  loadNfseSettings,
  requireNfseUnit,
  toNfseSettingsResponse,
} from "../nfse/fiscal-settings";
import {
  nfseCancelEventObjectKey,
  nfseFileName,
  nfseObjectStore,
} from "../nfse/storage";
import { log } from "../../../lib/logger";

type NfseEnv = NfseSigningEnv & NfseDpsReadingEnv;

const PREFIX = "/api/finance/nfse";

const fiscalManagers = [requireRole(["owner", "admin"])];

export const financeNfseRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: NfseEnv;
}>();

function certificateRefused(message: string) {
  return unprocessable("nfse_certificate_refused", message);
}

async function assertCertificateMayIssue(
  ctx: Pick<OrgContext, "o" | "org">,
  env: NfseSigningEnv,
  unitId: number,
  certificateId: number,
  emitterCnpj: string | null,
) {
  const opened = await openWalletCertificate(
    ctx.o,
    env,
    ctx.org,
    unitId,
    certificateId,
  );
  if (!opened) {
    throw notFound("certificate_not_found", "Certificado não encontrado");
  }
  const check = checkOpenedCertificate(opened, emitterCnpj);
  if (!check.ok) throw certificateRefused(check.message);
}

async function auditFiscalChange(
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  entry: {
    entityType: "nfse_fiscal_profile" | "service_fiscal_code";
    entityId: number;
    action: string;
    changes: unknown;
  },
) {
  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: entry.entityType,
    entityId: String(entry.entityId),
    action: entry.action,
    changes: entry.changes,
    performedBy: ctx.actor.userId,
  });
}

mount(financeNfseRouter, PREFIX, nfseEndpoints.getSettings, async (c) => {
  const member = c.get("member");
  const unit = requireNfseUnit(member);
  const view = await orgDb(member.organizationId).transaction((o) =>
    loadNfseSettings(o, member.organizationId, unit.unitId),
  );
  return toNfseSettingsResponse(unit, view);
});

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.saveSettings,
  fiscalManagers,
  async (c, { body: input }) => {
    const member = c.get("member");
    const unit = requireNfseUnit(member);
    const env = c.env;

    const view = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const emitter = await loadNfseEmitter(ctx.o, ctx.org, unit.unitId);
        const [existing] = await ctx.o
          .select()
          .from(nfseFiscalProfile)
          .where(
            and(
              eq(nfseFiscalProfile.organizationId, ctx.org),
              eq(nfseFiscalProfile.unitId, unit.unitId),
            ),
          )
          .limit(1)
          .for("update");

        const movingToProduction =
          input.environment === "production" &&
          existing?.environment !== "production";
        if (movingToProduction && input.confirmProduction !== true) {
          throw invalid(
            "nfse_production_not_confirmed",
            "Confirme a mudança para produção: as notas emitidas passam a ter valor fiscal",
          );
        }

        const signingCertificateId = input.signingCertificateId ?? null;
        if (
          signingCertificateId !== null &&
          (signingCertificateId !== existing?.signingCertificateId ||
            movingToProduction)
        ) {
          await assertCertificateMayIssue(
            ctx,
            env,
            unit.unitId,
            signingCertificateId,
            emitter?.cnpj ?? null,
          );
        }

        const fallbackServiceId = input.fallbackServiceId ?? null;
        if (fallbackServiceId !== null) {
          const [fallback] = await ctx.o
            .select({ id: service.id })
            .from(service)
            .where(
              and(
                eq(service.id, fallbackServiceId),
                eq(service.organizationId, ctx.org),
                eq(service.unitId, unit.unitId),
              ),
            )
            .limit(1);
          if (!fallback) {
            throw notFound("nfse_service_not_found", "Serviço não encontrado");
          }
        }

        const sameSeries = existing?.dpsSeries === input.dpsSeries;
        if (
          existing &&
          sameSeries &&
          input.nextDpsNumber !== undefined &&
          input.nextDpsNumber < existing.nextDpsNumber
        ) {
          throw conflict(
            "nfse_dps_number_lowered",
            "O próximo número da DPS não pode ser menor que o atual nesta série",
          );
        }
        const nextDpsNumber = await resolveDpsNumbering(ctx, {
          unitId: unit.unitId,
          emitterCnpj: emitter?.cnpj ?? null,
          municipalityCode: input.municipalityCode,
          series: input.dpsSeries,
          requestedNumber: input.nextDpsNumber,
          currentNumber: existing && sameSeries ? existing.nextDpsNumber : null,
        });

        const values = {
          municipalRegistration: input.municipalRegistration,
          municipalityCode: input.municipalityCode,
          simplesOption: input.simplesOption,
          simplesTaxRegime: input.simplesTaxRegime ?? null,
          ibsCbsSimplesRegime:
            input.simplesOption !== "me_epp"
              ? null
              : input.ibsCbsSimplesRegime === undefined
                ? (existing?.ibsCbsSimplesRegime ?? null)
                : input.ibsCbsSimplesRegime,
          specialTaxRegime: input.specialTaxRegime,
          signingCertificateId,
          environment: input.environment,
          dpsSeries: input.dpsSeries,
          nextDpsNumber,
          approximateTaxBps: input.approximateTaxBps ?? null,
          fallbackServiceId,
        };
        const now = new Date();
        const production = movingToProduction
          ? { productionEnabledAt: now, productionEnabledBy: ctx.actor.userId }
          : {};

        if (existing) {
          await ctx.o
            .update(nfseFiscalProfile)
            .set({ ...values, ...production, updatedBy: ctx.actor.userId })
            .where(eq(nfseFiscalProfile.id, existing.id));
          await auditFiscalChange(ctx, {
            entityType: "nfse_fiscal_profile",
            entityId: existing.id,
            action: movingToProduction
              ? "nfse_profile.production_enabled"
              : "nfse_profile.updated",
            changes: {
              before: {
                municipalRegistration: existing.municipalRegistration,
                municipalityCode: existing.municipalityCode,
                simplesOption: existing.simplesOption,
                simplesTaxRegime: existing.simplesTaxRegime,
                ibsCbsSimplesRegime: existing.ibsCbsSimplesRegime,
                specialTaxRegime: existing.specialTaxRegime,
                signingCertificateId: existing.signingCertificateId,
                environment: existing.environment,
                dpsSeries: existing.dpsSeries,
                nextDpsNumber: existing.nextDpsNumber,
                approximateTaxBps: existing.approximateTaxBps,
                fallbackServiceId: existing.fallbackServiceId,
              },
              after: values,
            },
          });
        } else {
          const [created] = await ctx.o
            .insert(nfseFiscalProfile)
            .values({
              organizationId: ctx.org,
              unitId: unit.unitId,
              ...values,
              ...production,
              createdBy: ctx.actor.userId,
              updatedBy: ctx.actor.userId,
            })
            .returning({ id: nfseFiscalProfile.id });
          if (!created) throw new Error("nfse_fiscal_profile insert failed");
          await auditFiscalChange(ctx, {
            entityType: "nfse_fiscal_profile",
            entityId: created.id,
            action: movingToProduction
              ? "nfse_profile.production_enabled"
              : "nfse_profile.created",
            changes: { after: values },
          });
        }

        return loadNfseSettings(ctx.o, ctx.org, unit.unitId);
      },
    );
    return toNfseSettingsResponse(unit, view);
  },
);

mount(financeNfseRouter, PREFIX, nfseEndpoints.listServiceCodes, async (c) => {
  const member = c.get("member");
  const unit = requireNfseUnit(member);
  const data = await orgDb(member.organizationId).transaction((o) =>
    listServiceFiscalCodes(o, member.organizationId, unit.unitId),
  );
  return { unit, data };
});

async function requireUnitService(
  ctx: Pick<OrgContext, "o" | "org">,
  unitId: number,
  serviceId: number,
) {
  const [row] = await ctx.o
    .select({ id: service.id, name: service.name, isActive: service.isActive })
    .from(service)
    .where(
      and(
        eq(service.id, serviceId),
        eq(service.organizationId, ctx.org),
        eq(service.unitId, unitId),
      ),
    )
    .limit(1);
  if (!row) throw notFound("nfse_service_not_found", "Serviço não encontrado");
  return row;
}

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.saveServiceCode,
  fiscalManagers,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const unit = requireNfseUnit(member);

    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const target = await requireUnitService(
          ctx,
          unit.unitId,
          params.serviceId,
        );
        const [existing] = await ctx.o
          .select()
          .from(serviceFiscalCode)
          .where(
            and(
              eq(serviceFiscalCode.serviceId, target.id),
              eq(serviceFiscalCode.organizationId, ctx.org),
            ),
          )
          .limit(1)
          .for("update");

        const kept = <T>(given: T | undefined, stored: T | null | undefined) =>
          given === undefined ? (stored ?? null) : given;
        const values = {
          nationalTaxCode: input.nationalTaxCode,
          municipalTaxCode: input.municipalTaxCode,
          nbsCode: input.nbsCode,
          issRateBps: input.issRateBps,
          issRetention: input.issRetention,
          simplesActivityCode: kept(
            input.simplesActivityCode,
            existing?.simplesActivityCode,
          ),
          ibsCbsOperationAtLab: kept(
            input.ibsCbsOperationAtLab,
            existing?.ibsCbsOperationAtLab,
          ),
          ibsCbsOperationOnSite: kept(
            input.ibsCbsOperationOnSite,
            existing?.ibsCbsOperationOnSite,
          ),
          ibsCbsCst: kept(input.ibsCbsCst, existing?.ibsCbsCst),
          ibsCbsClassCode: kept(
            input.ibsCbsClassCode,
            existing?.ibsCbsClassCode,
          ),
        };
        if (
          (values.ibsCbsCst === null) !== (values.ibsCbsClassCode === null) ||
          (values.ibsCbsCst !== null &&
            values.ibsCbsClassCode !== null &&
            !values.ibsCbsClassCode.startsWith(values.ibsCbsCst))
        ) {
          throw invalid(
            "nfse_ibscbs_classification_invalid",
            "A situação tributária e a classificação tributária do IBS e da CBS vão juntas, e a classificação começa pelos 3 dígitos da situação",
          );
        }
        const activityMismatch = simplesActivityMismatch(
          values.nationalTaxCode,
          values.simplesActivityCode,
        );
        if (activityMismatch) {
          throw invalid("nfse_simples_activity_mismatch", activityMismatch);
        }
        const [saved] = existing
          ? await ctx.o
              .update(serviceFiscalCode)
              .set({ ...values, updatedBy: ctx.actor.userId })
              .where(eq(serviceFiscalCode.id, existing.id))
              .returning()
          : await ctx.o
              .insert(serviceFiscalCode)
              .values({
                organizationId: ctx.org,
                serviceId: target.id,
                ...values,
                updatedBy: ctx.actor.userId,
              })
              .returning();
        if (!saved) throw new Error("service_fiscal_code write failed");

        await auditFiscalChange(ctx, {
          entityType: "service_fiscal_code",
          entityId: target.id,
          action: existing
            ? "service_fiscal_code.updated"
            : "service_fiscal_code.created",
          changes: {
            before: existing
              ? {
                  nationalTaxCode: existing.nationalTaxCode,
                  municipalTaxCode: existing.municipalTaxCode,
                  nbsCode: existing.nbsCode,
                  issRateBps: existing.issRateBps,
                  issRetention: existing.issRetention,
                  simplesActivityCode: existing.simplesActivityCode,
                  ibsCbsOperationAtLab: existing.ibsCbsOperationAtLab,
                  ibsCbsOperationOnSite: existing.ibsCbsOperationOnSite,
                  ibsCbsCst: existing.ibsCbsCst,
                  ibsCbsClassCode: existing.ibsCbsClassCode,
                }
              : null,
            after: values,
          },
        });

        return {
          serviceId: target.id,
          serviceName: target.name,
          isActive: target.isActive,
          code: {
            ...values,
            lc116Item: lc116ItemOf(values.nationalTaxCode),
            updatedAt: saved.updatedAt,
          },
        };
      },
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.removeServiceCode,
  fiscalManagers,
  async (c, { params }) => {
    const member = c.get("member");
    const unit = requireNfseUnit(member);

    await withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const target = await requireUnitService(
        ctx,
        unit.unitId,
        params.serviceId,
      );
      const [removed] = await ctx.o
        .delete(serviceFiscalCode)
        .where(
          and(
            eq(serviceFiscalCode.serviceId, target.id),
            eq(serviceFiscalCode.organizationId, ctx.org),
          ),
        )
        .returning();
      if (!removed) return;
      await auditFiscalChange(ctx, {
        entityType: "service_fiscal_code",
        entityId: target.id,
        action: "service_fiscal_code.removed",
        changes: {
          before: {
            nationalTaxCode: removed.nationalTaxCode,
            municipalTaxCode: removed.municipalTaxCode,
            nbsCode: removed.nbsCode,
            issRateBps: removed.issRateBps,
            issRetention: removed.issRetention,
          },
        },
      });
    });
    return undefined;
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.listDocuments,
  async (c, input) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      listNfseOfBillingDocument(o, member, input.query.billingDocumentId),
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.linkDocument,
  async (c, { body: input }) => {
    const member = c.get("member");

    const { prepared, org } = await orgDb(member.organizationId).transaction(
      async (o) => ({
        prepared: await prepareNfseLink(o, member, input),
        org: await loadOrganizationRef(o, member.organizationId),
      }),
    );
    const store = prepared.xml || prepared.pdf ? nfseObjectStore() : null;
    const files = await storeLinkedNfseFiles(store, org, prepared);
    const row = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      insertLinkedNfse(ctx, prepared, files),
    );
    return { data: toNfseDocumentDto(row, []), warnings: prepared.warnings };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.removeDocument,
  async (c, { params }) => {
    const member = c.get("member");
    const objectKeys = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) => removeNfseRecord(ctx, member, params.id),
    );
    if (objectKeys.length > 0) {
      try {
        const store = nfseObjectStore();
        await Promise.all(objectKeys.map((key) => store.remove(key)));
      } catch (error) {
        log("warn", "nfse_object_cleanup_failed", {
          nfseDocumentId: params.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return undefined;
  },
);

mount(financeNfseRouter, PREFIX, nfseEndpoints.checkIssue, async (c, input) => {
  const member = c.get("member");
  return orgDb(member.organizationId).transaction((o) =>
    checkNfseIssue(o, member, input.query.billingDocumentId, new Date(), c.env),
  );
});

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.prepareIssue,
  async (c, { body: input }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      prepareNfseDrafts(ctx, member, input, new Date(), c.env),
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.confirmIssue,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      confirmNfseDraft(
        ctx,
        member,
        params.id,
        async (unitId) => {
          const opened = await loadUnitNfseCredential(
            ctx.o,
            c.env,
            ctx.org,
            unitId,
          );
          return opened.credential;
        },
        new Date(),
        { acceptIbsCbsOnTop: body?.acceptIbsCbsOnTop, env: c.env },
      ),
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.resendIssue,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      resendNfse(ctx, member, params.id),
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.cancelDocument,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const { target, credential, org } = await orgDb(
      member.organizationId,
    ).transaction(async (o) => {
      const found = await requireCancelableNfse(o, member, params.id);
      return {
        target: found,
        credential: await loadUnitNfseCredential(
          o,
          c.env,
          member.organizationId,
          found.unitId,
        ),
        org: await loadOrganizationRef(o, member.organizationId),
      };
    });

    const outcome = await registerNfseCancellation(
      nfseProviderFor(credential.credential),
      credential.credential,
      target,
      credential.settings.emitter.cnpj ?? "",
      input,
    );
    try {
      await nfseObjectStore().put(
        nfseCancelEventObjectKey(org, target.accessKey),
        Buffer.from(outcome.eventXml, "utf8"),
        "application/xml",
      );
    } catch (error) {
      log("warn", "nfse_cancel_event_not_stored", {
        nfseDocumentId: target.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    const applied = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) => applyNfseCancellation(ctx, member, target, input, outcome),
    );
    return { data: toNfseDocumentDto(applied.row, applied.lines) };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.closeHeldDocument,
  fiscalManagers,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const { target, credential } = await orgDb(
      member.organizationId,
    ).transaction(async (o) => {
      const found = await requireHeldNfse(o, member, params.id);
      return {
        target: found,
        credential: await loadUnitNfseCredential(
          o,
          c.env,
          member.organizationId,
          found.unitId,
        ),
      };
    });
    const foreign = await confirmForeignNote(
      nfseProviderFor(credential.credential),
      target,
    );
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const row = await applyHeldNfseClosure(
          ctx,
          member,
          target,
          foreign,
          input,
        );
        const lines = await linesOf(ctx.o, ctx.org, [row.id]);
        return toNfseDocumentDto(row, lines.get(row.id) ?? []);
      },
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.requestDanfse,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      requestNfseDanfse(ctx, member, params.id),
    );
    return { data };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.importDocument,
  async (c, { params }) => {
    const member = c.get("member");
    const { target, credential, org } = await orgDb(
      member.organizationId,
    ).transaction(async (o) => {
      const found = await requireImportableNfse(o, member, params.id);
      return {
        target: found,
        credential: await loadUnitNfseCredential(
          o,
          c.env,
          member.organizationId,
          found.row.unitId,
        ),
        org: await loadOrganizationRef(o, member.organizationId),
      };
    });

    const fetched = await fetchNfseForImport(
      nfseProviderFor(credential.credential),
      {
        accessKey: target.accessKey,
        environment: target.row.environment,
        emitterCnpj: credential.settings.emitter.cnpj,
      },
    );
    const file = await storeImportedNfseXml(nfseObjectStore(), org, fetched);
    const applied = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) => applyNfseImport(ctx, member, params.id, fetched, file),
    );
    return {
      data: toNfseDocumentDto(applied.row, applied.lines),
      result: {
        environment: fetched.environment,
        remoteState: fetched.remoteState,
        updatedFields: applied.updatedFields,
      },
    };
  },
);

mount(
  financeNfseRouter,
  PREFIX,
  nfseEndpoints.getDocumentFile,
  async (c, { params }) => {
    const member = c.get("member");
    const row = await orgDb(member.organizationId).transaction((o) =>
      requireNfseDocument(o, member, params.id),
    );
    const key = params.kind === "xml" ? row.xmlObjectKey : row.pdfObjectKey;
    if (!key || !row.accessKey) {
      throw notFound(
        "nfse_file_not_available",
        params.kind === "xml"
          ? "Esta NFS-e não tem o XML guardado"
          : "Esta NFS-e não tem o DANFSe guardado",
      );
    }
    const fileName = nfseFileName(row.accessKey, params.kind);
    return { url: await nfseObjectStore().signedUrl(key, fileName), fileName };
  },
);

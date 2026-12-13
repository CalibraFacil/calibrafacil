import { nfseEndpoints } from "@calibra-facil/contracts";
import {
  financialAuditLog,
  nfseFiscalProfile,
  organizationSigningCertificate,
  service,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import {
  inspectNfseCertificate,
  keyUsageAllowsNfse,
} from "@calibra-facil/nfse";
import {
  NFSE_CERTIFICATE_REFUSAL_MESSAGES,
  checkNfseCertificate,
  lc116ItemOf,
} from "@calibra-facil/schemas";
import {
  openSigningCredential,
  signingKeyringFromEnv,
} from "@calibra-facil/signing";
import { and, eq } from "drizzle-orm";
import {
  DomainError,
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
  insertLinkedNfse,
  listNfseOfBillingDocument,
  loadOrganizationRef,
  prepareNfseLink,
  removeNfseRecord,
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
import { nfseFileName, nfseObjectStore } from "../nfse/storage";
import { log } from "../../../lib/logger";

/**
 * The laboratory's own NFS-e: fiscal settings of the unit and fiscal codes of
 * its services. Reading needs the finance permission; changing a fiscal
 * setting is for owners and admins.
 */

interface NfseEnv {
  SIGNING_MASTER_KEY?: string;
  SIGNING_MASTER_KEY_ID?: string;
  SIGNING_MASTER_KEY_PREVIOUS?: string;
}

const PREFIX = "/api/finance/nfse";

const fiscalManagers = [requireRole(["owner", "admin"])];

export const financeNfseRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: NfseEnv;
}>();

function certificateRefused(message: string) {
  return unprocessable("nfse_certificate_refused", message);
}

/**
 * The certificate a unit chose for the NFS-e, checked in full: it is the
 * unit's, valid, an e-CNPJ of the emitter (an e-CPF is refused), and its key
 * usages are the ones the national API requires. The key usages are only in
 * the PKCS#12, so the credential is opened here; nothing of it is kept.
 */
async function assertCertificateMayIssue(
  ctx: Pick<OrgContext, "o" | "org">,
  env: NfseEnv,
  unitId: number,
  certificateId: number,
  emitterCnpj: string | null,
) {
  const [certificate] = await ctx.o
    .select()
    .from(organizationSigningCertificate)
    .where(
      and(
        eq(organizationSigningCertificate.id, certificateId),
        eq(organizationSigningCertificate.organizationId, ctx.org),
        eq(organizationSigningCertificate.unitId, unitId),
      ),
    )
    .limit(1);
  if (!certificate) {
    throw notFound("certificate_not_found", "Certificado não encontrado");
  }

  const keyring = env.SIGNING_MASTER_KEY ? signingKeyringFromEnv(env) : null;
  if (!keyring) {
    throw new DomainError({
      code: "signing_not_configured",
      status: 500,
      message: "Assinatura digital não configurada no servidor",
    });
  }
  const credential = openSigningCredential(
    {
      encryptedP12: certificate.encryptedP12,
      encryptedPassword: certificate.encryptedPassword,
      passwordIv: certificate.passwordIv,
      kekId: certificate.kekId,
      formatVersion: certificate.custodyFormatVersion,
    },
    {
      organizationId: ctx.org,
      unitId,
      serialNumber: certificate.serialNumber,
    },
    keyring,
  );
  // The holder comes from the certificate's own ICP-Brasil extension, which is
  // what the national system reads: a company certificate names a CNPJ, a
  // person's a CPF.
  const inspection = inspectNfseCertificate(
    credential.p12,
    credential.password,
  );
  const check = checkNfseCertificate({
    holderId: inspection.holder.cnpj ?? inspection.holder.cpf,
    emitterCnpj,
    validFrom: certificate.validFrom,
    validUntil: certificate.validUntil,
    revoked: !certificate.isActive || certificate.revokedAt !== null,
  });
  if (!check.ok) throw certificateRefused(check.message);
  if (!keyUsageAllowsNfse(inspection.keyUsage)) {
    throw certificateRefused(
      NFSE_CERTIFICATE_REFUSAL_MESSAGES.certificate_key_usage,
    );
  }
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

        // Production is an explicit act: the body must say so, each time the
        // unit moves to it.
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

        // The DPS counter never goes back within a series: a lower number was
        // already used, and the national system refuses a repeated DPS (E0014).
        const sameSeries = existing?.dpsSeries === input.dpsSeries;
        const nextDpsNumber =
          input.nextDpsNumber ??
          (existing && sameSeries ? existing.nextDpsNumber : 1);
        if (existing && sameSeries && nextDpsNumber < existing.nextDpsNumber) {
          throw conflict(
            "nfse_dps_number_lowered",
            "O próximo número da DPS não pode ser menor que o atual nesta série",
          );
        }

        const values = {
          municipalRegistration: input.municipalRegistration,
          municipalityCode: input.municipalityCode,
          simplesOption: input.simplesOption,
          simplesTaxRegime: input.simplesTaxRegime ?? null,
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

/** The unit's service named by the path, or 404: another unit's is not visible. */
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

        const values = {
          nationalTaxCode: input.nationalTaxCode,
          municipalTaxCode: input.municipalTaxCode,
          nbsCode: input.nbsCode,
          issRateBps: input.issRateBps,
          issRetention: input.issRetention,
        };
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

// ---------------------------------------------------------------------------
// NFS-e records: reading, linking a note issued elsewhere, removing
// ---------------------------------------------------------------------------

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

    // Read and check first; the files are stored outside any transaction; the
    // record and its audit row are one transaction.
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
    // The objects go after the commit; one left behind is only an orphan.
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

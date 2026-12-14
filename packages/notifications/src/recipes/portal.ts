import {
  customer,
  customerGroup,
  portalExportJob,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { inOrg, findAuditPackLaboratory } from "../lab-scope";
import { buildCertificateAmendedLinks } from "../portal-links";
import { getLabEmailBrand, getPortalBaseUrl } from "../delivery";
import {
  getJobDetails,
  getAssetDetails,
  adminsAndOwners,
  listPortalRecipientIds,
  getCustomerPortalContact,
  getLabTimeZone,
} from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

export const portalRecipes = {
  async *CERTIFICATE_READY({ jobId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const customerData = await getCustomerPortalContact(
      job.organizationId,
      job.customerId,
    );

    if (!customerData) return;

    const assetData = await getAssetDetails(job.organizationId, job.assetId);

    const portalUserIds = await listPortalRecipientIds(job.organizationId, {
      customerId: job.customerId,
    });

    const portalUrl = `${getPortalBaseUrl()}/certificates`;
    const emailBrand = await getLabEmailBrand(job.organizationId);

    for (const portalUserId of portalUserIds) {
      yield {
        recipientUserId: portalUserId,
        organizationId: job.organizationId,
        type: "CERTIFICATE_READY",
        priority: "HIGH",
        title: "Certificado de calibração disponível",
        message: `O certificado da calibração ${job.jobIdentifier} está pronto para download no portal.`,
        relatedEntity: {
          entityType: "job",
          entityId: jobId,
          jobId: job.jobIdentifier,
        },
        actionUrl: `/portal/certificates`,
        emailContext: {
          type: "certificate",
          data: {
            jobId: job.jobIdentifier,
            assetName: assetData?.name,
            customerName: customerData.name,
            portalUrl,
          },
        },
        emailBrand,
      };
    }
  },

  async *ASSET_FOUND_OUT_OF_TOLERANCE({ jobId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const customerData = await getCustomerPortalContact(
      job.organizationId,
      job.customerId,
    );

    if (!customerData) return;

    const assetData = await getAssetDetails(job.organizationId, job.assetId);

    const portalUserIds = await listPortalRecipientIds(job.organizationId, {
      customerId: job.customerId,
    });

    const portalUrl = `${getPortalBaseUrl()}/assets/${job.assetId}`;
    const emailBrand = await getLabEmailBrand(job.organizationId);
    const assetTag = assetData?.tag ?? String(job.assetId);

    for (const portalUserId of portalUserIds) {
      yield {
        recipientUserId: portalUserId,
        organizationId: job.organizationId,
        type: "ASSET_FOUND_OUT_OF_TOLERANCE",
        priority: "HIGH",
        title: "Ação requerida: avaliar impacto",
        message: `O instrumento ${assetTag} foi reprovado na condição "como recebido" na calibração ${job.jobIdentifier}. Avalie o impacto sobre medições anteriores no portal.`,
        relatedEntity: {
          entityType: "asset",
          entityId: job.assetId,
        },
        actionUrl: `/portal/assets/${job.assetId}`,
        emailContext: {
          type: "assetOot",
          data: {
            assetTag,
            assetName: assetData?.name,
            jobId: job.jobIdentifier,
            portalUrl,
          },
        },
        emailBrand,
      };
    }
  },

  async *AUDIT_PACK_READY({ exportId }) {
    const laboratoryId = await findAuditPackLaboratory(exportId);
    if (!laboratoryId) return;

    const [exportRow] = await inOrg(laboratoryId, (o) =>
      o
        .select({
          id: portalExportJob.id,
          labOrganizationId: portalExportJob.labOrganizationId,
          customerId: portalExportJob.customerId,
          customerGroupId: portalExportJob.customerGroupId,
          params: portalExportJob.params,
          certificateCount: portalExportJob.certificateCount,
          expiresAt: portalExportJob.expiresAt,
        })
        .from(portalExportJob)
        .where(eq(portalExportJob.id, exportId))
        .limit(1),
    );

    if (!exportRow) return;

    const { customerId, customerGroupId } = exportRow;
    const target =
      customerId !== null
        ? { customerId }
        : customerGroupId !== null
          ? { customerGroupId }
          : null;
    if (!target) return;
    const targetName = await inOrg(exportRow.labOrganizationId, async (o) => {
      if (customerId !== null) {
        const [row] = await o
          .select({ name: customer.name })
          .from(customer)
          .where(eq(customer.id, customerId))
          .limit(1);
        return row?.name;
      }
      const [row] = await o
        .select({ name: customerGroup.name })
        .from(customerGroup)
        .where(eq(customerGroup.id, customerGroupId ?? -1))
        .limit(1);
      return row?.name;
    });

    const portalUserIds = await listPortalRecipientIds(
      exportRow.labOrganizationId,
      target,
    );

    const timeZone = await getLabTimeZone(exportRow.labOrganizationId);
    const periodLabel = `${formatCalendarDate(exportRow.params.dateFrom, "date", { timeZone })} a ${formatCalendarDate(exportRow.params.dateTo, "date", { timeZone })}`;
    const expiresAtLabel = exportRow.expiresAt
      ? formatInstant(exportRow.expiresAt, "date", { timeZone })
      : undefined;
    const portalUrl = `${getPortalBaseUrl()}/certificates`;
    const emailBrand = await getLabEmailBrand(exportRow.labOrganizationId);

    for (const portalUserId of portalUserIds) {
      yield {
        recipientUserId: portalUserId,
        organizationId: exportRow.labOrganizationId,
        type: "AUDIT_PACK_READY",
        priority: "HIGH",
        title: "Pacote de auditoria disponível",
        message: `O pacote de auditoria do período ${periodLabel} está pronto para download no portal.`,
        relatedEntity: {
          entityType: "audit_pack",
          entityId: exportId,
        },
        actionUrl: `/portal/certificates`,
        emailContext: {
          type: "auditPack",
          data: {
            customerName: targetName,
            periodLabel,
            certificateCount: exportRow.certificateCount ?? 0,
            expiresAtLabel,
            portalUrl,
          },
        },
        emailBrand,
      };
    }
  },

  async *CERTIFICATE_AMENDED({ originalJobId, amendedJobId, reason }) {
    const originalJob = await getJobDetails(originalJobId);
    const amendedJob = await getJobDetails(amendedJobId);
    if (!originalJob || !amendedJob) return;

    const customerData = await getCustomerPortalContact(
      originalJob.organizationId,
      originalJob.customerId,
    );

    if (!customerData) return;

    const assetData = await getAssetDetails(
      originalJob.organizationId,
      originalJob.assetId,
    );

    const portalUserIds = await listPortalRecipientIds(
      originalJob.organizationId,
      { customerId: originalJob.customerId },
    );

    const { actionUrl, portalUrl } = buildCertificateAmendedLinks({
      portalBaseUrl: getPortalBaseUrl(),
      supersededJobIdentifier: originalJob.jobIdentifier,
    });
    const emailBrand = await getLabEmailBrand(originalJob.organizationId);

    for (const portalUserId of portalUserIds) {
      yield {
        recipientUserId: portalUserId,
        organizationId: originalJob.organizationId,
        type: "CERTIFICATE_AMENDED",
        priority: "HIGH",
        title: "Certificado de calibração retificado",
        message: `O certificado ${originalJob.jobIdentifier} foi retificado. Novo certificado: ${amendedJob.jobIdentifier}. Motivo: ${reason}`,
        relatedEntity: {
          entityType: "job",
          entityId: amendedJobId,
          jobId: amendedJob.jobIdentifier,
        },
        actionUrl,
        emailContext: {
          type: "certificate",
          data: {
            jobId: amendedJob.jobIdentifier,
            originalJobId: originalJob.jobIdentifier,
            assetName: assetData?.name,
            customerName: customerData.name,
            reason,
            portalUrl,
          },
        },
        emailBrand,
      };
    }

    const labAdmins = await adminsAndOwners(originalJob.organizationId);

    for (const adminId of labAdmins) {
      yield {
        recipientUserId: adminId,
        organizationId: originalJob.organizationId,
        type: "CERTIFICATE_AMENDED",
        priority: "HIGH",
        title: "Certificado retificado",
        message: `O certificado ${originalJob.jobIdentifier} foi retificado. Novo: ${amendedJob.jobIdentifier}. Motivo: ${reason}`,
        relatedEntity: {
          entityType: "job",
          entityId: amendedJobId,
          jobId: amendedJob.jobIdentifier,
        },
        actionUrl: await recordPath(
          originalJob.organizationId,
          "jobs",
          amendedJobId,
        ),
        emailContext: {
          type: "certificate",
          data: {
            jobId: amendedJob.jobIdentifier,
            originalJobId: originalJob.jobIdentifier,
            assetName: assetData?.name,
            customerName: customerData.name,
            reason,
            portalUrl: await recordPath(
              originalJob.organizationId,
              "jobs",
              amendedJobId,
            ),
          },
        },
      };
    }
  },
} satisfies Partial<NotificationRecipes>;

import { CERTIFICATE_ISSUED_JOB_STATUSES } from "@calibra-facil/schemas";
import { systemDb } from "@calibra-facil/db";
import { readPrimaryAccreditation } from "@calibra-facil/db/primary-accreditation";
import {
  asset,
  calibrationJob,
  calibrationMethod,
  customer,
  issuedCertificateSnapshot,
  organization,
  service,
} from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import {
  loadFrozenSeal,
  loadIssuedCertificateLanguage,
  loadIssuedSigning,
} from "../jobs";
import { orgDb } from "../../lib/org-db";

export async function findCertificateByVerificationToken(token: string) {
  const [job] = await systemDb
    .select({
      id: calibrationJob.id,
      organizationId: calibrationJob.organizationId,
      jobId: calibrationJob.jobId,
      certificateName: calibrationJob.certificateName,
      status: calibrationJob.status,
      certificateUrl: calibrationJob.certificateUrl,
      performedAt: calibrationJob.performedAt,
      approvedAt: calibrationJob.approvedAt,
      signatureMetadata: calibrationJob.signatureMetadata,
      supersedesId: calibrationJob.supersedesId,
      supersededById: calibrationJob.supersededById,
      amendmentNumber: calibrationJob.amendmentNumber,
      amendmentReason: calibrationJob.amendmentReason,
      supersededAt: calibrationJob.supersededAt,
      customerName: customer.name,
      assetName: asset.name,
      assetTag: asset.tag,
      serviceName: service.name,
      labName: organization.name,
      methodSnapshot: calibrationJob.methodSnapshot,
      scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
      serviceMethodAccreditedScope: calibrationMethod.accreditedScope,
    })
    .from(calibrationJob)
    .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
    .innerJoin(asset, eq(calibrationJob.assetId, asset.id))
    .innerJoin(service, eq(calibrationJob.serviceId, service.id))
    .innerJoin(organization, eq(calibrationJob.organizationId, organization.id))
    .leftJoin(calibrationMethod, eq(service.methodId, calibrationMethod.id))
    .where(
      and(
        eq(calibrationJob.verificationToken, token),
        inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
      ),
    )
    .limit(1);
  if (!job) return null;
  const accreditation = await readPrimaryAccreditation(
    systemDb,
    job.organizationId,
  );
  return {
    ...job,
    labAccreditationActive: accreditation.accreditationActive,
    labAccreditationValidFrom: accreditation.accreditationValidFrom,
    labAccreditationValidUntil: accreditation.accreditationValidUntil,
    labAccreditationNumber: accreditation.accreditationNumber,
    ...(await loadFrozenSeal(systemDb, job)),
    certificateLanguage: await loadIssuedCertificateLanguage(systemDb, job),
    issuedSigning: await loadIssuedSigning(systemDb, job),
  };
}

export async function findPublicAmendmentLink(
  organizationId: string,
  jobId: number,
) {
  const [linked] = await orgDb(organizationId).transaction((o) =>
    o
      .select({
        id: calibrationJob.id,
        jobId: calibrationJob.jobId,
        verificationToken: calibrationJob.verificationToken,
      })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.id, jobId),
          inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
        ),
      )
      .limit(1),
  );
  return linked ?? null;
}

export async function findCertificateSignatureByToken(token: string) {
  const [job] = await systemDb
    .select({
      signatureMetadata: calibrationJob.signatureMetadata,
      signatureVerdict: calibrationJob.signatureVerdict,
      certificateUrl: calibrationJob.certificateUrl,
      labCountry: organization.country,
    })
    .from(calibrationJob)
    .innerJoin(organization, eq(calibrationJob.organizationId, organization.id))
    .where(
      and(
        eq(calibrationJob.verificationToken, token),
        inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
      ),
    )
    .limit(1);
  return job ?? null;
}

export async function findCertificateIntegrityByToken(token: string) {
  const [job] = await systemDb
    .select({
      pdfSha256: issuedCertificateSnapshot.pdfSha256,
      signatureMetadata: calibrationJob.signatureMetadata,
      labCountry: organization.country,
    })
    .from(calibrationJob)
    .innerJoin(organization, eq(calibrationJob.organizationId, organization.id))
    .leftJoin(
      issuedCertificateSnapshot,
      eq(issuedCertificateSnapshot.jobId, calibrationJob.id),
    )
    .where(
      and(
        eq(calibrationJob.verificationToken, token),
        inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
      ),
    )
    .limit(1);
  return job ?? null;
}

export async function findCertificateDownloadByToken(token: string) {
  const [job] = await systemDb
    .select({ certificateUrl: calibrationJob.certificateUrl })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.verificationToken, token),
        inArray(calibrationJob.status, [...CERTIFICATE_ISSUED_JOB_STATUSES]),
      ),
    )
    .limit(1);
  return job ?? null;
}

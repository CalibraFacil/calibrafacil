import { CERTIFICATE_ISSUED_JOB_STATUSES } from "@calibra-facil/schemas";
import {
  calibrationJob,
  serviceOrder,
  serviceOrderCertificateLink,
} from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { recomputeCertificateRelease } from "./certificate-release";
import { orgDb } from "../../lib/org-db";

/**
 * Read every calibration job of any service order pointing at the given
 * billing document — opened from the order or linked to it (spec §3.6) —
 * then trigger a release-state recompute for each. Read-only with respect to
 * `calibration_job.status` and `issued_certificate_snapshot.status` — the
 * recompute only writes `certificate_release` + `certificate_release_audit_log`.
 *
 * Called after the financial reconciliation loop writes a billing-document
 * or installment status change.
 */
export async function recomputeCertificateReleasesForBillingDocument(params: {
  organizationId: string;
  billingDocumentId: number;
}): Promise<{ recomputedJobIds: number[] }> {
  const linkedJobs = await orgDb(params.organizationId).transaction(
    async (o) => {
      const billedOrder = and(
        eq(serviceOrder.organizationId, params.organizationId),
        eq(serviceOrder.billingDocumentId, params.billingDocumentId),
      );
      const issued = inArray(
        calibrationJob.status,
        CERTIFICATE_ISSUED_JOB_STATUSES,
      );
      const linked = await o
        .select({ jobId: calibrationJob.id })
        .from(serviceOrderCertificateLink)
        .innerJoin(
          serviceOrder,
          eq(serviceOrder.id, serviceOrderCertificateLink.serviceOrderId),
        )
        .innerJoin(
          calibrationJob,
          eq(calibrationJob.id, serviceOrderCertificateLink.certificateJobId),
        )
        .where(and(billedOrder, issued));
      const opened = await o
        .select({ jobId: calibrationJob.id })
        .from(calibrationJob)
        .innerJoin(
          serviceOrder,
          eq(serviceOrder.id, calibrationJob.sourceServiceOrderId),
        )
        .where(
          and(
            eq(calibrationJob.organizationId, params.organizationId),
            billedOrder,
            issued,
          ),
        );
      return [...new Set([...opened, ...linked].map((row) => row.jobId))].map(
        (jobId) => ({ jobId }),
      );
    },
  );

  const recomputedJobIds: number[] = [];
  for (const link of linkedJobs) {
    const result = await orgDb(params.organizationId).transaction((o) =>
      recomputeCertificateRelease(
        {
          organizationId: params.organizationId,
          calibrationJobId: link.jobId,
          source: "system_reconciliation",
          actorUserId: null,
        },
        o,
      ),
    );
    if (result) recomputedJobIds.push(link.jobId);
  }

  return { recomputedJobIds };
}

import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import { toCalendarDate } from "@calibra-facil/shared/calendar-date";
import {
  commercialAgreement,
  commercialAgreementServiceTerm,
  commercialAgreementUnitScope,
} from "@calibra-facil/db/schema";
import type { CommercialAgreementStatus } from "@calibra-facil/shared";
import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";

/**
 * The agreement term that prices a service for a customer and unit: the
 * customer's newest active agreement in force whose unit scope admits the
 * unit and that has an active term for the service (the unit's own term
 * first, then the agreement-wide one). Reads only; shared by the commercial
 * snapshot (finance.ts) and the order's calibration prices
 * (job-billing-ownership.ts), so a job with no snapshot is priced the same way
 * in readiness as in the document.
 */
export type AgreementResolution = {
  agreement: typeof commercialAgreement.$inferSelect;
  term: typeof commercialAgreementServiceTerm.$inferSelect | null;
} | null;

export async function resolveApplicableAgreement(
  params: {
    customerId: number;
    organizationId: string;
    serviceId: number;
    unitId: number;
    referenceDate?: Date;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<AgreementResolution> {
  // The effective dates are calendar days: compare them with the laboratory's
  // day of the reference instant (a `date` column would read a bare instant in
  // the default zone).
  const referenceDate = toCalendarDate(
    params.referenceDate ?? new Date(),
    await readLabTimeZone(executor, params.organizationId),
  );
  const agreements = await executor
    .select()
    .from(commercialAgreement)
    .where(
      and(
        eq(commercialAgreement.organizationId, params.organizationId),
        eq(commercialAgreement.customerId, params.customerId),
        eq(
          commercialAgreement.status,
          "ACTIVE" satisfies CommercialAgreementStatus,
        ),
        lte(commercialAgreement.effectiveFrom, referenceDate),
        or(
          isNull(commercialAgreement.effectiveTo),
          gte(commercialAgreement.effectiveTo, referenceDate),
        ),
      ),
    )
    .orderBy(
      desc(commercialAgreement.effectiveFrom),
      desc(commercialAgreement.id),
    );

  for (const agreement of agreements) {
    const scopedUnits = await executor
      .select({ unitId: commercialAgreementUnitScope.unitId })
      .from(commercialAgreementUnitScope)
      .where(eq(commercialAgreementUnitScope.agreementId, agreement.id));

    if (
      scopedUnits.length > 0 &&
      !scopedUnits.some((entry) => entry.unitId === params.unitId)
    ) {
      continue;
    }

    const terms = await executor
      .select()
      .from(commercialAgreementServiceTerm)
      .where(
        and(
          eq(commercialAgreementServiceTerm.agreementId, agreement.id),
          eq(commercialAgreementServiceTerm.serviceId, params.serviceId),
          eq(commercialAgreementServiceTerm.isActive, true),
          or(
            eq(commercialAgreementServiceTerm.unitId, params.unitId),
            isNull(commercialAgreementServiceTerm.unitId),
          ),
        ),
      )
      .orderBy(desc(commercialAgreementServiceTerm.unitId));

    const exactTerm =
      terms.find((term) => term.unitId === params.unitId) ??
      terms.find((term) => term.unitId === null) ??
      null;

    if (!exactTerm) {
      continue;
    }

    return { agreement, term: exactTerm };
  }

  return null;
}

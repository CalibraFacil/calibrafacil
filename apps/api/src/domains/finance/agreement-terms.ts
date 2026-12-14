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

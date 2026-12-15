import type { OrgDb } from "@calibra-facil/db/for-org";
import { organization, organizationUnit } from "@calibra-facil/db/schema";
import { accountingTaxKeysForSeller } from "@calibra-facil/shared/accounting-sync";
import { effectiveTaxCountry } from "@calibra-facil/shared/tax";
import { eq } from "drizzle-orm";
import { loadLabTaxRegistrations } from "../billing-taxes";

export async function sellerTaxKeys(
  o: OrgDb,
  organizationId: string,
  unitId: number,
): Promise<string[]> {
  const [[lab], [unit], registrations] = await Promise.all([
    o
      .select({
        country: organization.country,
      })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1),
    o
      .select({
        country: organizationUnit.country,
        subdivision: organizationUnit.subdivision,
      })
      .from(organizationUnit)
      .where(eq(organizationUnit.id, unitId))
      .limit(1),
    loadLabTaxRegistrations(o),
  ]);
  return accountingTaxKeysForSeller({
    country: effectiveTaxCountry(unit?.country ?? lab?.country ?? null),
    subdivision: unit?.subdivision ?? null,
    vatNumberCountry: null,
    registrations,
  });
}

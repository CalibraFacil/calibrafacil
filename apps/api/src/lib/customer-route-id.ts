import { parseNumericRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import { slugifyRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { customer, partyIdentifier } from "@calibra-facil/db/schema";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { customerPrimaryIdentifier } from "./party-identifiers";

const CUSTOMER_ROUTE_SLUG_SCAN_LIMIT = 500;
const MAX_CUSTOMER_ID = 2_147_483_647;

export async function resolveCustomerRouteId(
  identifier: string,
  labOrganizationId: string,
  executor: OrgDb,
): Promise<number | null> {
  const legacyId = parseNumericRouteIdentifier(identifier);
  const directConditions = [
    sql`exists (select 1 from ${partyIdentifier} where ${partyIdentifier.ownerKind} = 'customer' and ${partyIdentifier.customerId} = ${customer.id} and (${partyIdentifier.display} = ${identifier} or ${partyIdentifier.value} = ${identifier}))`,
  ];
  if (legacyId !== null && legacyId <= MAX_CUSTOMER_ID) {
    directConditions.unshift(eq(customer.id, legacyId));
  }
  const [directMatch] = await executor
    .select({ id: customer.id })
    .from(customer)
    .where(
      and(
        eq(customer.labOrganizationId, labOrganizationId),
        or(...directConditions)!,
      ),
    )
    .limit(1);
  if (directMatch) {
    return directMatch.id;
  }
  const scopedCustomers = await executor
    .select({
      id: customer.id,
      name: customer.name,
      taxId: customerPrimaryIdentifier,
    })
    .from(customer)
    .where(eq(customer.labOrganizationId, labOrganizationId))
    .orderBy(asc(customer.id))
    .limit(CUSTOMER_ROUTE_SLUG_SCAN_LIMIT);
  const match = scopedCustomers.find(
    (candidate) =>
      (candidate.taxId &&
        slugifyRouteIdentifier(candidate.taxId) === identifier) ||
      slugifyRouteIdentifier(candidate.name) === identifier,
  );
  return match?.id ?? null;
}

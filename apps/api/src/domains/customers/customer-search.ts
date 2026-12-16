import type { OrgDb } from "@calibra-facil/db/for-org";
import { customer, partyIdentifier } from "@calibra-facil/db/schema";
import { ilike, or, sql, type SQL } from "drizzle-orm";
import { customerIdentifierLike } from "../../lib/party-identifiers";
import { resolveTextSearch, textSearchCondition } from "../../lib/search";

const IDENTIFIER_SEARCH_MIN_LENGTH = 3;

function normalizedIdentifierQuery(query: string): string {
  return query.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function customerBroadSearchCondition(query: string, organizationId: string) {
  const pattern = `%${query}%`;
  const identifierQuery = normalizedIdentifierQuery(query);
  return or(
    sql`lower(immutable_unaccent(${customer.name})) like lower(immutable_unaccent(${pattern}))`,
    sql`lower(immutable_unaccent(${customer.tradeName})) like lower(immutable_unaccent(${pattern}))`,
    customerIdentifierLike(pattern),
    ilike(customer.email, pattern),
    identifierQuery.length >= IDENTIFIER_SEARCH_MIN_LENGTH
      ? sql`${customer.id} in (select ${partyIdentifier.customerId} from ${partyIdentifier} where ${partyIdentifier.organizationId} = ${organizationId} and ${partyIdentifier.ownerKind} = 'customer' and ${partyIdentifier.value} like ${`%${identifierQuery}%`})`
      : undefined,
  );
}

export async function customerTextSearch(
  o: OrgDb,
  query: string | undefined,
): Promise<SQL | undefined> {
  const text = query?.trim();
  if (!text) return undefined;
  return textSearchCondition(
    await resolveTextSearch(o, "customer", text),
    customer.id,
    () => customerBroadSearchCondition(text, o.organizationId),
  );
}

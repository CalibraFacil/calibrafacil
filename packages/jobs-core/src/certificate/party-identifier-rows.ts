import {
  freezeIdentifiers,
  type FrozenIdentifier,
} from "@calibra-facil/certificate-data";
import type { QueryResultRow } from "pg";

export const PARTY_IDENTIFIER_QUERY = `
  SELECT owner_kind, scheme, display, issuing_country, is_primary
  FROM party_identifier
  WHERE organization_id = $1
    AND (owner_kind = 'organization'
      OR (owner_kind = 'customer' AND customer_id = $2))
  ORDER BY id
`;

export function identifiersOwnedBy(
  rows: readonly QueryResultRow[] | undefined,
  ownerKind: "organization" | "customer",
): FrozenIdentifier[] {
  return freezeIdentifiers(
    (rows ?? [])
      .filter((row) => row.owner_kind === ownerKind)
      .map((row) => ({
        scheme: String(row.scheme),
        display: String(row.display),
        issuingCountry:
          typeof row.issuing_country === "string" ? row.issuing_country : null,
        isPrimary: row.is_primary === true,
      })),
  );
}

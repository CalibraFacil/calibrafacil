import { slugifyRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import {
  PartyIdentifierSchema,
  type PartyIdentifier,
} from "@calibra-facil/schemas";
import type { LocalDatabase } from "./database";
import { localRecordPublicId, stableLocalNumericId } from "./ids";
import { toRecord } from "@calibra-facil/shared/record";

export type LocalCustomersListInput = {
  page: number;
  limit: number;
  query?: string;
};

export type LocalCustomersListData = {
  data: Array<{
    id: number;
    publicId: string;
    name: string;
    country: string | null;
    identifiers: PartyIdentifier[];
    email: string | null;
    phone: string | null;
    address: Record<string, unknown> | null;
    compliance: Record<string, unknown> | null;
    financialSummary: {
      openDocumentsCount: number;
      overdueDocumentsCount: number;
      openBalanceCents: number;
      overdueBalanceCents: number;
      overdueBalanceFlag: boolean;
    };
    createdAt: string;
    updatedAt: string;
    syncState: string;
  }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type LocalCustomer = LocalCustomersListData["data"][number];

type LocalCustomerListRow = {
  id: string;
  remote_id: number | null;
  public_id: string | null;
  name: string;
  country: string | null;
  identifiers_json: string | null;
  email: string | null;
  phone: string | null;
  address_json: string | null;
  compliance_json: string | null;
  updated_at: string;
  sync_state: string;
};

export function listLocalCustomers(
  database: LocalDatabase,
  input: LocalCustomersListInput,
): LocalCustomersListData {
  const page = Math.max(1, input.page);
  const limit = Math.max(1, Math.min(input.limit, 100));
  const offset = (page - 1) * limit;
  const conditions: string[] = ["deleted_at IS NULL"];
  const params: Record<string, string | number> = {};

  if (input.query) {
    conditions.push(`(
      name LIKE @query OR
      email LIKE @query OR
      EXISTS (
        SELECT 1
        FROM json_each(
          CASE WHEN json_valid(customers.identifiers_json)
            THEN customers.identifiers_json
            ELSE '[]'
          END
        ) AS identifier
        WHERE json_extract(identifier.value, '$.value') LIKE @query
          OR json_extract(identifier.value, '$.display') LIKE @query
      )
    )`);
    params.query = `%${input.query}%`;
  }

  const whereClause = conditions.join(" AND ");
  const totalRow = database
    .prepare<typeof params, { total: number }>(
      `
SELECT COUNT(*) AS total
FROM customers
WHERE ${whereClause}
`,
    )
    .get(params);

  const pageParams = { ...params, limit, offset };
  const rows = database
    .prepare<typeof pageParams, LocalCustomerListRow>(
      `
SELECT
  id,
  remote_id,
  public_id,
  name,
  country,
  identifiers_json,
  email,
  phone,
  address_json,
  compliance_json,
  updated_at,
  sync_state
FROM customers
WHERE ${whereClause}
ORDER BY name ASC
LIMIT @limit OFFSET @offset
`,
    )
    .all(pageParams);

  return {
    data: rows.map(toLocalCustomer),
    pagination: {
      page,
      limit,
      total: totalRow?.total ?? 0,
      totalPages: Math.ceil((totalRow?.total ?? 0) / limit),
    },
  };
}

export function getLocalCustomerDetail(
  database: LocalDatabase,
  identifier: string,
): LocalCustomer | null {
  const row = resolveLocalCustomerRow(database, identifier);
  return row ? toLocalCustomer(row) : null;
}

function resolveLocalCustomerRow(
  database: LocalDatabase,
  identifier: string,
): LocalCustomerListRow | null {
  const numericIdentifier = Number(identifier);
  const hasNumericIdentifier =
    Number.isInteger(numericIdentifier) && numericIdentifier > 0;
  const directRow = database
    .prepare<
      {
        identifier: string;
        numericIdentifier: number | null;
        hasNumericIdentifier: number;
      },
      LocalCustomerListRow
    >(
      `
SELECT
  id,
  remote_id,
  public_id,
  name,
  country,
  identifiers_json,
  email,
  phone,
  address_json,
  compliance_json,
  updated_at,
  sync_state
FROM customers
WHERE deleted_at IS NULL
  AND (
    id = @identifier OR
    public_id = @identifier OR
    EXISTS (
      SELECT 1
      FROM json_each(
        CASE WHEN json_valid(customers.identifiers_json)
          THEN customers.identifiers_json
          ELSE '[]'
        END
      ) AS identifier
      WHERE json_extract(identifier.value, '$.value') = @identifier
        OR json_extract(identifier.value, '$.display') = @identifier
    ) OR
    (@hasNumericIdentifier = 1 AND remote_id = @numericIdentifier)
  )
LIMIT 1
`,
    )
    .get({
      identifier,
      numericIdentifier: hasNumericIdentifier ? numericIdentifier : null,
      hasNumericIdentifier: hasNumericIdentifier ? 1 : 0,
    });

  if (directRow) return directRow;

  const rows = database
    .prepare<[], LocalCustomerListRow>(
      `
SELECT
  id,
  remote_id,
  public_id,
  name,
  country,
  identifiers_json,
  email,
  phone,
  address_json,
  compliance_json,
  updated_at,
  sync_state
FROM customers
WHERE deleted_at IS NULL
`,
    )
    .all();
  const normalizedIdentifier = slugifyRouteIdentifier(identifier);
  const slugMatch = rows.find((candidate) => {
    const taxId = primaryIdentifierDisplay(
      mirroredCustomerIdentifiers(parseJson(candidate.identifiers_json)),
    );
    return (
      slugifyRouteIdentifier(candidate.name) === normalizedIdentifier ||
      (taxId !== null && slugifyRouteIdentifier(taxId) === normalizedIdentifier)
    );
  });
  if (slugMatch) return slugMatch;

  if (!hasNumericIdentifier) return null;

  return (
    rows.find((candidate) => {
      return stableLocalNumericId(candidate.id) === numericIdentifier;
    }) ?? null
  );
}

function toLocalCustomer(row: LocalCustomerListRow): LocalCustomer {
  return {
    id: row.remote_id ?? stableLocalNumericId(row.id),
    publicId: localRecordPublicId({
      publicId: row.public_id,
      remoteId: row.remote_id,
      localId: row.id,
    }),
    name: row.name,
    country: row.country,
    identifiers:
      mirroredCustomerIdentifiers(parseJson(row.identifiers_json)) ?? [],
    email: row.email,
    phone: row.phone,
    address: parseJsonRecordOrNull(row.address_json),
    compliance: parseJsonRecordOrNull(row.compliance_json),
    financialSummary: {
      openDocumentsCount: 0,
      overdueDocumentsCount: 0,
      openBalanceCents: 0,
      overdueBalanceCents: 0,
      overdueBalanceFlag: false,
    },
    createdAt: row.updated_at,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
  };
}

function parseJson(value: string | null) {
  if (!value) return null;

  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return null;
  }
}

function parseJsonRecordOrNull(value: string | null) {
  const record = toRecord(parseJson(value));
  return Object.keys(record).length > 0 ? record : null;
}

export function mirroredCustomerCountry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const country = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : null;
}

export function mirroredCustomerIdentifiers(
  value: unknown,
): PartyIdentifier[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((item: unknown) => {
    const parsed = PartyIdentifierSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export function primaryIdentifierDisplay(
  identifiers: readonly PartyIdentifier[] | null,
): string | null {
  if (!identifiers || identifiers.length === 0) return null;
  const primary =
    identifiers.find((identifier) => identifier.isPrimary) ?? identifiers[0];
  return primary?.display ?? null;
}

export function customerPrimaryIdentifierSql(alias: string): string {
  return `(
    SELECT json_extract(identifier.value, '$.display')
    FROM json_each(
      CASE WHEN json_valid(${alias}.identifiers_json)
        THEN ${alias}.identifiers_json
        ELSE '[]'
      END
    ) AS identifier
    ORDER BY json_extract(identifier.value, '$.isPrimary') DESC, identifier.key
    LIMIT 1
  )`;
}

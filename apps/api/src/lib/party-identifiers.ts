import type { OrgDb } from "@calibra-facil/db/for-org";
import { customer, partyIdentifier } from "@calibra-facil/db/schema";
import type { PartyIdentifierInput } from "@calibra-facil/schemas";
import {
  checkIdentifier,
  IDENTIFIER_SCHEMES,
  type IdentifierCheck,
} from "@calibra-facil/shared/country";
import { invalid } from "./domain-errors";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm";

export type PartyOwner =
  | { kind: "organization" }
  | { kind: "unit"; unitId: number }
  | { kind: "customer"; customerId: number }
  | { kind: "supplier"; supplierId: number };

export type PartyIdentifierRecord = {
  id: number;
  scheme: string;
  value: string;
  display: string;
  issuingCountry: string | null;
  isPrimary: boolean;
  validationState:
    | "valid"
    | "checksum_warning"
    | "format_warning"
    | "unchecked";
  verification: {
    source: string;
    checkedAt: string;
    result: "valid" | "invalid" | "unavailable";
    reference?: string | null;
  } | null;
};

const RECORD_COLUMNS = {
  id: partyIdentifier.id,
  scheme: partyIdentifier.scheme,
  value: partyIdentifier.value,
  display: partyIdentifier.display,
  issuingCountry: partyIdentifier.issuingCountry,
  isPrimary: partyIdentifier.isPrimary,
  validationState: partyIdentifier.validationState,
  verification: partyIdentifier.verification,
  unitId: partyIdentifier.unitId,
  customerId: partyIdentifier.customerId,
  supplierId: partyIdentifier.supplierId,
};

type Reader = Pick<OrgDb, "select">;
type Writer = Pick<OrgDb, "select" | "insert" | "delete" | "update"> & {
  readonly organizationId: string;
};

function ownerFilter(owner: PartyOwner): SQL | undefined {
  switch (owner.kind) {
    case "organization":
      return and(
        eq(partyIdentifier.ownerKind, "organization"),
        isNull(partyIdentifier.unitId),
        isNull(partyIdentifier.customerId),
        isNull(partyIdentifier.supplierId),
      );
    case "unit":
      return and(
        eq(partyIdentifier.ownerKind, "unit"),
        eq(partyIdentifier.unitId, owner.unitId),
      );
    case "customer":
      return and(
        eq(partyIdentifier.ownerKind, "customer"),
        eq(partyIdentifier.customerId, owner.customerId),
      );
    case "supplier":
      return and(
        eq(partyIdentifier.ownerKind, "supplier"),
        eq(partyIdentifier.supplierId, owner.supplierId),
      );
  }
}

function ownerColumns(owner: PartyOwner) {
  return {
    ownerKind: owner.kind,
    unitId: owner.kind === "unit" ? owner.unitId : null,
    customerId: owner.kind === "customer" ? owner.customerId : null,
    supplierId: owner.kind === "supplier" ? owner.supplierId : null,
  };
}

function toRecord(row: {
  id: number;
  scheme: string;
  value: string;
  display: string;
  issuingCountry: string | null;
  isPrimary: boolean;
  validationState: PartyIdentifierRecord["validationState"];
  verification: PartyIdentifierRecord["verification"];
}): PartyIdentifierRecord {
  return {
    id: row.id,
    scheme: row.scheme,
    value: row.value,
    display: row.display,
    issuingCountry: row.issuingCountry,
    isPrimary: row.isPrimary,
    validationState: row.validationState,
    verification: row.verification ?? null,
  };
}

export async function listPartyIdentifiers(
  o: Reader,
  owner: PartyOwner,
): Promise<PartyIdentifierRecord[]> {
  const rows = await o
    .select(RECORD_COLUMNS)
    .from(partyIdentifier)
    .where(ownerFilter(owner))
    .orderBy(desc(partyIdentifier.isPrimary), asc(partyIdentifier.id));
  return rows.map(toRecord);
}

export async function listIdentifiersByOwner(
  o: Reader,
  kind: "unit" | "customer" | "supplier",
  ids: readonly number[],
): Promise<Map<number, PartyIdentifierRecord[]>> {
  const byOwner = new Map<number, PartyIdentifierRecord[]>();
  if (ids.length === 0) return byOwner;
  const column =
    kind === "unit"
      ? partyIdentifier.unitId
      : kind === "customer"
        ? partyIdentifier.customerId
        : partyIdentifier.supplierId;
  const rows = await o
    .select(RECORD_COLUMNS)
    .from(partyIdentifier)
    .where(and(eq(partyIdentifier.ownerKind, kind), inArray(column, [...ids])))
    .orderBy(desc(partyIdentifier.isPrimary), asc(partyIdentifier.id));
  for (const row of rows) {
    const ownerId =
      kind === "unit"
        ? row.unitId
        : kind === "customer"
          ? row.customerId
          : row.supplierId;
    if (ownerId === null) continue;
    const list = byOwner.get(ownerId) ?? [];
    list.push(toRecord(row));
    byOwner.set(ownerId, list);
  }
  return byOwner;
}

function checksFromInputs(
  inputs: readonly PartyIdentifierInput[],
): Array<IdentifierCheck & { isPrimary: boolean }> {
  const checks = inputs
    .map((input) => ({
      ...checkIdentifier(input.scheme, input.value),
      isPrimary: input.isPrimary === true,
    }))
    .filter((check) => check.value.length > 0);
  if (checks.length > 0 && !checks.some((check) => check.isPrimary)) {
    const [first, ...rest] = checks;
    if (first) return [{ ...first, isPrimary: true }, ...rest];
  }
  return checks;
}

async function writeChecks(
  o: Writer,
  owner: PartyOwner,
  checks: ReadonlyArray<IdentifierCheck & { isPrimary: boolean }>,
  createdBy: string | null,
): Promise<PartyIdentifierRecord[]> {
  await o.delete(partyIdentifier).where(ownerFilter(owner));
  if (checks.length === 0) return [];
  const rows = await o
    .insert(partyIdentifier)
    .values(
      checks.map((check) => ({
        organizationId: o.organizationId,
        ...ownerColumns(owner),
        scheme: check.scheme,
        value: check.value,
        display: check.display || check.value,
        issuingCountry: check.issuingCountry,
        isPrimary: check.isPrimary,
        validationState: check.state,
        createdBy,
      })),
    )
    .returning(RECORD_COLUMNS);
  return rows
    .map(toRecord)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.id - b.id);
}

export function assertIdentifiersAccepted(
  inputs: readonly PartyIdentifierInput[],
): void {
  const seen = new Set<string>();
  for (const input of inputs) {
    const check = checkIdentifier(input.scheme, input.value);
    if (check.blocking) {
      throw invalid(
        "invalid_request",
        check.state === "checksum_warning"
          ? `O dígito verificador do ${IDENTIFIER_SCHEMES[input.scheme].localName} não confere`
          : `Formato não reconhecido para ${IDENTIFIER_SCHEMES[input.scheme].localName}`,
      );
    }
    const key = `${check.scheme}:${check.value}`;
    if (seen.has(key)) {
      throw invalid("invalid_request", "Este identificador já está na lista");
    }
    seen.add(key);
  }
}

export function replacePartyIdentifiers(
  o: Writer,
  owner: PartyOwner,
  inputs: readonly PartyIdentifierInput[],
  createdBy: string | null,
): Promise<PartyIdentifierRecord[]> {
  assertIdentifiersAccepted(inputs);
  return writeChecks(o, owner, checksFromInputs(inputs), createdBy);
}

const BRAZILIAN_TAX_SCHEMES: ReadonlySet<string> = new Set([
  "BR_CNPJ",
  "BR_CPF",
]);

export function cnpjFromIdentifiers(
  records: readonly PartyIdentifierRecord[],
): string | null {
  const cnpj =
    records.find((record) => record.scheme === "BR_CNPJ" && record.isPrimary) ??
    records.find((record) => record.scheme === "BR_CNPJ");
  return cnpj?.value ?? null;
}

export function brazilianTaxIdFrom(
  records: readonly PartyIdentifierRecord[],
): string | null {
  const brazilian =
    records.find(
      (record) => record.isPrimary && BRAZILIAN_TAX_SCHEMES.has(record.scheme),
    ) ?? records.find((record) => BRAZILIAN_TAX_SCHEMES.has(record.scheme));
  if (!brazilian) return null;
  return brazilian.display || brazilian.value;
}

export function primaryIdentifierDisplay(
  records: readonly PartyIdentifierRecord[],
): string | null {
  const primary = records.find((record) => record.isPrimary) ?? records[0];
  return primary ? primary.display || primary.value : null;
}

export async function readLabCnpj(o: Reader): Promise<string | null> {
  return cnpjFromIdentifiers(
    await listPartyIdentifiers(o, { kind: "organization" }),
  );
}

export async function readUnitCnpj(
  o: Reader,
  unitId: number,
): Promise<string | null> {
  return cnpjFromIdentifiers(
    await listPartyIdentifiers(o, { kind: "unit", unitId }),
  );
}

export function customerTaxIdFrom(
  records: readonly PartyIdentifierRecord[],
): string | null {
  return brazilianTaxIdFrom(records) ?? primaryIdentifierDisplay(records);
}

export async function readCustomerTaxId(
  o: Reader,
  customerId: number,
): Promise<string | null> {
  return customerTaxIdFrom(
    await listPartyIdentifiers(o, { kind: "customer", customerId }),
  );
}

export async function readCustomerTaxIds<T extends { id: number }>(
  o: Reader,
  rows: readonly T[],
): Promise<Array<T & { taxId: string | null }>> {
  if (rows.length === 0) return [];
  const byCustomer = await listIdentifiersByOwner(
    o,
    "customer",
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    taxId: customerTaxIdFrom(byCustomer.get(row.id) ?? []),
  }));
}

export const customerPrimaryIdentifier = sql<
  string | null
>`(select ${partyIdentifier.display} from ${partyIdentifier} where ${partyIdentifier.ownerKind} = 'customer' and ${partyIdentifier.customerId} = ${customer.id} order by ${partyIdentifier.isPrimary} desc, ${partyIdentifier.id} asc limit 1)`;

export function customerIdentifierLike(pattern: string): SQL {
  return sql`exists (select 1 from ${partyIdentifier} where ${partyIdentifier.ownerKind} = 'customer' and ${partyIdentifier.customerId} = ${customer.id} and (${partyIdentifier.display} ilike ${pattern} or ${partyIdentifier.value} ilike ${pattern}))`;
}

export const labCnpjDisplay = sql<
  string | null
>`(select ${partyIdentifier.display} from ${partyIdentifier} where ${partyIdentifier.ownerKind} = 'organization' and ${partyIdentifier.scheme} = 'BR_CNPJ' order by ${partyIdentifier.isPrimary} desc, ${partyIdentifier.id} asc limit 1)`;

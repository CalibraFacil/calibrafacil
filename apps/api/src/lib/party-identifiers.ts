import type { OrgDb } from "@calibra-facil/db/for-org";
import { organization, partyIdentifier } from "@calibra-facil/db/schema";
import type { PartyIdentifierInput } from "@calibra-facil/schemas";
import {
  checkIdentifier,
  IDENTIFIER_SCHEME_KEYS,
  IDENTIFIER_SCHEMES,
  identifierFromLegacyTaxId,
  type IdentifierCheck,
  type IdentifierSchemeKey,
} from "@calibra-facil/shared/country";
import { invalid } from "./domain-errors";
import { and, asc, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";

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

function legacyCheck(
  owner: PartyOwner,
  raw: string | null | undefined,
): IdentifierCheck | null {
  if (!raw || !raw.trim()) return null;
  if (owner.kind === "organization" || owner.kind === "unit") {
    return checkIdentifier("BR_CNPJ", raw);
  }
  return identifierFromLegacyTaxId(raw);
}

const LEGACY_SCHEMES: ReadonlySet<string> = new Set([
  "BR_CNPJ",
  "BR_CPF",
  "UNSPECIFIED",
]);

export async function syncLegacyIdentifier(
  o: Writer,
  owner: PartyOwner,
  raw: string | null | undefined,
  createdBy: string | null,
): Promise<PartyIdentifierRecord[]> {
  const existing = await listPartyIdentifiers(o, owner);
  const kept = existing.filter(
    (record) =>
      !(owner.kind === "organization" || owner.kind === "unit"
        ? record.scheme === "BR_CNPJ"
        : record.isPrimary || LEGACY_SCHEMES.has(record.scheme)),
  );
  const check = legacyCheck(owner, raw);
  const next: Array<IdentifierCheck & { isPrimary: boolean }> = [
    ...(check && check.value ? [{ ...check, isPrimary: true }] : []),
    ...kept.map((record) => ({
      scheme: schemeKey(record.scheme),
      value: record.value,
      display: record.display,
      issuingCountry: record.issuingCountry,
      state: record.validationState,
      blocking: false,
      note: null,
      isPrimary: check?.value ? false : record.isPrimary,
    })),
  ];
  if (next.length > 0 && !next.some((entry) => entry.isPrimary)) {
    const [first, ...rest] = next;
    if (first)
      return writeChecks(
        o,
        owner,
        [{ ...first, isPrimary: true }, ...rest],
        createdBy,
      );
  }
  return writeChecks(o, owner, next, createdBy);
}

const KNOWN_SCHEMES: ReadonlySet<string> = new Set(IDENTIFIER_SCHEME_KEYS);

function isSchemeKey(value: string): value is IdentifierSchemeKey {
  return KNOWN_SCHEMES.has(value);
}

function schemeKey(scheme: string): IdentifierSchemeKey {
  return isSchemeKey(scheme) ? scheme : "UNSPECIFIED";
}

export function legacyCnpjFromIdentifiers(
  records: readonly PartyIdentifierRecord[],
): string | null {
  const cnpj =
    records.find((record) => record.scheme === "BR_CNPJ" && record.isPrimary) ??
    records.find((record) => record.scheme === "BR_CNPJ");
  return cnpj?.value ?? null;
}

export function legacyTaxIdFromIdentifiers(
  records: readonly PartyIdentifierRecord[],
): string | null {
  const primary = records.find((record) => record.isPrimary) ?? records[0];
  return primary?.display ?? null;
}

function compactIdentifier(raw: string): string {
  return raw.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

export function brazilianCnpjFor(
  records: readonly PartyIdentifierRecord[],
  legacyCnpj: string | null,
): string | null {
  const value = legacyCnpjFromIdentifiers(records);
  if (value === null) return legacyCnpj;
  if (legacyCnpj && compactIdentifier(legacyCnpj) === value) return legacyCnpj;
  return value;
}

const BRAZILIAN_TAX_SCHEMES: ReadonlySet<string> = new Set([
  "BR_CNPJ",
  "BR_CPF",
]);

export function brazilianTaxIdFor(
  records: readonly PartyIdentifierRecord[],
  legacyTaxId: string | null,
): string | null {
  const brazilian =
    records.find(
      (record) => record.isPrimary && BRAZILIAN_TAX_SCHEMES.has(record.scheme),
    ) ?? records.find((record) => BRAZILIAN_TAX_SCHEMES.has(record.scheme));
  if (!brazilian) return legacyTaxId;
  if (legacyTaxId && compactIdentifier(legacyTaxId) === brazilian.value) {
    return legacyTaxId;
  }
  return brazilian.display || brazilian.value;
}

export async function readLabCnpj(
  o: Reader,
  organizationId: string,
): Promise<string | null> {
  const [row] = await o
    .select({ cnpj: organization.cnpj })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const records = await listPartyIdentifiers(o, { kind: "organization" });
  return brazilianCnpjFor(records, row?.cnpj ?? null);
}

export async function readUnitCnpj(
  o: Reader,
  unitId: number,
  legacyCnpj: string | null,
): Promise<string | null> {
  const records = await listPartyIdentifiers(o, { kind: "unit", unitId });
  return brazilianCnpjFor(records, legacyCnpj);
}

export async function readCustomerTaxId(
  o: Reader,
  customerId: number,
  legacyTaxId: string | null,
): Promise<string | null> {
  const records = await listPartyIdentifiers(o, {
    kind: "customer",
    customerId,
  });
  return brazilianTaxIdFor(records, legacyTaxId);
}

export async function readCustomerTaxIds<
  T extends { id: number; taxId: string | null },
>(o: Reader, rows: readonly T[]): Promise<T[]> {
  if (rows.length === 0) return [...rows];
  const byCustomer = await listIdentifiersByOwner(
    o,
    "customer",
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    taxId: brazilianTaxIdFor(byCustomer.get(row.id) ?? [], row.taxId),
  }));
}

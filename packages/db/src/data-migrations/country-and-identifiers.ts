import {
  checkIdentifier,
  identifierFromLegacyTaxId,
  inferLabCountry,
  inferPartyCountry,
  subdivisionFromBrazilianState,
  type IdentifierCheck,
} from "@calibra-facil/shared/country";
import type { CustomerAddress } from "../schema/customers";

export type LabRow = {
  id: string;
  type: string | null;
  country: string | null;
  cnpj: string | null;
  currency: string | null;
  timeZone: string | null;
  state: string | null;
  subdivision: string | null;
};

export type LabPlan = {
  id: string;
  country: string;
  countryConfirmed: boolean;
  subdivision: string | null;
};

export function planLabCountry(row: LabRow): LabPlan | null {
  if (row.type === "CLIENT" || row.country) return null;
  const inferred = inferLabCountry({
    cnpj: row.cnpj,
    currency: row.currency,
    timeZone: row.timeZone,
  });
  return {
    id: row.id,
    country: inferred.country,
    countryConfirmed: inferred.confirmed,
    subdivision:
      row.subdivision ??
      (inferred.country === "BR"
        ? subdivisionFromBrazilianState(row.state)
        : null),
  };
}

export type UnitRow = {
  id: number;
  organizationId: string;
  labCountry: string | null;
  cnpj: string | null;
  state: string | null;
  subdivision: string | null;
};

export function planUnitSubdivision(row: UnitRow): string | null {
  if (row.subdivision || row.labCountry !== "BR") return null;
  return subdivisionFromBrazilianState(row.state);
}

export type IdentifierInsert = {
  organizationId: string;
  ownerKind: "organization" | "unit" | "customer" | "supplier";
  unitId: number | null;
  customerId: number | null;
  supplierId: number | null;
  scheme: string;
  value: string;
  display: string;
  issuingCountry: string | null;
  validationState: IdentifierCheck["state"];
};

function brazilianCnpj(raw: string | null): IdentifierCheck | null {
  if (!raw || !raw.trim()) return null;
  const check = checkIdentifier("BR_CNPJ", raw);
  if (!check.value) return null;
  return check;
}

function toInsert(
  check: IdentifierCheck,
  owner: Pick<
    IdentifierInsert,
    "organizationId" | "ownerKind" | "unitId" | "customerId" | "supplierId"
  >,
): IdentifierInsert {
  return {
    ...owner,
    scheme: check.scheme,
    value: check.value,
    display: check.display || check.value,
    issuingCountry: check.issuingCountry,
    validationState: check.state,
  };
}

export function planLabIdentifier(row: {
  id: string;
  type: string | null;
  cnpj: string | null;
}): IdentifierInsert | null {
  if (row.type === "CLIENT") return null;
  const check = brazilianCnpj(row.cnpj);
  if (!check) return null;
  return toInsert(check, {
    organizationId: row.id,
    ownerKind: "organization",
    unitId: null,
    customerId: null,
    supplierId: null,
  });
}

export function planUnitIdentifier(row: {
  id: number;
  organizationId: string;
  cnpj: string | null;
}): IdentifierInsert | null {
  const check = brazilianCnpj(row.cnpj);
  if (!check) return null;
  return toInsert(check, {
    organizationId: row.organizationId,
    ownerKind: "unit",
    unitId: row.id,
    customerId: null,
    supplierId: null,
  });
}

export type PartyRow = {
  id: number;
  organizationId: string;
  taxId: string | null;
  country: string | null;
};

export function planPartyIdentifier(
  row: PartyRow,
  ownerKind: "customer" | "supplier",
): IdentifierInsert | null {
  const check = identifierFromLegacyTaxId(row.taxId);
  if (!check || !check.value) return null;
  return toInsert(check, {
    organizationId: row.organizationId,
    ownerKind,
    unitId: null,
    customerId: ownerKind === "customer" ? row.id : null,
    supplierId: ownerKind === "supplier" ? row.id : null,
  });
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function planCustomerCountryAndAddress(
  row: PartyRow & { address: CustomerAddress | null },
): { country: string | null; address: CustomerAddress | null } | null {
  const address = row.address;
  const country =
    row.country ??
    inferPartyCountry({ taxId: row.taxId, cep: text(address?.cep) ?? null });
  if (!address) {
    return country === row.country ? null : { country, address: null };
  }
  const next: CustomerAddress = { ...address };
  const cep = text(address.cep);
  const neighbourhood = text(address.neighbourhood);
  if (!text(next.postalCode) && cep) next.postalCode = cep;
  if (!text(next.locality) && neighbourhood) next.locality = neighbourhood;
  if (!text(next.country) && country) next.country = country;
  if (!text(next.subdivision) && country === "BR") {
    const subdivision = subdivisionFromBrazilianState(address.state);
    if (subdivision) next.subdivision = subdivision;
  }
  const changed =
    country !== row.country || JSON.stringify(next) !== JSON.stringify(address);
  return changed ? { country, address: next } : null;
}

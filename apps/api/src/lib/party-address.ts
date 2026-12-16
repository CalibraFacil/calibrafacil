import type { CustomerAddress } from "@calibra-facil/db/schema";

type Text = string | null | undefined;

export type AddressColumnsInput = {
  postalCode?: Text;
  locality?: Text;
  subdivision?: Text;
};

export type AddressColumns = {
  postalCode?: string | null;
  locality?: string | null;
  subdivision?: string | null;
};

function orNull(value: Text): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

export function addressColumns(input: AddressColumnsInput): AddressColumns {
  const set: AddressColumns = {};
  if (input.postalCode !== undefined) set.postalCode = orNull(input.postalCode);
  if (input.locality !== undefined) set.locality = orNull(input.locality);
  if (input.subdivision !== undefined) {
    set.subdivision = orNull(input.subdivision)?.toUpperCase() ?? null;
  }
  return set;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : undefined;
}

export function customerAddressColumns(
  address: CustomerAddress,
  country: string | null | undefined,
): CustomerAddress {
  const next: CustomerAddress = { ...address };
  const subdivision = clean(address.subdivision)?.toUpperCase();
  if (subdivision) next.subdivision = subdivision;
  const effectiveCountry = clean(address.country) ?? country ?? undefined;
  if (effectiveCountry && !clean(next.country)) next.country = effectiveCountry;
  return next;
}

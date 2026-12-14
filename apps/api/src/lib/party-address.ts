import type { CustomerAddress } from "@calibra-facil/db/schema";
import {
  subdivisionFromBrazilianState,
  subdivisionShort,
} from "@calibra-facil/shared/country";

type Text = string | null | undefined;

export type AddressColumnsInput = {
  cep?: Text;
  neighbourhood?: Text;
  state?: Text;
  postalCode?: Text;
  locality?: Text;
  subdivision?: Text;
};

export type AddressColumns = {
  cep?: string | null;
  neighbourhood?: string | null;
  state?: string | null;
  postalCode?: string | null;
  locality?: string | null;
  subdivision?: string | null;
};

function usesBrazilianStates(country: string | null | undefined): boolean {
  return !country || country === "BR";
}

function orNull(value: Text): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

export function addressColumnsDualWrite(
  input: AddressColumnsInput,
  country: string | null | undefined,
): AddressColumns {
  const set: AddressColumns = {};
  if (input.postalCode !== undefined) {
    set.postalCode = orNull(input.postalCode);
    set.cep = set.postalCode;
  } else if (input.cep !== undefined) {
    set.cep = input.cep;
    set.postalCode = orNull(input.cep);
  }
  if (input.locality !== undefined) {
    set.locality = orNull(input.locality);
    set.neighbourhood = set.locality;
  } else if (input.neighbourhood !== undefined) {
    set.neighbourhood = input.neighbourhood;
    set.locality = orNull(input.neighbourhood);
  }
  if (input.subdivision !== undefined) {
    const subdivision = orNull(input.subdivision)?.toUpperCase() ?? null;
    set.subdivision = subdivision;
    set.state = subdivision ? subdivisionShort(subdivision) : null;
  } else if (input.state !== undefined) {
    set.state = input.state;
    if (usesBrazilianStates(country)) {
      set.subdivision = subdivisionFromBrazilianState(input.state) ?? null;
    }
  }
  return set;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : undefined;
}

export function customerAddressDualWrite(
  address: CustomerAddress,
  country: string | null | undefined,
): CustomerAddress {
  const next: CustomerAddress = { ...address };
  const postalCode = clean(address.postalCode);
  const cep = clean(address.cep);
  if (postalCode) next.cep = postalCode;
  else if (cep) next.postalCode = cep;
  const locality = clean(address.locality);
  const neighbourhood = clean(address.neighbourhood);
  if (locality) next.neighbourhood = locality;
  else if (neighbourhood) next.locality = neighbourhood;
  const subdivision = clean(address.subdivision)?.toUpperCase();
  if (subdivision) {
    next.subdivision = subdivision;
    next.state = subdivisionShort(subdivision);
  } else if (usesBrazilianStates(country ?? clean(address.country))) {
    const derived = subdivisionFromBrazilianState(address.state);
    if (derived) next.subdivision = derived;
  }
  const effectiveCountry = clean(address.country) ?? country ?? undefined;
  if (effectiveCountry && !clean(next.country)) next.country = effectiveCountry;
  return next;
}

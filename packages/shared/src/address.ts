import { subdivisionShort } from "./country/subdivision-code";

export type Address = {
  street?: string;
  number?: string;
  unit?: string;
  complement?: string;
  locality?: string;
  city?: string;
  cityCode?: string;
  subdivision?: string;
  postalCode?: string;
};

export type AddressForm = Required<
  Pick<
    Address,
    | "postalCode"
    | "street"
    | "number"
    | "complement"
    | "locality"
    | "city"
    | "subdivision"
  >
>;

export const EMPTY_ADDRESS_FORM: AddressForm = {
  postalCode: "",
  street: "",
  number: "",
  complement: "",
  locality: "",
  city: "",
  subdivision: "",
};

export type AddressLike = {
  [Part in keyof Address]?: string | null;
};

function region(address: AddressLike): string | undefined {
  const subdivision = (address.subdivision ?? "").trim();
  return subdivision ? subdivisionShort(subdivision) : undefined;
}

export function formatAddress(address: AddressLike | null | undefined): string {
  if (!address) return "";
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const unit = [address.unit, address.complement].filter(Boolean).join(", ");
  const area = [address.locality, address.city, region(address)]
    .filter(Boolean)
    .join(" - ");
  return [street, unit, area, address.postalCode]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}

export function formatAddressLine(
  address: AddressLike | null | undefined,
): string {
  if (!address) return "";
  return [
    address.street,
    address.number,
    address.unit,
    address.complement,
    address.locality,
    address.city,
    region(address),
    address.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

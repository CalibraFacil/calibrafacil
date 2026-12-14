export type Address = {
  cep?: string;
  number?: string;
  street?: string;
  complement?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
};

export type AddressForm = Required<Address>;

export const EMPTY_ADDRESS_FORM: AddressForm = {
  cep: "",
  street: "",
  number: "",
  complement: "",
  neighbourhood: "",
  city: "",
  state: "",
};

export type AddressLike = {
  [Part in keyof Address]?: string | null;
};

export function formatAddress(address: AddressLike | null | undefined): string {
  if (!address) return "";
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const region = [address.neighbourhood, address.city, address.state]
    .filter(Boolean)
    .join(" - ");
  return [street, address.complement, region, address.cep]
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
    address.complement,
    address.neighbourhood,
    address.city,
    address.state,
    address.cep,
  ]
    .filter(Boolean)
    .join(", ");
}

import {
  isNfseAccessKey,
  normalizeNfseAccessKey,
} from "@calibra-facil/schemas";

export {
  NFSE_ACCESS_KEY_PATTERN,
  isNfseAccessKey,
  normalizeNfseAccessKey,
} from "@calibra-facil/schemas";

export type NfseAccessKeyParts = {
  accessKey: string;
  municipalityCode: string;
  generatingEnvironment: string;
  registrationType: string;
  emitterId: string;
  nfseNumber: string;
  issueYearMonth: string;
  dpsSeries: string;
};

function withoutLeftZeros(value: string): string {
  return value.replace(/^0+(?=.)/, "");
}

export function parseNfseAccessKey(input: string): NfseAccessKeyParts | null {
  const accessKey = normalizeNfseAccessKey(input);
  if (!isNfseAccessKey(accessKey)) return null;
  const registrationType = accessKey.slice(8, 9);
  const registration = accessKey.slice(9, 23);
  return {
    accessKey,
    municipalityCode: accessKey.slice(0, 7),
    generatingEnvironment: accessKey.slice(7, 8),
    registrationType,
    emitterId: registrationType === "1" ? registration.slice(3) : registration,
    nfseNumber: withoutLeftZeros(accessKey.slice(23, 36)),
    issueYearMonth: accessKey.slice(36, 40),
    dpsSeries: withoutLeftZeros(accessKey.slice(40, 45)),
  };
}

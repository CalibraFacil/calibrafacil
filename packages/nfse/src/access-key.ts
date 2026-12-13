/**
 * The access key of an NFS-e (`chave de acesso`), 50 characters.
 *
 * Structure, from the official schema (tiposSimples v1.02, `TSIdNFSe` and
 * `TSChaveNFSe`): municipality (7) + generating environment (1) + type of
 * federal registration (1) + registration (14, a CPF is left-padded with
 * zeros) + NFS-e number (13) + year and month of issue (4) + DPS series (5) +
 * random code (4) + check digit (1).
 *
 * The check digit is "modulo 11" per the schema's note, but no official text
 * read for this integration spells the weights out, so it is NOT verified
 * here: a key is checked for its shape only, and confirmed against the
 * national system when the note is imported.
 */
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
  /** IBGE code of the issuing municipality. */
  municipalityCode: string;
  /** 1: a municipality's own system; 2: Sefin Nacional. */
  generatingEnvironment: string;
  /** 1: CPF; 2: CNPJ. */
  registrationType: string;
  /** The emitter's CNPJ (14) or CPF (11, the padding removed). */
  emitterId: string;
  /** `nNFSe`, without the left zeros. */
  nfseNumber: string;
  /** Year and month of issue, `AAMM`. */
  issueYearMonth: string;
  /** DPS series, without the left zeros. */
  dpsSeries: string;
};

function withoutLeftZeros(value: string): string {
  return value.replace(/^0+(?=.)/, "");
}

/** The parts of a well-formed key, or null. */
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

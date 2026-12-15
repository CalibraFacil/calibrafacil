import {
  fetchPolicyOf,
  fetchTrustList,
  type TrustListFetcher,
  type TrustListFetchPolicy,
} from "../eu-trust-list/fetch.js";
import { parseTrustedList } from "../eu-trust-list/parse.js";
import {
  keepsSealUse,
  sha256Text,
  snapshotServiceOf,
  sortServices,
  type TrustListService,
} from "../eu-trust-list/snapshot.js";
import {
  certificateSha1,
  certificateSha256,
  embeddedSignerCertificates,
  xmlDsigVerifier,
  type TrustListSignatureVerifier,
} from "../eu-trust-list/xml-signature.js";

export const UK_TRUST_LIST_URL = "https://tl.ico.org.uk/uktrustedlist/UKTL.xml";

export type UkTrustListSignerPin =
  | { name: string; sha256: string }
  | { name: string; sha1: string };

export const UK_TRUST_LIST_SIGNERS: readonly UkTrustListSignerPin[] = [
  {
    name: "TL Signing 01",
    sha256: "fab46546aabdad49c821bf168912504c3288378787b02aba366daa61bcadadcc",
  },
  { name: "TL Signing 02", sha1: "9d6a82058429b4d4b169045079e8dbec4431f986" },
  { name: "TL Signing 03", sha1: "dce92ed8112977245d54a2f25bbf37d725db0849" },
];

export interface UkTrustListSnapshot {
  url: string;
  territory: string;
  sequenceNumber: number | null;
  issuedAt: string | null;
  nextUpdate: string | null;
  sha256: string;
  signer: string;
  builtAt: string;
  services: TrustListService[];
}

function pinOf(
  certificate: string,
  pins: readonly UkTrustListSignerPin[],
): UkTrustListSignerPin | null {
  const sha256 = certificateSha256(certificate);
  const sha1 = certificateSha1(certificate);
  return (
    pins.find((pin) =>
      "sha256" in pin
        ? pin.sha256.toLowerCase() === sha256
        : pin.sha1.toLowerCase() === sha1,
    ) ?? null
  );
}

export async function buildUkTrustListSnapshot(
  fetcher: TrustListFetcher,
  options: {
    url?: string;
    now?: Date;
    verifier?: TrustListSignatureVerifier;
    signers?: readonly UkTrustListSignerPin[];
    fetchPolicy?: Partial<TrustListFetchPolicy>;
  } = {},
): Promise<UkTrustListSnapshot> {
  const url = options.url ?? UK_TRUST_LIST_URL;
  const verifier = options.verifier ?? xmlDsigVerifier;
  const pins = options.signers ?? UK_TRUST_LIST_SIGNERS;
  const xml = await fetchTrustList(
    fetcher,
    url,
    fetchPolicyOf(options.fetchPolicy),
  );
  const parsed = parseTrustedList(xml);
  const signer = embeddedSignerCertificates(xml)
    .map((certificate) => ({ certificate, pin: pinOf(certificate, pins) }))
    .find(
      (candidate) =>
        candidate.pin !== null && verifier.verify(xml, [candidate.certificate]),
    );
  if (!signer?.pin) {
    throw new Error(
      "The UK trusted list is not signed by a pinned verification certificate of the scheme operator",
    );
  }
  if (parsed.territory !== "GB") {
    throw new Error(
      `The UK trusted list names territory ${parsed.territory || "none"}`,
    );
  }
  const services = parsed.services.filter(keepsSealUse).map(snapshotServiceOf);
  sortServices(services);
  return {
    url,
    territory: parsed.territory,
    sequenceNumber: parsed.sequenceNumber,
    issuedAt: parsed.issuedAt,
    nextUpdate: parsed.nextUpdate,
    sha256: sha256Text(xml),
    signer: signer.pin.name,
    builtAt: (options.now ?? new Date()).toISOString(),
    services,
  };
}

export function describeUkTrustListSnapshot(
  snapshot: UkTrustListSnapshot,
): string[] {
  return [
    `UK trusted list #${snapshot.sequenceNumber ?? "?"} issued ${snapshot.issuedAt ?? "?"}, next update ${snapshot.nextUpdate ?? "?"}, signed by ${snapshot.signer}.`,
    `${snapshot.services.length} qualified CA services for seals with a granted status.`,
  ];
}

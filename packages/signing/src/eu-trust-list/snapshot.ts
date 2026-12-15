import { createHash } from "node:crypto";

import {
  errorText,
  fetchPolicyOf,
  fetchTrustList,
  type TrustListFetcher,
  type TrustListFetchPolicy,
} from "./fetch.js";
import {
  LOTL_URL,
  parseTrustedList,
  type QualifiedCaService,
  type QualifiedServiceUse,
} from "./parse.js";
import {
  certificateSha256,
  LOTL_SIGNER_SHA256,
  xmlDsigVerifier,
  type TrustListSignatureVerifier,
} from "./xml-signature.js";

export const EU_EEA_TRUST_LIST_TERRITORIES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IS",
  "IT",
  "LI",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "NO",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;

const COMMISSION_MIRROR_BASE =
  "https://eidas.ec.europa.eu/efda/api/v2/browse/eidas/tl/download/";

export function commissionMirrorUrl(territory: string): string {
  return `${COMMISSION_MIRROR_BASE}${territory === "GR" ? "EL" : territory}`;
}

interface TrustedListSource {
  territory: string;
  url: string;
  fetchedFrom: string;
  sequenceNumber: number | null;
  issuedAt: string | null;
  nextUpdate: string | null;
  sha256: string;
}

export interface TrustListService {
  territory: string;
  tspName: string;
  serviceName: string;
  statusStartingTime: string | null;
  uses: QualifiedServiceUse[];
  certificates: string[];
}

interface TrustListFailure {
  territory: string;
  url: string;
  reason: string;
}

export interface EuTrustListSnapshot {
  lotlUrl: string;
  lotlSequenceNumber: number | null;
  lotlSha256: string;
  builtAt: string;
  lists: TrustedListSource[];
  failures: TrustListFailure[];
  missing: string[];
  ignored: string[];
  services: TrustListService[];
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function keepsSealUse(service: QualifiedCaService): boolean {
  return service.uses.length === 0 || service.uses.includes("ForeSeals");
}

export function snapshotServiceOf(
  service: QualifiedCaService,
): TrustListService {
  return {
    territory: service.territory,
    tspName: service.tspName,
    serviceName: service.serviceName,
    statusStartingTime: service.statusStartingTime,
    uses: service.uses,
    certificates: service.certificates,
  };
}

export function sortServices(services: TrustListService[]): void {
  services.sort(
    (a, b) =>
      a.territory.localeCompare(b.territory) ||
      a.tspName.localeCompare(b.tspName) ||
      a.serviceName.localeCompare(b.serviceName),
  );
}

async function download(
  fetcher: TrustListFetcher,
  pointer: { territory: string; url: string },
  policy: TrustListFetchPolicy,
  mirrorOf: ((territory: string) => string | null) | null,
): Promise<{ xml: string; fetchedFrom: string }> {
  try {
    return {
      xml: await fetchTrustList(fetcher, pointer.url, policy),
      fetchedFrom: pointer.url,
    };
  } catch (error) {
    const mirror = mirrorOf?.(pointer.territory) ?? null;
    if (!mirror) throw error;
    try {
      return {
        xml: await fetchTrustList(fetcher, mirror, policy),
        fetchedFrom: mirror,
      };
    } catch (mirrorError) {
      throw new Error(
        `${errorText(error)}; Commission copy: ${errorText(mirrorError)}`,
        { cause: mirrorError },
      );
    }
  }
}

function sortedCodes(codes: string[]): string[] {
  return codes.sort((a, b) => a.localeCompare(b));
}

export async function buildEuTrustListSnapshot(
  fetcher: TrustListFetcher,
  options: {
    lotlUrl?: string;
    now?: Date;
    verifier?: TrustListSignatureVerifier;
    lotlSignerSha256?: readonly string[];
    targets?: readonly string[];
    fetchPolicy?: Partial<TrustListFetchPolicy>;
    mirror?: ((territory: string) => string | null) | null;
  } = {},
): Promise<EuTrustListSnapshot> {
  const lotlUrl = options.lotlUrl ?? LOTL_URL;
  const verifier = options.verifier ?? xmlDsigVerifier;
  const pinned = new Set(options.lotlSignerSha256 ?? LOTL_SIGNER_SHA256);
  const targets = new Set<string>(
    options.targets ?? EU_EEA_TRUST_LIST_TERRITORIES,
  );
  const policy = fetchPolicyOf(options.fetchPolicy);
  const mirrorOf =
    options.mirror === undefined ? commissionMirrorUrl : options.mirror;
  const lotlXml = await fetchTrustList(fetcher, lotlUrl, policy);
  const lotl = parseTrustedList(lotlXml);
  const lotlSigners = lotl.pointers
    .filter((pointer) => pointer.url === lotlUrl)
    .flatMap((pointer) => pointer.signerCertificates)
    .filter((certificate) => pinned.has(certificateSha256(certificate)));
  if (lotlSigners.length === 0 || !verifier.verify(lotlXml, lotlSigners)) {
    throw new Error(
      "The list of trusted lists is not signed by a pinned Commission certificate",
    );
  }
  if (lotl.pointers.length === 0) {
    throw new Error("The list of trusted lists points to no national list");
  }

  const lists: TrustedListSource[] = [];
  const failures: TrustListFailure[] = [];
  const services: TrustListService[] = [];
  const ignored = new Set<string>();
  const seen = new Set<string>();
  const pointers = lotl.pointers.filter((pointer) => {
    if (pointer.url === lotlUrl || seen.has(pointer.url)) return false;
    seen.add(pointer.url);
    if (!targets.has(pointer.territory)) {
      ignored.add(pointer.territory);
      return false;
    }
    return true;
  });
  const downloads = await Promise.all(
    pointers.map(async (pointer) => {
      try {
        const fetched = await download(fetcher, pointer, policy, mirrorOf);
        return { ok: true as const, pointer, ...fetched };
      } catch (error) {
        return { ok: false as const, pointer, error: errorText(error) };
      }
    }),
  );

  for (const fetched of downloads) {
    const { pointer } = fetched;
    if (!fetched.ok) {
      failures.push({ ...pointer, reason: fetched.error });
      continue;
    }
    const { xml, fetchedFrom } = fetched;
    let parsed;
    try {
      parsed = parseTrustedList(xml);
    } catch (error) {
      failures.push({ ...pointer, reason: errorText(error) });
      continue;
    }
    if (!verifier.verify(xml, pointer.signerCertificates)) {
      failures.push({
        territory: pointer.territory,
        url: fetchedFrom,
        reason: "the list is not signed by a certificate the LOTL names",
      });
      continue;
    }
    if (parsed.territory !== pointer.territory) {
      failures.push({
        territory: pointer.territory,
        url: fetchedFrom,
        reason: `the list names territory ${parsed.territory || "none"}`,
      });
      continue;
    }
    lists.push({
      territory: pointer.territory,
      url: pointer.url,
      fetchedFrom,
      sequenceNumber: parsed.sequenceNumber,
      issuedAt: parsed.issuedAt,
      nextUpdate: parsed.nextUpdate,
      sha256: sha256Text(xml),
    });
    for (const service of parsed.services) {
      if (keepsSealUse(service)) services.push(snapshotServiceOf(service));
    }
  }

  lists.sort((a, b) => a.territory.localeCompare(b.territory));
  failures.sort((a, b) => a.territory.localeCompare(b.territory));
  sortServices(services);
  const present = new Set(lists.map((list) => list.territory));

  return {
    lotlUrl,
    lotlSequenceNumber: lotl.sequenceNumber,
    lotlSha256: sha256Text(lotlXml),
    builtAt: (options.now ?? new Date()).toISOString(),
    lists,
    failures,
    missing: sortedCodes(
      [...targets].filter((territory) => !present.has(territory)),
    ),
    ignored: sortedCodes([...ignored]),
    services,
  };
}

export function describeEuTrustListSnapshot(
  snapshot: EuTrustListSnapshot,
): string[] {
  const counts = new Map<string, number>();
  for (const service of snapshot.services) {
    counts.set(service.territory, (counts.get(service.territory) ?? 0) + 1);
  }
  const lines = [
    `LOTL #${snapshot.lotlSequenceNumber ?? "?"}: ${snapshot.lists.length} national lists, ${snapshot.services.length} qualified CA services for seals.`,
  ];
  for (const list of snapshot.lists) {
    const source =
      list.fetchedFrom === list.url
        ? ""
        : ` (Commission copy: ${list.fetchedFrom})`;
    lines.push(
      `  ${list.territory}  #${list.sequenceNumber ?? "?"}  ${counts.get(list.territory) ?? 0} services${source}`,
    );
  }
  for (const failure of snapshot.failures) {
    lines.push(
      `Failed ${failure.territory} (${failure.url}): ${failure.reason}`,
    );
  }
  if (snapshot.ignored.length > 0) {
    lines.push(`Ignored (not an EU/EEA list): ${snapshot.ignored.join(", ")}`);
  }
  lines.push(
    snapshot.missing.length > 0
      ? `Missing member states: ${snapshot.missing.join(", ")}`
      : "Every EU/EEA member state is in the snapshot.",
  );
  return lines;
}

import { createHash } from "node:crypto";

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

export interface TrustedListSource {
  territory: string;
  url: string;
  sequenceNumber: number | null;
  issuedAt: string | null;
  nextUpdate: string | null;
  sha256: string;
}

export interface EuTrustListService {
  territory: string;
  tspName: string;
  serviceName: string;
  statusStartingTime: string | null;
  uses: QualifiedServiceUse[];
  certificates: string[];
}

export interface EuTrustListSnapshot {
  lotlUrl: string;
  lotlSequenceNumber: number | null;
  lotlSha256: string;
  builtAt: string;
  lists: TrustedListSource[];
  failures: { territory: string; url: string; reason: string }[];
  services: EuTrustListService[];
}

export interface TrustListFetcher {
  fetchXml(url: string): Promise<string>;
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function keepsSealUse(service: QualifiedCaService): boolean {
  return service.uses.length === 0 || service.uses.includes("ForeSeals");
}

function failureOf(
  pointer: { territory: string; url: string },
  reason: string,
): EuTrustListSnapshot["failures"][number] {
  return { territory: pointer.territory, url: pointer.url, reason };
}

async function fetchWithRetry(
  fetcher: TrustListFetcher,
  url: string,
): Promise<string> {
  try {
    return await fetcher.fetchXml(url);
  } catch {
    return fetcher.fetchXml(url);
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function buildEuTrustListSnapshot(
  fetcher: TrustListFetcher,
  options: {
    lotlUrl?: string;
    now?: Date;
    verifier?: TrustListSignatureVerifier;
    lotlSignerSha256?: readonly string[];
  } = {},
): Promise<EuTrustListSnapshot> {
  const lotlUrl = options.lotlUrl ?? LOTL_URL;
  const verifier = options.verifier ?? xmlDsigVerifier;
  const pinned = new Set(options.lotlSignerSha256 ?? LOTL_SIGNER_SHA256);
  const lotlXml = await fetcher.fetchXml(lotlUrl);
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
  const failures: EuTrustListSnapshot["failures"] = [];
  const services: EuTrustListService[] = [];
  const seen = new Set<string>();
  const pointers = lotl.pointers.filter((pointer) => {
    if (pointer.url === lotlUrl || seen.has(pointer.url)) return false;
    seen.add(pointer.url);
    return true;
  });
  const downloads = await Promise.all(
    pointers.map(async (pointer) => {
      try {
        const xml = await fetchWithRetry(fetcher, pointer.url);
        return { ok: true as const, pointer, xml };
      } catch (error) {
        return { ok: false as const, pointer, error: errorText(error) };
      }
    }),
  );

  for (const download of downloads) {
    const { pointer } = download;
    if (!download.ok) {
      failures.push(failureOf(pointer, download.error));
      continue;
    }
    const { xml } = download;
    let parsed;
    try {
      parsed = parseTrustedList(xml);
    } catch (error) {
      failures.push(failureOf(pointer, errorText(error)));
      continue;
    }
    if (!verifier.verify(xml, pointer.signerCertificates)) {
      failures.push(
        failureOf(
          pointer,
          "the list is not signed by a certificate the LOTL names",
        ),
      );
      continue;
    }
    if (parsed.territory !== pointer.territory) {
      failures.push(
        failureOf(
          pointer,
          `the list names territory ${parsed.territory || "none"}`,
        ),
      );
      continue;
    }
    lists.push({
      territory: pointer.territory,
      url: pointer.url,
      sequenceNumber: parsed.sequenceNumber,
      issuedAt: parsed.issuedAt,
      nextUpdate: parsed.nextUpdate,
      sha256: sha256(xml),
    });
    for (const service of parsed.services) {
      if (!keepsSealUse(service)) continue;
      services.push({
        territory: service.territory,
        tspName: service.tspName,
        serviceName: service.serviceName,
        statusStartingTime: service.statusStartingTime,
        uses: service.uses,
        certificates: service.certificates,
      });
    }
  }

  lists.sort((a, b) => a.territory.localeCompare(b.territory));
  services.sort(
    (a, b) =>
      a.territory.localeCompare(b.territory) ||
      a.tspName.localeCompare(b.tspName) ||
      a.serviceName.localeCompare(b.serviceName),
  );

  return {
    lotlUrl,
    lotlSequenceNumber: lotl.sequenceNumber,
    lotlSha256: sha256(lotlXml),
    builtAt: (options.now ?? new Date()).toISOString(),
    lists,
    failures,
    services,
  };
}

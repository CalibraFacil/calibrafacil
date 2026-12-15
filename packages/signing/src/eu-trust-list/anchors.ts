import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

import { EU_TRUST_LIST_SNAPSHOT } from "./snapshot.generated.js";
import type { EuTrustListService, EuTrustListSnapshot } from "./snapshot.js";

export interface EuTrustAnchor {
  certificate: pkijs.Certificate;
  service: EuTrustListService;
}

function certificateFromBase64(base64: string): pkijs.Certificate | null {
  try {
    const der = Buffer.from(base64, "base64");
    const buffer = new ArrayBuffer(der.byteLength);
    new Uint8Array(buffer).set(der);
    const parsed = asn1js.fromBER(buffer);
    if (parsed.offset === -1) return null;
    return new pkijs.Certificate({ schema: parsed.result });
  } catch {
    return null;
  }
}

export function euTrustAnchorsOf(
  snapshot: EuTrustListSnapshot,
): EuTrustAnchor[] {
  const anchors: EuTrustAnchor[] = [];
  for (const service of snapshot.services) {
    for (const base64 of service.certificates) {
      const certificate = certificateFromBase64(base64);
      if (certificate) anchors.push({ certificate, service });
    }
  }
  return anchors;
}

let cached: EuTrustAnchor[] | null = null;

export function shippedEuTrustAnchors(): EuTrustAnchor[] {
  cached ??= euTrustAnchorsOf(EU_TRUST_LIST_SNAPSHOT);
  return cached;
}

export function shippedEuTrustListInfo(): {
  lotlSequenceNumber: number | null;
  builtAt: string;
  territories: string[];
} {
  return {
    lotlSequenceNumber: EU_TRUST_LIST_SNAPSHOT.lotlSequenceNumber,
    builtAt: EU_TRUST_LIST_SNAPSHOT.builtAt,
    territories: EU_TRUST_LIST_SNAPSHOT.lists.map((list) => list.territory),
  };
}

function sameCertificate(a: pkijs.Certificate, b: pkijs.Certificate): boolean {
  const left = new Uint8Array(a.toSchema(true).toBER(false));
  const right = new Uint8Array(b.toSchema(true).toBER(false));
  return (
    left.byteLength === right.byteLength &&
    left.every((value, index) => value === right[index])
  );
}

export function serviceForAnchor(
  anchors: readonly EuTrustAnchor[],
  certificate: pkijs.Certificate,
): EuTrustListService | null {
  return (
    anchors.find((anchor) => sameCertificate(anchor.certificate, certificate))
      ?.service ?? null
  );
}

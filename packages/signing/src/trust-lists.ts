import type { SigningTrustList } from "@calibra-facil/shared/signing-profile";
import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

import { EU_TRUST_LIST_SNAPSHOT } from "./eu-trust-list/snapshot.generated.js";
import type { TrustListService } from "./eu-trust-list/snapshot.js";
import { UK_TRUST_LIST_SNAPSHOT } from "./uk-trust-list/snapshot.generated.js";

export interface TrustListAnchor {
  list: SigningTrustList;
  certificate: pkijs.Certificate;
  service: TrustListService;
}

export interface TrustListMatch {
  list: SigningTrustList;
  territory: string;
  tspName: string;
  serviceName: string;
}

export interface TrustListInfo {
  list: SigningTrustList;
  sequenceNumber: number | null;
  builtAt: string;
  territories: string[];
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

export function trustListAnchorsOf(
  list: SigningTrustList,
  services: readonly TrustListService[],
): TrustListAnchor[] {
  const anchors: TrustListAnchor[] = [];
  for (const service of services) {
    for (const base64 of service.certificates) {
      const certificate = certificateFromBase64(base64);
      if (certificate) anchors.push({ list, certificate, service });
    }
  }
  return anchors;
}

function shippedServices(list: SigningTrustList): TrustListService[] {
  return list === "uk"
    ? UK_TRUST_LIST_SNAPSHOT.services
    : EU_TRUST_LIST_SNAPSHOT.services;
}

const cached = new Map<SigningTrustList, TrustListAnchor[]>();

export function shippedTrustListAnchors(
  lists: readonly SigningTrustList[],
): TrustListAnchor[] {
  return lists.flatMap((list) => {
    const known = cached.get(list);
    if (known) return known;
    const anchors = trustListAnchorsOf(list, shippedServices(list));
    cached.set(list, anchors);
    return anchors;
  });
}

export function shippedTrustListInfo(list: SigningTrustList): TrustListInfo {
  if (list === "uk") {
    return {
      list,
      sequenceNumber: UK_TRUST_LIST_SNAPSHOT.sequenceNumber,
      builtAt: UK_TRUST_LIST_SNAPSHOT.builtAt,
      territories: [UK_TRUST_LIST_SNAPSHOT.territory],
    };
  }
  return {
    list,
    sequenceNumber: EU_TRUST_LIST_SNAPSHOT.lotlSequenceNumber,
    builtAt: EU_TRUST_LIST_SNAPSHOT.builtAt,
    territories: EU_TRUST_LIST_SNAPSHOT.lists.map((entry) => entry.territory),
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

export function trustListMatchOf(
  anchors: readonly TrustListAnchor[],
  path: readonly pkijs.Certificate[],
): TrustListMatch | null {
  for (const certificate of path) {
    const anchor = anchors.find((candidate) =>
      sameCertificate(candidate.certificate, certificate),
    );
    if (anchor) {
      return {
        list: anchor.list,
        territory: anchor.service.territory,
        tspName: anchor.service.tspName,
        serviceName: anchor.service.serviceName,
      };
    }
  }
  return null;
}

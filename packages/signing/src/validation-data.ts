import {
  CertificateStatus,
  createOCSPRequest,
  getOCSPURI,
  parseOCSPResponse,
} from "pdf-rfc3161";
import * as pkijs from "pkijs";

import { createCrlFetcher } from "./crl-fetcher.js";
import { createHttpOcspTransport } from "./outbound.js";
import { extractCrlDistributionUrls, parseCrl } from "./revocation.js";

export interface RevocationSource {
  fetchCrl(url: string): Promise<Uint8Array | null>;
  fetchOcsp(url: string, request: Uint8Array): Promise<Uint8Array | null>;
}

export interface ValidationData {
  certificates: Uint8Array[];
  crls: Uint8Array[];
  ocspResponses: Uint8Array[];
}

export interface CollectedValidationData extends ValidationData {
  covered: pkijs.Certificate[];
  missing: pkijs.Certificate[];
}

export function createLiveRevocationSource(): RevocationSource {
  const crl = createCrlFetcher();
  const ocsp = createHttpOcspTransport();
  return {
    fetchCrl: (url) => crl(url),
    fetchOcsp: (url, request) => ocsp.post(url, request),
  };
}

function der(certificate: pkijs.Certificate): Uint8Array {
  return new Uint8Array(certificate.toSchema(true).toBER(false));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((value, i) => value === b[i]);
}

function isSelfIssued(certificate: pkijs.Certificate): boolean {
  return certificate.subject.isEqual(certificate.issuer);
}

function issuerOf(
  certificate: pkijs.Certificate,
  pool: readonly pkijs.Certificate[],
): pkijs.Certificate | null {
  return (
    pool.find(
      (candidate) =>
        candidate !== certificate &&
        candidate.subject.isEqual(certificate.issuer),
    ) ?? null
  );
}

async function ocspFor(
  certificate: pkijs.Certificate,
  issuer: pkijs.Certificate,
  source: RevocationSource,
): Promise<Uint8Array | null> {
  let url: string | null = null;
  try {
    url = getOCSPURI(certificate);
  } catch {
    url = null;
  }
  if (!url) return null;
  try {
    const request = await createOCSPRequest(certificate, issuer, {
      includeNonce: false,
    });
    const response = await source.fetchOcsp(url, request);
    if (!response) return null;
    const parsed = parseOCSPResponse(response);
    return parsed.certStatus === CertificateStatus.GOOD ? response : null;
  } catch {
    return null;
  }
}

async function crlFor(
  certificate: pkijs.Certificate,
  issuer: pkijs.Certificate,
  source: RevocationSource,
): Promise<Uint8Array | null> {
  for (const url of extractCrlDistributionUrls(certificate)) {
    const bytes = await source.fetchCrl(url);
    if (!bytes) continue;
    const crl = parseCrl(bytes);
    if (!crl || !crl.issuer.isEqual(issuer.subject)) continue;
    let signed = false;
    try {
      signed = await crl.verify({ issuerCertificate: issuer });
    } catch {
      signed = false;
    }
    if (!signed) continue;
    const serial = certificate.serialNumber.valueBlock.valueHexView;
    const revoked = (crl.revokedCertificates ?? []).some((entry) =>
      sameBytes(entry.userCertificate.valueBlock.valueHexView, serial),
    );
    if (revoked) return null;
    return bytes;
  }
  return null;
}

function addUnique(pool: pkijs.Certificate[], certificate: pkijs.Certificate) {
  const bytes = der(certificate);
  if (!pool.some((known) => sameBytes(der(known), bytes))) {
    pool.push(certificate);
  }
}

export async function collectValidationData(
  chains: readonly (readonly pkijs.Certificate[])[],
  source: RevocationSource,
  knownIssuers: readonly pkijs.Certificate[] = [],
): Promise<CollectedValidationData> {
  const pool: pkijs.Certificate[] = [];
  for (const chain of chains) {
    for (const certificate of chain) addUnique(pool, certificate);
  }
  for (let index = 0; index < pool.length; index += 1) {
    const certificate = pool[index];
    if (!certificate || isSelfIssued(certificate)) continue;
    if (issuerOf(certificate, pool)) continue;
    const issuer = issuerOf(certificate, knownIssuers);
    if (issuer) addUnique(pool, issuer);
  }

  const crls: Uint8Array[] = [];
  const ocspResponses: Uint8Array[] = [];
  const covered: pkijs.Certificate[] = [];
  const missing: pkijs.Certificate[] = [];

  for (const certificate of pool) {
    if (isSelfIssued(certificate)) continue;
    const issuer = issuerOf(certificate, pool);
    if (!issuer) {
      missing.push(certificate);
      continue;
    }
    const ocsp = await ocspFor(certificate, issuer, source);
    if (ocsp) {
      ocspResponses.push(ocsp);
      covered.push(certificate);
      continue;
    }
    const crl = await crlFor(certificate, issuer, source);
    if (crl) {
      if (!crls.some((known) => sameBytes(known, crl))) crls.push(crl);
      covered.push(certificate);
      continue;
    }
    missing.push(certificate);
  }

  return {
    certificates: pool.map(der),
    crls,
    ocspResponses,
    covered,
    missing,
  };
}

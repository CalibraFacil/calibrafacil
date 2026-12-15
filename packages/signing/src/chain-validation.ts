import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as asn1js from "asn1js";
import * as pkijs from "pkijs";
import forge from "node-forge";

import { SigningError } from "./types.js";
import { ICP_BRASIL_TRUST_STORE_PEM } from "./trust-store.generated.js";

function binaryStringToArrayBuffer(binary: string): ArrayBuffer {
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    view[i] = binary.charCodeAt(i) & 0xff;
  }
  return buffer;
}

export function forgeCertificateToPkijs(
  certificate: forge.pki.Certificate,
): pkijs.Certificate {
  const der = forge.asn1
    .toDer(forge.pki.certificateToAsn1(certificate))
    .getBytes();
  return new pkijs.Certificate({
    schema: asn1js.fromBER(binaryStringToArrayBuffer(der)).result,
  });
}

export function parsePemCertificates(pem: string): pkijs.Certificate[] {
  const blocks = pem.match(
    /-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----/g,
  );
  if (!blocks) return [];
  return blocks.map((block) => {
    const base64 = block
      .replace(/-----(BEGIN|END) CERTIFICATE-----/g, "")
      .replace(/\s+/g, "");
    const der = Buffer.from(base64, "base64");
    const arrayBuffer = der.buffer.slice(
      der.byteOffset,
      der.byteOffset + der.byteLength,
    );
    return new pkijs.Certificate({
      schema: asn1js.fromBER(arrayBuffer).result,
    });
  });
}

export function loadTrustStore(directory: string): pkijs.Certificate[] {
  let entries: string[];
  try {
    entries = readdirSync(directory);
  } catch {
    return [];
  }
  const anchors: pkijs.Certificate[] = [];
  for (const entry of entries) {
    if (!/\.(crt|cer|pem)$/i.test(entry)) continue;
    const content = readFileSync(join(directory, entry), "utf8");
    anchors.push(...parsePemCertificates(content));
  }
  return anchors;
}

export interface ChainValidationResult {
  valid: boolean;
  path?: pkijs.Certificate[];
  errorCode?: "INVALID_CHAIN" | "CERTIFICATE_REVOKED";
  message?: string;
}

export interface ChainValidationOptions {
  trustAnchors: pkijs.Certificate[];
  intermediates?: forge.pki.Certificate[];
  crls?: pkijs.CertificateRevocationList[];
  checkDate?: Date;
}

export interface PkijsChainValidationOptions {
  trustAnchors: pkijs.Certificate[];
  intermediates?: pkijs.Certificate[];
  crls?: pkijs.CertificateRevocationList[];
  checkDate?: Date;
}

export async function validatePkijsChain(
  leaf: pkijs.Certificate,
  options: PkijsChainValidationOptions,
): Promise<ChainValidationResult> {
  if (options.trustAnchors.length === 0) {
    throw new SigningError(
      "Nenhuma âncora de confiança ICP-Brasil carregada. Rode scripts/fetch-icp-brasil-trust-store.mjs.",
      "INVALID_CHAIN",
    );
  }

  const engine = new pkijs.CertificateChainValidationEngine({
    trustedCerts: options.trustAnchors,
    certs: [...(options.intermediates ?? []), leaf],
    crls: options.crls ?? [],
    checkDate: options.checkDate ?? new Date(),
  });

  let verification: Awaited<ReturnType<typeof engine.verify>>;
  try {
    verification = await engine.verify();
  } catch (error) {
    return {
      valid: false,
      errorCode: "INVALID_CHAIN",
      message:
        error instanceof Error
          ? error.message
          : "Falha ao validar a cadeia de certificação",
    };
  }

  if (!verification.result) {
    const message =
      verification.resultMessage || "Cadeia de certificação inválida";
    const revoked = /revok/i.test(message);
    return {
      valid: false,
      errorCode: revoked ? "CERTIFICATE_REVOKED" : "INVALID_CHAIN",
      message,
    };
  }

  return { valid: true, path: verification.certificatePath ?? [] };
}

export async function validateCertificateChain(
  certificate: forge.pki.Certificate,
  options: ChainValidationOptions,
): Promise<ChainValidationResult> {
  return validatePkijsChain(forgeCertificateToPkijs(certificate), {
    trustAnchors: options.trustAnchors,
    intermediates: (options.intermediates ?? []).map(forgeCertificateToPkijs),
    crls: options.crls,
    checkDate: options.checkDate,
  });
}

let cachedAnchors: pkijs.Certificate[] | null = null;

export function getIcpBrasilTrustAnchors(): pkijs.Certificate[] {
  if (cachedAnchors === null) {
    cachedAnchors = parsePemCertificates(ICP_BRASIL_TRUST_STORE_PEM);
  }
  return cachedAnchors;
}

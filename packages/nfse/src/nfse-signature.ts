import { createHash, createVerify } from "node:crypto";
import {
  extractSubjectIdentifier,
  getIcpBrasilTrustAnchors,
  parsePemCertificates,
  validateCertificateChain,
} from "@calibra-facil/signing";
import { XMLParser } from "fast-xml-parser";
import forge from "node-forge";
import { isBrazilianTaxId } from "@calibra-facil/shared/subject-identifier";
import { NFSE_NAMESPACE, NFSE_XML_MAX_BYTES } from "./nfse-xml";
import { XMLDSIG_NAMESPACE } from "./signature";

export const NFSE_SIGNATURE_FAILURES = [
  "not_xml",
  "no_signature",
  "unsupported",
  "digest_mismatch",
  "signature_invalid",
  "untrusted_chain",
  "signed_by_emitter",
] as const;
export type NfseSignatureFailure = (typeof NFSE_SIGNATURE_FAILURES)[number];

export type NfseSignatureCheck =
  | { verified: true; signerName: string | null; signerId: string | null }
  | { verified: false; reason: NfseSignatureFailure };

type Node = {
  name: string;
  attributes: Record<string, string>;
  children: Array<Node | string>;
};

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  processEntities: true,
});

const DIGESTS: Record<string, "sha1" | "sha256"> = {
  "http://www.w3.org/2000/09/xmldsig#sha1": "sha1",
  "http://www.w3.org/2001/04/xmlenc#sha256": "sha256",
};

const SIGNATURES: Record<string, "sha1" | "sha256"> = {
  "http://www.w3.org/2000/09/xmldsig#rsa-sha1": "sha1",
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256": "sha256",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toNodes(list: unknown): Array<Node | string> | null {
  if (!Array.isArray(list)) return null;
  const out: Array<Node | string> = [];
  for (const entry of list) {
    if (!isRecord(entry)) return null;
    const keys = Object.keys(entry).filter((key) => key !== ":@");
    const [name] = keys;
    if (keys.length !== 1 || name === undefined) return null;
    if (name === "#text") {
      out.push(String(entry[name]));
      continue;
    }
    if (name.startsWith("?")) continue;
    if (name.includes(":") || name.startsWith("#") || name.startsWith("!")) {
      return null;
    }
    const attributes: Record<string, string> = {};
    const raw = entry[":@"];
    if (isRecord(raw)) {
      for (const [key, value] of Object.entries(raw)) {
        if (key.includes(":")) return null;
        attributes[key] = String(value);
      }
    }
    const children = toNodes(entry[name]);
    if (!children) return null;
    out.push({ name, attributes, children });
  }
  return out;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r/g, "&#xD;");
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#x9;")
    .replace(/\n/g, "&#xA;")
    .replace(/\r/g, "&#xD;");
}

function canonical(
  node: Node,
  inherited: string,
  rendered: string | null,
): string {
  const namespace = node.attributes.xmlns ?? inherited;
  const names = Object.keys(node.attributes)
    .filter((name) => name !== "xmlns")
    .sort();
  const declaration =
    namespace === rendered ? "" : ` xmlns="${escapeAttribute(namespace)}"`;
  const attributes = names
    .map((name) => ` ${name}="${escapeAttribute(node.attributes[name] ?? "")}"`)
    .join("");
  const content = node.children
    .map((child) =>
      typeof child === "string"
        ? escapeText(child)
        : canonical(child, namespace, namespace),
    )
    .join("");
  return `<${node.name}${declaration}${attributes}>${content}</${node.name}>`;
}

function childOf(node: Node | undefined, name: string): Node | undefined {
  return node?.children.find(
    (child): child is Node => typeof child !== "string" && child.name === name,
  );
}

function textOf(node: Node | undefined): string {
  return (node?.children ?? [])
    .filter((child): child is string => typeof child === "string")
    .join("")
    .replace(/\s+/g, "");
}

function failed(reason: NfseSignatureFailure): NfseSignatureCheck {
  return { verified: false, reason };
}

function pemOf(base64: string): string {
  const lines = base64.match(/.{1,64}/g) ?? [];
  return [
    "-----BEGIN CERTIFICATE-----",
    ...lines,
    "-----END CERTIFICATE-----",
    "",
  ].join("\n");
}

export async function verifyNfseSignature(
  xml: string,
  options: {
    trustAnchorsPem?: string;
    emitterId?: string | null;
    checkDate?: Date;
  } = {},
): Promise<NfseSignatureCheck> {
  if (
    Buffer.byteLength(xml, "utf8") > NFSE_XML_MAX_BYTES ||
    /<!DOCTYPE|<!ENTITY/i.test(xml)
  ) {
    return failed("not_xml");
  }
  let parsed: unknown;
  try {
    parsed = parser.parse(xml);
  } catch {
    return failed("not_xml");
  }
  const top = toNodes(parsed);
  if (!top) return failed("unsupported");
  const root = top.find(
    (entry): entry is Node =>
      typeof entry !== "string" && entry.name === "NFSe",
  );
  const info = childOf(root, "infNFSe");
  if (!root || !info) return failed("not_xml");
  const signature = childOf(root, "Signature");
  const signedInfo = childOf(signature, "SignedInfo");
  const reference = childOf(signedInfo, "Reference");
  if (!signature || !signedInfo || !reference) return failed("no_signature");

  const rootNamespace = root.attributes.xmlns ?? "";
  const signatureNamespace = signature.attributes.xmlns ?? rootNamespace;
  if (
    rootNamespace !== NFSE_NAMESPACE ||
    signatureNamespace !== XMLDSIG_NAMESPACE
  ) {
    return failed("unsupported");
  }
  const digestHash =
    DIGESTS[childOf(reference, "DigestMethod")?.attributes.Algorithm ?? ""];
  const signatureHash =
    SIGNATURES[
      childOf(signedInfo, "SignatureMethod")?.attributes.Algorithm ?? ""
    ];
  if (!digestHash || !signatureHash) return failed("unsupported");
  if (reference.attributes.URI !== `#${info.attributes.Id ?? ""}`) {
    return failed("unsupported");
  }

  const digest = createHash(digestHash)
    .update(canonical(info, rootNamespace, null), "utf8")
    .digest("base64");
  if (digest !== textOf(childOf(reference, "DigestValue"))) {
    return failed("digest_mismatch");
  }

  const certificateBase64 = textOf(
    childOf(
      childOf(childOf(signature, "KeyInfo"), "X509Data"),
      "X509Certificate",
    ),
  );
  if (!certificateBase64) return failed("no_signature");
  const certificatePem = pemOf(certificateBase64);
  let certificate: forge.pki.Certificate;
  try {
    certificate = forge.pki.certificateFromPem(certificatePem);
    const verifier = createVerify(`RSA-${signatureHash.toUpperCase()}`);
    verifier.update(canonical(signedInfo, signatureNamespace, null), "utf8");
    if (
      !verifier.verify(
        certificatePem,
        textOf(childOf(signature, "SignatureValue")),
        "base64",
      )
    ) {
      return failed("signature_invalid");
    }
  } catch {
    return failed("signature_invalid");
  }

  const chain = await validateCertificateChain(certificate, {
    trustAnchors: options.trustAnchorsPem
      ? parsePemCertificates(options.trustAnchorsPem)
      : getIcpBrasilTrustAnchors(),
    checkDate: options.checkDate,
  });
  if (!chain.valid) return failed("untrusted_chain");

  const identifier = extractSubjectIdentifier(certificate);
  const signerId = isBrazilianTaxId(identifier) ? identifier.value : null;
  const emitter = (options.emitterId ?? "").replace(/[^0-9A-Za-z]/g, "");
  if (signerId && emitter && signerId.slice(0, 8) === emitter.slice(0, 8)) {
    return failed("signed_by_emitter");
  }
  const commonName: unknown = certificate.subject.getField("CN")?.value;
  return {
    verified: true,
    signerName: typeof commonName === "string" ? commonName : null,
    signerId,
  };
}

import {
  constants,
  createHash,
  createPublicKey,
  KeyObject,
  verify,
  type KeyLike,
} from "node:crypto";
import { DOMParser } from "@xmldom/xmldom";
import {
  createOptionalCallbackFunction,
  SignedXml,
  type SignatureAlgorithm,
} from "xml-crypto";

const XMLDSIG_NS = "http://www.w3.org/2000/09/xmldsig#";

export const LOTL_SIGNER_SHA256 = [
  "236103f03a8031ae8f47f9059bf8de38564cdbfebedde4a597d50f8980aa653b",
  "e0a620fbb6747362bb933ac44169d676a553444716cf5f31605f12a22b8396b1",
  "c0641c4f7d56c431b1c924742db7fce9c1eef7d7fd212113a2768486b3abcdc5",
  "df7e29360c34b2b8d6d5f40325c1d4d12c9922cecd33b7407674a74b2b3ca1e5",
  "b63d416744e7098bf9ec2caa596a93bc2468e37f8284ba65ecc061711bcbaa18",
  "d2064fdd70f6982dcc516b86d9d5c56aea939417c624b2e478c0b29de54f8474",
] as const;

type VerifyOptions = { kind: "pss" } | { kind: "ecdsa" };

function verifyWith(
  digest: "sha256" | "sha384" | "sha512",
  options: VerifyOptions,
  material: string,
  key: KeyLike,
  signatureValue: string,
): boolean {
  const signature = Buffer.from(signatureValue, "base64");
  const data = Buffer.from(material, "utf8");
  const publicKey = key instanceof KeyObject ? key : createPublicKey(key);
  if (options.kind === "pss") {
    return verify(
      digest,
      data,
      {
        key: publicKey,
        padding: constants.RSA_PKCS1_PSS_PADDING,
        saltLength: constants.RSA_PSS_SALTLEN_AUTO,
      },
      signature,
    );
  }
  return verify(
    digest,
    data,
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    signature,
  );
}

function verificationOnlyAlgorithm(
  uri: string,
  digest: "sha256" | "sha384" | "sha512",
  options: VerifyOptions,
): new () => SignatureAlgorithm {
  return class implements SignatureAlgorithm {
    getSignature = createOptionalCallbackFunction((): string => {
      throw new Error("verification only");
    });
    verifySignature = createOptionalCallbackFunction(
      (material: string, key: KeyLike, signatureValue: string): boolean =>
        verifyWith(digest, options, material, key, signatureValue),
    );
    getAlgorithmName = () => uri;
  };
}

const EXTRA_ALGORITHMS: Record<string, new () => SignatureAlgorithm> = {
  "http://www.w3.org/2007/05/xmldsig-more#sha256-rsa-MGF1":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2007/05/xmldsig-more#sha256-rsa-MGF1",
      "sha256",
      { kind: "pss" },
    ),
  "http://www.w3.org/2007/05/xmldsig-more#sha384-rsa-MGF1":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2007/05/xmldsig-more#sha384-rsa-MGF1",
      "sha384",
      { kind: "pss" },
    ),
  "http://www.w3.org/2007/05/xmldsig-more#sha512-rsa-MGF1":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2007/05/xmldsig-more#sha512-rsa-MGF1",
      "sha512",
      { kind: "pss" },
    ),
  "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256",
      "sha256",
      { kind: "ecdsa" },
    ),
  "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha384":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha384",
      "sha384",
      { kind: "ecdsa" },
    ),
  "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha512":
    verificationOnlyAlgorithm(
      "http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha512",
      "sha512",
      { kind: "ecdsa" },
    ),
};

export interface TrustListSignatureVerifier {
  verify(xml: string, signerCertificates: readonly string[]): boolean;
}

export function certificateSha256(base64Der: string): string {
  return createHash("sha256")
    .update(Buffer.from(base64Der, "base64"))
    .digest("hex");
}

function toPem(base64Der: string): string {
  const body = base64Der.replace(/\s+/g, "").match(/.{1,64}/g) ?? [];
  return `-----BEGIN CERTIFICATE-----\n${body.join("\n")}\n-----END CERTIFICATE-----\n`;
}

function envelopedSignature(xml: string) {
  const document = new DOMParser().parseFromString(xml, "text/xml");
  const root = document.documentElement;
  if (!root) return null;
  const signatures = document.getElementsByTagNameNS(XMLDSIG_NS, "Signature");
  for (let index = 0; index < signatures.length; index += 1) {
    const node = signatures.item(index);
    if (node && node.parentNode === root) {
      return { node, rootId: root.getAttribute("Id") };
    }
  }
  return null;
}

export function embeddedSignerCertificates(xml: string): string[] {
  const signature = envelopedSignature(xml);
  if (!signature) return [];
  const certificates: string[] = [];
  const nodes = signature.node.getElementsByTagNameNS(
    XMLDSIG_NS,
    "X509Certificate",
  );
  for (let index = 0; index < nodes.length; index += 1) {
    const value = nodes.item(index)?.textContent?.replace(/\s+/g, "");
    if (value) certificates.push(value);
  }
  return certificates;
}

export function certificateSha1(base64Der: string): string {
  return createHash("sha1")
    .update(Buffer.from(base64Der, "base64"))
    .digest("hex");
}

function coversWholeList(signed: SignedXml, rootId: string | null): boolean {
  return signed
    .getReferences()
    .some(
      (reference) =>
        reference.uri === "" ||
        (rootId !== null && reference.uri === `#${rootId}`),
    );
}

export const xmlDsigVerifier: TrustListSignatureVerifier = {
  verify(xml, signerCertificates) {
    const signature = envelopedSignature(xml);
    if (!signature) return false;
    for (const certificate of signerCertificates) {
      try {
        const signed = new SignedXml({ publicCert: toPem(certificate) });
        signed.SignatureAlgorithms = {
          ...signed.SignatureAlgorithms,
          ...EXTRA_ALGORITHMS,
        };
        signed.loadSignature(signature.node);
        if (
          signed.checkSignature(xml) &&
          coversWholeList(signed, signature.rootId)
        ) {
          return true;
        }
      } catch {
        continue;
      }
    }
    return false;
  },
};

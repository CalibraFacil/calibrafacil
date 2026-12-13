/**
 * XML Signature (XMLDSig, enveloped) of the documents this package builds.
 *
 * What the official sources fix (Anexo I v1.02 and the FAQ of 23/11/2026):
 * the signature is enveloped, placed in the element that carries the `Id`
 * attribute's parent (`DPS`, `pedRegEvento`), references that `Id`, and is
 * made with the emitter's ICP-Brasil certificate (rules E0714 to E0718).
 *
 * What they do NOT fix: the algorithms. The official schema package ships the
 * generic `xmldsig-core-schema.xsd`, which constrains none, and no manual read
 * for this integration names one. Open-source implementations disagree
 * (RSA-SHA1 as in the NF-e, or RSA-SHA256). {@link DPS_SIGNATURE_PROFILE} is
 * therefore the ONE place the choice lives. It is SHA-256 because SHA-1 is no
 * longer acceptable for a new signature and most of the implementations found
 * use it; that is a judgement, not a citation. It stays UNCONFIRMED until a
 * DPS is accepted in produção restrita: if the system refuses the signature
 * (E0714), switch this constant to {@link XMLDSIG_SHA1} and nothing else
 * changes.
 */
import { createHash, createSign, createVerify } from "node:crypto";
import type { NfseCredential } from "./credential";
import { el, serializeXml, type XmlElement } from "./xml";

export const XMLDSIG_NAMESPACE = "http://www.w3.org/2000/09/xmldsig#";

const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const ENVELOPED = "http://www.w3.org/2000/09/xmldsig#enveloped-signature";

export type SignatureProfile = {
  /** Node's name of the digest. */
  hash: "sha256" | "sha1";
  signatureMethod: string;
  digestMethod: string;
};

export const XMLDSIG_SHA256: SignatureProfile = {
  hash: "sha256",
  signatureMethod: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
  digestMethod: "http://www.w3.org/2001/04/xmlenc#sha256",
};

export const XMLDSIG_SHA1: SignatureProfile = {
  hash: "sha1",
  signatureMethod: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
  digestMethod: "http://www.w3.org/2000/09/xmldsig#sha1",
};

/** The algorithms every signature of this package uses. See the note above. */
export const DPS_SIGNATURE_PROFILE: SignatureProfile = XMLDSIG_SHA256;

function signedInfo(
  referenceId: string,
  digest: string,
  profile: SignatureProfile,
): XmlElement {
  return el("SignedInfo", [
    el("CanonicalizationMethod", [], { Algorithm: C14N }),
    el("SignatureMethod", [], { Algorithm: profile.signatureMethod }),
    el(
      "Reference",
      [
        el("Transforms", [
          el("Transform", [], { Algorithm: ENVELOPED }),
          el("Transform", [], { Algorithm: C14N }),
        ]),
        el("DigestMethod", [], { Algorithm: profile.digestMethod }),
        el("DigestValue", digest),
      ],
      { URI: `#${referenceId}` },
    ),
  ]);
}

export type SignedDocument = {
  /** The whole document, declaration included, ready to compress and send. */
  xml: string;
  digest: string;
  signatureValue: string;
};

/**
 * Builds `<root xmlns=namespace ...>{signed}{Signature}</root>`, where the
 * signature covers `signed` (the element with the `Id` attribute).
 *
 * The digest is taken over the canonical form of `signed` as a document
 * subset: its inherited default namespace is spelled out on it. The signature
 * value is taken over the canonical `SignedInfo`, whose inherited namespace is
 * XMLDSig's. Both are exactly the text this function then embeds, minus those
 * inherited declarations.
 */
export function signEnveloped(params: {
  root: { name: string; attributes: Readonly<Record<string, string>> };
  namespace: string;
  signed: XmlElement;
  credential: Pick<NfseCredential, "privateKey" | "certificateBase64">;
  profile?: SignatureProfile;
}): SignedDocument {
  const profile = params.profile ?? DPS_SIGNATURE_PROFILE;
  const referenceId = params.signed.attributes.Id;
  if (!referenceId) throw new Error("The signed element has no Id attribute");

  const digest = createHash(profile.hash)
    .update(serializeXml(params.signed, params.namespace), "utf8")
    .digest("base64");
  const info = signedInfo(referenceId, digest, profile);
  const signatureValue = createSign(`RSA-${profile.hash.toUpperCase()}`)
    .update(serializeXml(info, XMLDSIG_NAMESPACE), "utf8")
    .sign(params.credential.privateKey, "base64");

  const signature = el("Signature", [
    info,
    el("SignatureValue", signatureValue),
    el("KeyInfo", [
      el("X509Data", [
        el("X509Certificate", params.credential.certificateBase64),
      ]),
    ]),
  ]);
  const body =
    serializeXml(params.signed) + serializeXml(signature, XMLDSIG_NAMESPACE);
  // oxlint-disable-next-line unicorn/no-array-sort -- a fresh array; this package targets a lib without toSorted.
  const attributes = Object.keys(params.root.attributes)
    .sort()
    .map((name) => ` ${name}="${params.root.attributes[name]}"`)
    .join("");
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?><${params.root.name} xmlns="${params.namespace}"${attributes}>${body}</${params.root.name}>`,
    digest,
    signatureValue,
  };
}

/**
 * Checks a document produced by {@link signEnveloped}: the digest of the
 * signed element and the signature over `SignedInfo`, against the given
 * certificate. It reads the text this package wrote (it is not a general
 * XMLDSig verifier), and is used by the tests and before a DPS is stored.
 */
export function verifyEnveloped(params: {
  xml: string;
  signedName: string;
  namespace: string;
  certificatePem: string;
  profile?: SignatureProfile;
}): boolean {
  const profile = params.profile ?? DPS_SIGNATURE_PROFILE;
  const { xml, signedName } = params;
  const start = xml.indexOf(`<${signedName} `);
  const endTag = `</${signedName}>`;
  const end = xml.indexOf(endTag, start);
  const infoStart = xml.indexOf("<SignedInfo>");
  const infoEnd = xml.indexOf("</SignedInfo>", infoStart);
  if (start === -1 || end === -1 || infoStart === -1 || infoEnd === -1) {
    return false;
  }
  const signed = xml.slice(start, end + endTag.length);
  const canonicalSigned = signed.replace(
    `<${signedName} `,
    `<${signedName} xmlns="${params.namespace}" `,
  );
  const digest = createHash(profile.hash)
    .update(canonicalSigned, "utf8")
    .digest("base64");
  if (!xml.includes(`<DigestValue>${digest}</DigestValue>`)) return false;

  const info = xml
    .slice(infoStart, infoEnd + "</SignedInfo>".length)
    .replace("<SignedInfo>", `<SignedInfo xmlns="${XMLDSIG_NAMESPACE}">`);
  const value = /<SignatureValue>([^<]+)<\/SignatureValue>/.exec(xml)?.[1];
  if (!value) return false;
  return createVerify(`RSA-${profile.hash.toUpperCase()}`)
    .update(info, "utf8")
    .verify(params.certificatePem, value, "base64");
}

import { describe, expect, it } from "vitest";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { openNfseCredential } from "./credential";
import { NFSE_NAMESPACE } from "./nfse-xml";
import { verifyNfseSignature } from "./nfse-signature";
import { XMLDSIG_SHA1, signEnveloped } from "./signature";
import { makeIcpFixtureCertificate } from "./testing";
import { el } from "./xml";

const KEY = "3550308221122233300018100000000000122612000015A7K3";
const LAB = "11222333000181";
const NATIONAL = "45997418000153";

const ca = makeFixtureCa();
const national = openNfseCredential(
  makeIcpFixtureCertificate(ca, { password: "s", cnpj: NATIONAL }).p12,
  "s",
);
const emitter = openNfseCredential(
  makeIcpFixtureCertificate(ca, { password: "s", cnpj: LAB }).p12,
  "s",
);

function signedNote(
  credential = national,
  profile?: Parameters<typeof signEnveloped>[0]["profile"],
) {
  return signEnveloped({
    root: { name: "NFSe", attributes: { versao: "1.02" } },
    namespace: NFSE_NAMESPACE,
    signed: el(
      "infNFSe",
      [
        el("xLocEmi", "São Paulo"),
        el("nNFSe", "12"),
        el("emit", [el("CNPJ", LAB), el("xNome", "Aço & Cia <Sul>")]),
        el("valores", [el("vLiq", "450.00")]),
      ],
      { Id: `NFS${KEY}` },
    ),
    credential,
    profile,
  }).xml;
}

const trusted = { trustAnchorsPem: ca.pem, emitterId: LAB };

describe("the signature of an uploaded NFS-e XML", () => {
  it("verifies an intact note signed with a trusted certificate that is not the emitter's", async () => {
    expect(await verifyNfseSignature(signedNote(), trusted)).toMatchObject({
      verified: true,
      signerId: NATIONAL,
    });
    expect(
      await verifyNfseSignature(signedNote(national, XMLDSIG_SHA1), trusted),
    ).toMatchObject({ verified: true });
  });

  it("an altered note does not verify", async () => {
    const altered = signedNote().replace(
      "<vLiq>450.00</vLiq>",
      "<vLiq>4.50</vLiq>",
    );
    expect(await verifyNfseSignature(altered, trusted)).toEqual({
      verified: false,
      reason: "digest_mismatch",
    });
    const value = /<SignatureValue>([^<]+)</.exec(signedNote())?.[1] ?? "";
    const forged = Buffer.from(value, "base64");
    forged[0] = (forged[0] ?? 0) ^ 0xff;
    expect(
      await verifyNfseSignature(
        signedNote().replace(value, forged.toString("base64")),
        trusted,
      ),
    ).toEqual({ verified: false, reason: "signature_invalid" });
  });

  it("a certificate outside the trusted roots, or the emitter signing its own note, is refused", async () => {
    expect(
      await verifyNfseSignature(signedNote(), {
        trustAnchorsPem: makeFixtureCa().pem,
        emitterId: LAB,
      }),
    ).toEqual({ verified: false, reason: "untrusted_chain" });
    expect(await verifyNfseSignature(signedNote(emitter), trusted)).toEqual({
      verified: false,
      reason: "signed_by_emitter",
    });
  });

  it("a note without a signature, or one this reader cannot canonicalise, is not verified", async () => {
    const unsigned = signedNote().replace(/<Signature.*<\/Signature>/s, "");
    expect(await verifyNfseSignature(unsigned, trusted)).toEqual({
      verified: false,
      reason: "no_signature",
    });
    const prefixed = signedNote().replace(
      "<xLocEmi>São Paulo</xLocEmi>",
      '<ns:x xmlns:ns="urn:x">a</ns:x>',
    );
    expect(await verifyNfseSignature(prefixed, trusted)).toEqual({
      verified: false,
      reason: "unsupported",
    });
    expect(await verifyNfseSignature("<a><!DOCTYPE x></a>", trusted)).toEqual({
      verified: false,
      reason: "not_xml",
    });
  });
});

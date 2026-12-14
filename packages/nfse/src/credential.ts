import { createPrivateKey, type KeyObject } from "node:crypto";
import { parsePkcs12 } from "@calibra-facil/signing";
import forge from "node-forge";

export type NfseCredential = {
  certificatePem: string;
  certificateBase64: string;
  privateKeyPem: string;
  privateKey: KeyObject;
  chainPems: string[];
};

export function openNfseCredential(
  p12: Buffer,
  password: string,
): NfseCredential {
  const info = parsePkcs12(p12, password);
  const certificatePem = forge.pki.certificateToPem(info.certificate);
  const der = forge.asn1
    .toDer(forge.pki.certificateToAsn1(info.certificate))
    .getBytes();
  const privateKeyPem = forge.pki.privateKeyInfoToPem(
    forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(info.privateKey)),
  );
  return {
    certificatePem,
    certificateBase64: Buffer.from(der, "binary").toString("base64"),
    privateKeyPem,
    privateKey: createPrivateKey(privateKeyPem),
    chainPems: info.chain.map((certificate) =>
      forge.pki.certificateToPem(certificate),
    ),
  };
}

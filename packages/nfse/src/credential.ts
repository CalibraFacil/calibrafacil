/**
 * The laboratory's certificate, opened for the two things the national API
 * asks of it: signing the XML and authenticating the TLS connection.
 */
import { createPrivateKey, type KeyObject } from "node:crypto";
import { parsePkcs12 } from "@calibra-facil/signing";
import forge from "node-forge";

export type NfseCredential = {
  /** PEM of the end-entity certificate. */
  certificatePem: string;
  /** The certificate's DER, base64: what `X509Certificate` carries. */
  certificateBase64: string;
  /** PEM (PKCS#8) of its private key, for the TLS client. */
  privateKeyPem: string;
  /** The same key, ready to sign. */
  privateKey: KeyObject;
  /** PEMs of the intermediates the PKCS#12 carries, sent with the certificate. */
  chainPems: string[];
};

/** Opens a PKCS#12 (the wallet's A1) as an NFS-e credential. Throws `SigningError` on a bad file or password. */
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

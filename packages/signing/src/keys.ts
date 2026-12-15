import forge from "node-forge";

import { SigningError } from "./types.js";

export async function importRsaSigningKey(
  key: forge.pki.PrivateKey,
): Promise<CryptoKey> {
  if (!("n" in key) || !("e" in key)) {
    throw new SigningError(
      "Only RSA signing keys are supported",
      "INVALID_P12",
    );
  }
  const pkcs8 = Buffer.from(
    forge.asn1
      .toDer(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key)))
      .getBytes(),
    "binary",
  );
  const buffer = new ArrayBuffer(pkcs8.byteLength);
  new Uint8Array(buffer).set(pkcs8);
  return globalThis.crypto.subtle.importKey(
    "pkcs8",
    buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

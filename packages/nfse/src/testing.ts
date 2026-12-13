/**
 * Test fixtures (`@calibra-facil/nfse/testing`): PKCS#12 files shaped like
 * ICP-Brasil A1 certificates, with the holder in the subjectAltName `otherName`
 * the national NFS-e API reads (CNPJ for an e-CNPJ, the person data for an
 * e-CPF), so the production parser is exercised on the real structure.
 * NEVER imported by production code.
 */
import type { FixtureCa } from "@calibra-facil/signing/testing";
import forge from "node-forge";
import { ICP_OID_COMPANY_CNPJ, ICP_OID_PERSON_DATA } from "./certificate";

export interface IcpFixtureOptions {
  password: string;
  /** Issues an e-CNPJ of this company (14 characters). */
  cnpj?: string;
  /** Issues an e-CPF of this person (11 digits). Ignored when `cnpj` is set. */
  cpf?: string;
  /** Default: digitalSignature + nonRepudiation + keyEncipherment. */
  keyUsage?: {
    digitalSignature?: boolean;
    nonRepudiation?: boolean;
    keyEncipherment?: boolean;
  };
  /** Extended key usage; `null` omits the extension. Default: client authentication + e-mail protection. */
  extendedKeyUsage?: { clientAuth?: boolean; emailProtection?: boolean } | null;
  notBefore?: Date;
  notAfter?: Date;
  /** Leave the ICP-Brasil holder extension out (a certificate the API refuses). */
  withoutHolderExtension?: boolean;
}

export interface IcpFixtureCertificate {
  p12: Buffer;
  password: string;
  subjectCn: string;
  /** PEM of the end-entity certificate and of its private key. */
  certificatePem: string;
  privateKeyPem: string;
}

const DAY_MS = 86_400_000;
let nextSerial = 5000 + Math.floor(Math.random() * 1_000_000);
let leafKeys: forge.pki.rsa.KeyPair | undefined;

const { asn1 } = forge;

function otherName(oid: string, text: string): forge.asn1.Asn1 {
  return asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
    asn1.create(
      asn1.Class.UNIVERSAL,
      asn1.Type.OID,
      false,
      asn1.oidToDer(oid).getBytes(),
    ),
    asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
      asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, text),
    ]),
  ]);
}

/** A PKCS#12 holding an ICP-Brasil-shaped leaf issued by `ca`. */
export function makeIcpFixtureCertificate(
  ca: FixtureCa,
  options: IcpFixtureOptions,
): IcpFixtureCertificate {
  leafKeys ??= forge.pki.rsa.generateKeyPair(2048);
  const holderId = options.cnpj ?? options.cpf ?? "";
  const subjectCn = options.cnpj
    ? `LABORATORIO FIXTURE LTDA:${options.cnpj}`
    : `FULANO DE TAL:${holderId}`;

  const cert = forge.pki.createCertificate();
  cert.publicKey = leafKeys.publicKey;
  nextSerial += 1;
  cert.serialNumber = String(nextSerial);
  cert.validity.notBefore = options.notBefore ?? new Date(Date.now() - DAY_MS);
  cert.validity.notAfter =
    options.notAfter ?? new Date(Date.now() + 365 * DAY_MS);
  cert.setSubject([{ name: "commonName", value: subjectCn }]);
  cert.setIssuer(ca.cert.subject.attributes);

  const names: forge.asn1.Asn1[] = [];
  if (!options.withoutHolderExtension) {
    if (options.cnpj) {
      names.push(otherName(ICP_OID_COMPANY_CNPJ, options.cnpj));
    } else if (options.cpf) {
      // Birth date (ddmmaaaa) + CPF + PIS (11) + RG and its issuer, as DOC-ICP-04 lays them out.
      names.push(
        otherName(
          ICP_OID_PERSON_DATA,
          `01011980${options.cpf}00000000000000000000000000SSPSP`,
        ),
      );
    }
  }
  const extended =
    options.extendedKeyUsage === undefined
      ? { clientAuth: true, emailProtection: true }
      : options.extendedKeyUsage;
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    {
      name: "keyUsage",
      ...(options.keyUsage ?? {
        digitalSignature: true,
        nonRepudiation: true,
        keyEncipherment: true,
      }),
    },
    ...(extended === null ? [] : [{ name: "extKeyUsage", ...extended }]),
    ...(names.length === 0
      ? []
      : [
          {
            id: "2.5.29.17",
            value: asn1
              .toDer(
                asn1.create(
                  asn1.Class.UNIVERSAL,
                  asn1.Type.SEQUENCE,
                  true,
                  names,
                ),
              )
              .getBytes(),
          },
        ]),
  ]);
  cert.sign(ca.key, forge.md.sha256.create());

  const p12 = forge.pkcs12.toPkcs12Asn1(
    leafKeys.privateKey,
    [cert, ca.cert],
    options.password,
    { algorithm: "3des" },
  );
  return {
    p12: Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary"),
    password: options.password,
    subjectCn,
    certificatePem: forge.pki.certificateToPem(cert),
    privateKeyPem: forge.pki.privateKeyToPem(leafKeys.privateKey),
  };
}

export { validateAgainstXsd, type XsdValidation } from "./xsd.testing";

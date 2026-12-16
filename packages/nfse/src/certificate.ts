import { parsePkcs12 } from "@calibra-facil/signing";
import forge from "node-forge";

export type NfseCertificateKeyUsage = {
  digitalSignature: boolean;
  nonRepudiation: boolean;
  clientAuth: boolean;
};

export type NfseCertificateInspection = {
  keyUsage: NfseCertificateKeyUsage;
};

function flag(extension: unknown, name: string): boolean {
  return (
    typeof extension === "object" &&
    extension !== null &&
    Reflect.get(extension, name) === true
  );
}

function readKeyUsage(
  certificate: forge.pki.Certificate,
): NfseCertificateKeyUsage {
  const keyUsage: unknown = certificate.getExtension("keyUsage");
  const extended: unknown = certificate.getExtension("extKeyUsage");
  return {
    digitalSignature: flag(keyUsage, "digitalSignature"),
    nonRepudiation: flag(keyUsage, "nonRepudiation"),
    clientAuth:
      extended === null || extended === undefined
        ? true
        : flag(extended, "clientAuth"),
  };
}

export function inspectNfseCertificate(
  p12: Buffer,
  password: string,
): NfseCertificateInspection {
  const { certificate } = parsePkcs12(p12, password);
  return {
    keyUsage: readKeyUsage(certificate),
  };
}

export function keyUsageAllowsNfse(usage: NfseCertificateKeyUsage): boolean {
  return usage.digitalSignature && usage.nonRepudiation && usage.clientAuth;
}

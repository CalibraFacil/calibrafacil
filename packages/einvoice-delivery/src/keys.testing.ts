import forge from "node-forge";

const DAY_MS = 86_400_000;

let keys: forge.pki.rsa.KeyPair | undefined;

function keyPair(): forge.pki.rsa.KeyPair {
  keys ??= forge.pki.rsa.generateKeyPair(2048);
  return keys;
}

function derBase64(certificate: forge.pki.Certificate): string {
  return forge.util.encode64(
    forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
  );
}

function asciiHex(text: string): string {
  return Array.from(text, (char) =>
    char.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");
}

export type TestCertificate = {
  certificateBase64: string;
  privateKeyPem: string;
};

export function testEncryptionCertificate(): TestCertificate {
  const pair = keyPair();
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = pair.publicKey;
  certificate.serialNumber = "01";
  certificate.validity.notBefore = new Date(Date.now() - DAY_MS);
  certificate.validity.notAfter = new Date(Date.now() + 365 * DAY_MS);
  const subject = [{ name: "commonName", value: "Test KSeF public key" }];
  certificate.setSubject(subject);
  certificate.setIssuer(subject);
  certificate.sign(pair.privateKey, forge.md.sha256.create());
  return {
    certificateBase64: derBase64(certificate),
    privateKeyPem: forge.pki.privateKeyToPem(pair.privateKey),
  };
}

export type TestCsd = {
  certificateBase64: string;
  keyBase64: string;
  password: string;
  serialNumber: string;
  rfc: string;
  privateKeyPem: string;
};

export function testCsd(
  options: {
    rfc?: string;
    serialNumber?: string;
    notAfter?: Date;
    password?: string;
  } = {},
): TestCsd {
  const pair = keyPair();
  const rfc = options.rfc ?? "EKU9003173C9";
  const serialNumber = options.serialNumber ?? "30001000000500003416";
  const password = options.password ?? "12345678a";
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = pair.publicKey;
  certificate.serialNumber = asciiHex(serialNumber);
  certificate.validity.notBefore = new Date(Date.now() - DAY_MS);
  certificate.validity.notAfter =
    options.notAfter ?? new Date(Date.now() + 365 * DAY_MS);
  const subject = [
    { name: "commonName", value: "ESCUELA KEMPER URGATE SA DE CV" },
    { name: "organizationName", value: "ESCUELA KEMPER URGATE SA DE CV" },
    { type: "2.5.4.45", value: `${rfc} / VADA800927DJ3` },
  ];
  certificate.setSubject(subject);
  certificate.setIssuer([{ name: "commonName", value: "AC UAT" }]);
  certificate.setExtensions([
    { name: "basicConstraints", cA: false, critical: true },
    {
      name: "keyUsage",
      critical: true,
      digitalSignature: true,
      nonRepudiation: true,
    },
  ]);
  certificate.sign(pair.privateKey, forge.md.sha256.create());
  const encrypted = forge.pki.encryptPrivateKeyInfo(
    forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(pair.privateKey)),
    password,
    { algorithm: "3des" },
  );
  return {
    certificateBase64: derBase64(certificate),
    keyBase64: forge.util.encode64(forge.asn1.toDer(encrypted).getBytes()),
    password,
    serialNumber,
    rfc,
    privateKeyPem: forge.pki.privateKeyToPem(pair.privateKey),
  };
}

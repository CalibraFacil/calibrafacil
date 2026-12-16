import { SignPdf } from "@signpdf/signpdf";
import { P12Signer } from "@signpdf/signer-p12";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { PDFDocument } from "pdf-lib";
import forge from "node-forge";
import { createHash } from "crypto";

import type {
  SigningOptions,
  SigningResult,
  SignatureMetadata,
  CertificateInfo,
} from "./types.js";
import { SigningError } from "./types.js";
import { extractSubjectIdentifier } from "./subject-identifier.js";

export function parsePkcs12(
  p12Buffer: Buffer,
  password: string,
): CertificateInfo {
  try {
    const p12Asn1 = forge.asn1.fromDer(p12Buffer.toString("binary"));
    const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, password);

    const certBagOid = forge.pki.oids.certBag;
    if (typeof certBagOid !== "string") {
      throw new SigningError("Certificate bag OID not found", "INVALID_P12");
    }
    const certBags = p12.getBags({ bagType: certBagOid });
    const certBagList = certBags[certBagOid];
    if (!certBagList || certBagList.length === 0) {
      throw new SigningError(
        "No certificates found in PKCS#12 file",
        "INVALID_P12",
      );
    }

    const keyBagOid = forge.pki.oids.pkcs8ShroudedKeyBag;
    if (typeof keyBagOid !== "string") {
      throw new SigningError("Private key bag OID not found", "INVALID_P12");
    }
    const keyBags = p12.getBags({ bagType: keyBagOid });
    const keyBagList = keyBags[keyBagOid];
    if (!keyBagList || keyBagList.length === 0) {
      throw new SigningError(
        "No private key found in PKCS#12 file",
        "INVALID_P12",
      );
    }

    const firstCertBag = certBagList[0];
    const firstKeyBag = keyBagList[0];
    if (!firstCertBag?.cert || !firstKeyBag?.key) {
      throw new SigningError(
        "Certificate or key not found in PKCS#12 file",
        "INVALID_P12",
      );
    }
    const cert = firstCertBag.cert;
    const privateKey = firstKeyBag.key;

    const chain = certBagList
      .slice(1)
      .map((bag: { cert?: forge.pki.Certificate }) => bag.cert!)
      .filter(Boolean);

    const subjectCn = extractCn(cert.subject.attributes);
    const issuerCn = extractCn(cert.issuer.attributes);

    return {
      serialNumber: cert.serialNumber,
      issuerCn,
      subjectCn,
      subjectIdentifier: extractSubjectIdentifier(cert),
      validFrom: cert.validity.notBefore,
      validUntil: cert.validity.notAfter,
      certificate: cert,
      privateKey,
      chain,
    };
  } catch (error) {
    if (error instanceof SigningError) throw error;

    const errorMsg = error instanceof Error ? error.message : String(error);
    if (
      errorMsg.includes("Invalid password") ||
      errorMsg.includes("PKCS#12 MAC") ||
      errorMsg.includes("decryption")
    ) {
      throw new SigningError("Senha do certificado inválida", "WRONG_PASSWORD");
    }

    throw new SigningError(
      `Erro ao ler certificado PKCS#12: ${errorMsg}`,
      "INVALID_P12",
    );
  }
}

function extractCn(attributes: forge.pki.CertificateField[]): string {
  const cn = attributes.find((attr) => attr.shortName === "CN");
  return cn ? String(cn.value) : "Unknown";
}

export function validateCertificateValidity(certInfo: CertificateInfo): void {
  const now = new Date();

  if (now < certInfo.validFrom) {
    throw new SigningError(
      `Certificado ainda não é válido. Válido a partir de: ${certInfo.validFrom.toISOString()}`,
      "CERTIFICATE_NOT_YET_VALID",
    );
  }

  if (now > certInfo.validUntil) {
    throw new SigningError(
      `Certificado expirado em: ${certInfo.validUntil.toISOString()}`,
      "CERTIFICATE_EXPIRED",
    );
  }
}

function calculateSha256(buffer: Uint8Array | Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export async function signPdf(
  pdfBuffer: Uint8Array | Buffer,
  options: SigningOptions,
): Promise<SigningResult> {
  const certInfo = parsePkcs12(options.p12Buffer, options.password);
  validateCertificateValidity(certInfo);

  const pdfDoc = await PDFDocument.load(pdfBuffer);

  pdflibAddPlaceholder({
    pdfDoc,
    reason: options.reason || "Certificado de Calibracao",
    location: options.location || "Brasil",
    contactInfo: options.contactInfo || "",
    name: certInfo.subjectCn,
    signatureLength: 8192,
  });

  const pdfWithPlaceholder = await pdfDoc.save();

  const signer = new P12Signer(options.p12Buffer, {
    passphrase: options.password,
  });

  const signPdfInstance = new SignPdf();
  const signedPdfBuffer = await signPdfInstance.sign(
    Buffer.from(pdfWithPlaceholder),
    signer,
  );

  const pdfHash = calculateSha256(signedPdfBuffer);

  const metadata: SignatureMetadata = {
    signedAt: new Date().toISOString(),
    signerCertificateSerial: certInfo.serialNumber,
    signerName: certInfo.subjectCn,
    subjectIdentifier: certInfo.subjectIdentifier,
    pdfHash,
    ltvEnabled: options.enableLtv ?? false,
  };

  return {
    signedPdf: new Uint8Array(signedPdfBuffer),
    metadata,
  };
}

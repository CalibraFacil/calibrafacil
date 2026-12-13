/** @jsxImportSource react */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AccreditationSealSvg } from "@calibra-facil/accreditation-seal";

import { CalibrationCertificateHtml } from "./CalibrationCertificateHtml.js";
import {
  certificateHeaderHtml,
  certificateHeaderHtmlFor,
} from "./certificate-styles.js";
import { massCertificateFixture } from "./fixtures.js";
import type { CalibrationCertificateData } from "./types.js";

/**
 * Byte pins of what a Cgcre/RBC laboratory prints. The certificate is a
 * regulated document already in customers' hands: the Cgcre seal (NIE-Cgcre-009
 * rev. 27), the running header and the whole certificate markup must not move
 * by one byte when the accreditation model grows (discussion #416 added the
 * accrediting body; only a non-Cgcre body prints differently).
 *
 * The hashes were taken from the tree BEFORE the accrediting body existed
 * (origin/main b858547f2), with
 * `renderToString` (what the worker renders with: `useId` values included). If
 * one of these fails, a Cgcre certificate changed: fix the code, never the hash.
 * The semantic assertions live in CalibrationCertificateHtml.spec.tsx.
 */

/** SHA-256 of the UTF-8 bytes, as hex (Web Crypto: this package has no Node types). */
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function certificate(data: CalibrationCertificateData): string {
  return renderToString(<CalibrationCertificateHtml data={data} />);
}

function seal(accreditationNumber: string | null): string {
  return renderToString(
    <AccreditationSealSvg accreditationNumber={accreditationNumber} />,
  );
}

const GOLDEN = {
  seal9999: "7c3c5237c70e686de1b5e2f93a1a0a7540163d34da7cc9e3d3db7c3399d336ba",
  sealLegacyStoredRbc0123:
    "f39062505e5bcc124b5c0249b324db4e754200b19f434785c635e3be8a471044",
  sealNoNumber:
    "51091d82f42533667d67fbab6898497eb7001d29b13ad64cd906fca766a5ace6",
  certificateAccredited:
    "4b0804bed29868c119604ed34bcaa797fcddd7bc9406d5e389220cd5aaea0372",
  certificateNotAccredited:
    "2e4cef77d7436e8de6744f6a844e89deccbc08d81bf5881dd83d282c6a6e0b8a",
  certificateNoNumber:
    "2e4cef77d7436e8de6744f6a844e89deccbc08d81bf5881dd83d282c6a6e0b8a",
  headerAccredited:
    "5016cff2cb584a49431f57f02d511b0d638fb24d834b34904c408eb23af0e4e5",
  headerNotAccredited:
    "f6a99c2fa24a69d9c5497a538c04aa1915cc65a03d9e3fee2aec211eb99b3efe",
};

describe("Cgcre output is byte-identical (golden)", async () => {
  it("prints the seal artwork", async () => {
    expect(await sha256(seal("9999"))).toBe(GOLDEN.seal9999);
    // A number stored before digits-only normalization still prints "CAL 0123".
    expect(await sha256(seal("RBC 0123"))).toBe(GOLDEN.sealLegacyStoredRbc0123);
    expect(await sha256(seal(null))).toBe(GOLDEN.sealNoNumber);
  });

  it("prints the accredited certificate", async () => {
    expect(await sha256(certificate(massCertificateFixture()))).toBe(
      GOLDEN.certificateAccredited,
    );
  });

  it("prints the certificate issued without the seal", async () => {
    const data = massCertificateFixture();
    data.accredited = false;
    expect(await sha256(certificate(data))).toBe(
      GOLDEN.certificateNotAccredited,
    );
  });

  it("prints the certificate of a lab without a number", async () => {
    const data = massCertificateFixture();
    data.lab.accreditationNumber = null;
    expect(await sha256(certificate(data))).toBe(GOLDEN.certificateNoNumber);
  });

  it("prints the running header", async () => {
    expect(
      await sha256(
        certificateHeaderHtml({
          certificateNumber: "CAL-2026-9001",
          accreditationNumberText: "CAL 9999",
        }),
      ),
    ).toBe(GOLDEN.headerAccredited);
    expect(
      await sha256(
        certificateHeaderHtml({
          certificateNumber: "CAL-2026-9001",
          accreditationNumberText: null,
        }),
      ),
    ).toBe(GOLDEN.headerNotAccredited);
  });
});

// Migration 0147 marks every accredited laboratory "cgcre" and leaves its
// number and free-text body as they were (here a legacy "Cgcre/Inmetro").
function cgcreLab(): CalibrationCertificateData {
  const data = massCertificateFixture();
  data.lab.accreditationBodyCode = "cgcre";
  data.lab.accreditationBody = "Cgcre/Inmetro";
  return data;
}

describe("a laboratory marked Cgcre prints what it printed before the body existed", async () => {
  it("the same certificate, sealed or not", async () => {
    expect(await sha256(certificate(cgcreLab()))).toBe(
      GOLDEN.certificateAccredited,
    );
    const withheld = cgcreLab();
    withheld.accredited = false;
    expect(await sha256(certificate(withheld))).toBe(
      GOLDEN.certificateNotAccredited,
    );
  });

  it("the same running header", async () => {
    expect(await sha256(certificateHeaderHtmlFor(cgcreLab()))).toBe(
      GOLDEN.headerAccredited,
    );
    expect(
      await sha256(certificateHeaderHtmlFor(massCertificateFixture())),
    ).toBe(GOLDEN.headerAccredited);
    const withheld = cgcreLab();
    withheld.accredited = false;
    expect(await sha256(certificateHeaderHtmlFor(withheld))).toBe(
      GOLDEN.headerNotAccredited,
    );
  });

  it("a laboratory that never chose a body keeps its sentences too", async () => {
    // Not marked by the migration (it declared no accreditation): it cannot
    // be sealed, and its "not covered" sentence is the one it printed.
    const data = massCertificateFixture();
    data.lab.accreditationBodyCode = null;
    data.accredited = false;
    expect(await sha256(certificate(data))).toBe(
      GOLDEN.certificateNotAccredited,
    );
  });
});

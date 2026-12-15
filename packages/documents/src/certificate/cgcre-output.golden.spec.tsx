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
    "91618d24aea6e3a1139516edec52c1bcdbff039d1fd224f5be1ccd35c348a17e",
  certificateNotAccredited:
    "6f91920b04d9b85966c2c47c9edd85a2f98bf5309041696a6ce2c786145c29a9",
  certificateNoNumber:
    "6f91920b04d9b85966c2c47c9edd85a2f98bf5309041696a6ce2c786145c29a9",
  headerAccredited:
    "5016cff2cb584a49431f57f02d511b0d638fb24d834b34904c408eb23af0e4e5",
  headerNotAccredited:
    "f6a99c2fa24a69d9c5497a538c04aa1915cc65a03d9e3fee2aec211eb99b3efe",
};

describe("Cgcre output is byte-identical (golden)", async () => {
  it("prints the seal artwork", async () => {
    expect(await sha256(seal("9999"))).toBe(GOLDEN.seal9999);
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
    const data = massCertificateFixture();
    data.lab.accreditationBodyCode = null;
    data.accredited = false;
    expect(await sha256(certificate(data))).toBe(
      GOLDEN.certificateNotAccredited,
    );
  });
});

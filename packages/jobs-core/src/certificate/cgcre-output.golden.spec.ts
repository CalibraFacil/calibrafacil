import { createHash } from "node:crypto";
import {
  buildCertificateInput,
  certificateContentRulesFor,
  certificateInputSha256,
  isCertificateInput,
  type CertificateInput,
  type CertificateJobData,
} from "@calibra-facil/certificate-data";
import {
  CalibrationCertificateHtml,
  certificateHeaderHtmlFor,
} from "@calibra-facil/documents";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildCertificateLayoutData } from "./layout-data";

/**
 * End-to-end byte pins of a Cgcre/RBC certificate: the frozen input → the
 * layout → the HTML the worker sends to Gotenberg, plus its running header.
 *
 * The hashes were taken from the tree BEFORE the accrediting body was modelled
 * (discussion #416). An input frozen then has no body field; it must keep
 * hashing and printing exactly as it did. If one of these fails, an issued
 * Cgcre certificate would re-render differently: fix the code, never the hash.
 */

const VERIFICATION_URL = "https://verify.example.com/v/tok-golden";
const QR = "data:image/png;base64,R09MREVO";

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function goldenJob(
  lab: Partial<CertificateJobData["lab"]> = {},
): CertificateJobData {
  return {
    jobId: "CAL-2026-9001",
    verificationToken: "tok-golden",
    organizationId: "org-1",
    unitId: 1,
    performedAt: new Date("2026-06-25T12:00:00Z"),
    approvedAt: new Date("2026-06-26T12:00:00Z"),
    approverName: "Ana Aprovadora",
    lab: {
      name: "Laboratório Teste",
      cnpj: "11.111.111/0001-11",
      street: "Rua da Matriz",
      number: "1",
      city: "Canoas",
      state: "RS",
      accreditationNumber: "9999",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      technicalManagerTitle: "Gerente Técnico",
      ...lab,
    },
    customer: { name: "Cliente Teste", address: null },
    asset: {
      name: "Balança",
      serialNumber: "SN-1",
      tag: "TAG-1",
      model: null,
      manufacturer: null,
    },
    methodSnapshot: {
      methodId: 6,
      methodName: "Massa",
      methodVersion: 1,
      accreditedScope: true,
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          columns: [
            {
              key: "carga_nominal",
              label: "Carga nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
      formulas: [
        {
          outputKey: "erro",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "u",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
          },
        },
        {
          outputKey: "k",
          expression: "2",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "coverage_factor", group: "uncertainty_budget" },
        },
      ],
    },
    standardsSnapshot: [
      {
        id: 1,
        name: "Massa padrão",
        certificateNumber: "CAL-0123-2026",
        calibratedBy: "Laboratório RBC",
        calibrationProvider: {
          accreditationNumber: "CAL 0123",
          mraRecognized: true,
        },
        calibrationDate: "2026-01-01T00:00:00.000Z",
        nextCalibrationDate: "2027-01-01T00:00:00.000Z",
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ],
    data: { pontos: [{ carga_nominal: "500" }, { carga_nominal: "1000" }] },
    results: { erro: ["-0.4", "-1.4"], u: ["0.31", "0.42"], k: ["2", "2"] },
  };
}

/** Freezes the way approval does, with a fixed URL, and reads it back as the worker does. */
function freeze(job: CertificateJobData): CertificateInput {
  const built = buildCertificateInput(job, { status: "PASS", findings: [] });
  const reread: unknown = JSON.parse(
    JSON.stringify({ ...built, verificationUrl: VERIFICATION_URL }),
  );
  if (!isCertificateInput(reread)) throw new Error("unexpected shape");
  return reread;
}

/** What the worker renders from a frozen input (certificate-render.ts). */
function render(
  input: CertificateInput,
  options: { firstIssuance: boolean },
): { html: string; header: string } {
  const layout = buildCertificateLayoutData(input.job, {
    contentRules: certificateContentRulesFor(input.layout.version),
    firstIssuance: options.firstIssuance,
    qrCodeDataUrl: QR,
    accredited: input.seal.accredited,
    verificationUrl: input.verificationUrl,
  });
  if (!layout.ok) throw new Error(layout.reasons.join("; "));
  return {
    html: renderToString(
      React.createElement(CalibrationCertificateHtml, { data: layout.data }),
    ),
    header: certificateHeaderHtmlFor(layout.data),
  };
}

const GOLDEN = {
  inputSha256:
    "ebd20268274ac33c539e59bd83ad1a5374a93afa297c85079d2063bdfc1cda9a",
  accreditedHtml:
    "1c1e4a5dbb5a9098f934f57eb0f0bfa67df3a61f9cef93dd18bf0a8a261485ab",
  accreditedHeader:
    "5016cff2cb584a49431f57f02d511b0d638fb24d834b34904c408eb23af0e4e5",
  reRenderHtml:
    "1c1e4a5dbb5a9098f934f57eb0f0bfa67df3a61f9cef93dd18bf0a8a261485ab",
  withheldHtml:
    "a3e3ae9e125143ed7eeea5c69df3cd8bf25c57941132970f55d49aaa022570b4",
  withheldHeader:
    "f6a99c2fa24a69d9c5497a538c04aa1915cc65a03d9e3fee2aec211eb99b3efe",
};

describe("a Cgcre certificate renders byte-identically (golden)", () => {
  it("freezes the same input", () => {
    expect(certificateInputSha256(freeze(goldenJob()))).toBe(
      GOLDEN.inputSha256,
    );
  });

  it("prints the sealed certificate and its header", () => {
    const { html, header } = render(freeze(goldenJob()), {
      firstIssuance: true,
    });
    expect(sha256(html)).toBe(GOLDEN.accreditedHtml);
    expect(sha256(header)).toBe(GOLDEN.accreditedHeader);
  });

  it("re-renders an issued certificate", () => {
    const { html } = render(freeze(goldenJob()), { firstIssuance: false });
    expect(sha256(html)).toBe(GOLDEN.reRenderHtml);
  });

  it("prints a certificate issued without the seal", () => {
    const { html, header } = render(
      freeze(goldenJob({ accreditationActive: false })),
      { firstIssuance: true },
    );
    expect(sha256(html)).toBe(GOLDEN.withheldHtml);
    expect(sha256(header)).toBe(GOLDEN.withheldHeader);
  });
});

describe("a laboratory marked Cgcre by migration 0147 prints the same certificate", () => {
  const cgcre = { accreditationBodyCode: "cgcre" } as const;

  it("the input it freezes now names the body, and only that changed", () => {
    const before = freeze(goldenJob());
    const now = freeze(goldenJob(cgcre));
    expect(now.job.lab.accreditationBodyCode).toBe("cgcre");
    expect(now.seal).toEqual(before.seal);
    const { accreditationBodyCode, ...rest } = now.job.lab;
    void accreditationBodyCode;
    expect(rest).toEqual(before.job.lab);
  });

  it("the same bytes, sealed, re-rendered or withheld", () => {
    const sealed = render(freeze(goldenJob(cgcre)), { firstIssuance: true });
    expect(sha256(sealed.html)).toBe(GOLDEN.accreditedHtml);
    expect(sha256(sealed.header)).toBe(GOLDEN.accreditedHeader);

    const again = render(freeze(goldenJob(cgcre)), { firstIssuance: false });
    expect(sha256(again.html)).toBe(GOLDEN.reRenderHtml);

    const withheld = render(
      freeze(goldenJob({ ...cgcre, accreditationActive: false })),
      { firstIssuance: true },
    );
    expect(sha256(withheld.html)).toBe(GOLDEN.withheldHtml);
    expect(sha256(withheld.header)).toBe(GOLDEN.withheldHeader);
  });
});

describe("an A2LA laboratory (discussion #416)", () => {
  const a2la = {
    accreditationBodyCode: "a2la",
    accreditationBody: null,
    accreditationNumber: "7486.01",
  } as const;

  it("is sealed by the same rule and prints its number as stored", () => {
    const input = freeze(goldenJob(a2la));
    expect(input.seal.accredited).toBe(true);
    expect(input.job.lab.accreditationNumber).toBe("7486.01");

    const { html, header } = render(input, { firstIssuance: true });
    expect(html).toContain("7486.01");
    expect(html).not.toContain("748601");
    expect(html).not.toContain("ABNT NBR");
    expect(html).not.toContain('masthead__seal"');
    expect(html).toContain('data-accreditation-mark="text"');
    expect(header).toContain(
      "acreditado de acordo com a ISO/IEC 17025 pelo organismo de acreditação A2LA, sob o número 7486.01",
    );
  });

  it("a laboratory that has not chosen its body is not sealed", () => {
    const input = freeze(goldenJob({ ...a2la, accreditationBodyCode: null }));
    expect(input.seal).toMatchObject({
      accredited: false,
      withheldReason: "lab_accreditation_incomplete",
    });
  });
});

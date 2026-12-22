import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  buildCertificateInput,
  certificateAccreditationRulesFor,
  certificateMarkRulesFor,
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

import { buildCheckedLayoutData } from "./checked-layout-fixture";
import { recordedExecution } from "./recorded-execution-fixture";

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
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          tableRole: "calibration_points",
          pointColumn: "carga_nominal",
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
        {
          outputKey: "veff",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
          },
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
    results: {
      erro: ["-0.4", "-1.4"],
      u: ["0.31", "0.42"],
      k: ["2", "2"],
      veff: ["Infinity", "Infinity"],
      ...recordedExecution(),
    },
  };
}

function asLayout130(input: CertificateInput): CertificateInput {
  return { ...input, layout: { ...input.layout, version: "1.3.0" } };
}

function asLayout120(input: CertificateInput): CertificateInput {
  const { verdict, outsidePointsMarked, ...seal } = input.seal;
  void verdict;
  void outsidePointsMarked;
  return { ...input, layout: { ...input.layout, version: "1.2.0" }, seal };
}

function freeze(job: CertificateJobData): CertificateInput {
  const built = buildCertificateInput(job, { status: "PASS", findings: [] });
  const reread: unknown = JSON.parse(
    JSON.stringify({ ...built, verificationUrl: VERIFICATION_URL }),
  );
  if (!isCertificateInput(reread)) throw new Error("unexpected shape");
  return reread;
}

function render(
  input: CertificateInput,
  options: { firstIssuance: boolean },
): { html: string; header: string } {
  const layout = buildCheckedLayoutData(input.job, {
    contentRules: certificateContentRulesFor(input.layout.version),
    accreditationRules: certificateAccreditationRulesFor(input.layout.version),
    markRules: certificateMarkRulesFor(input.layout.version),
    firstIssuance: options.firstIssuance,
    qrCodeDataUrl: QR,
    accredited: input.seal.accredited,
    seal: input.seal,
    verificationUrl: input.verificationUrl,
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return {
    html: renderToString(
      React.createElement(CalibrationCertificateHtml, { data: layout.data }),
    ),
    header: certificateHeaderHtmlFor(layout.data),
  };
}

const GOLDEN = {
  inputSha256Layout110:
    "fe8091d1b7736226023a6c0bf4547fb28818229e148f5642b54b5c892f2fc959",
  inputSha256Layout120:
    "751c4a4c64e3b0d7fa2e5ec144a2fb16f861ffccd242d64c551ea39798a813bd",
  inputSha256Layout130:
    "6b73c8ad089731ddc3fa026a1b64f2790892aca830b9b656eb0f66ddb0d5a999",
  inputSha256Layout140:
    "710989544405a17fe251b424f3c735e46958d61a702ec45c1e2a6ca3238c3f8b",
  inputSha256Layout150:
    "682378b58357033f4b94b80fba2e6c348a7df47a9cd2e80fa14a41328479e287",
  inputSha256Layout160:
    "c23c771177223ae75f95ceecda1b1852dd0efba7ff3107c53710f55945500c2a",
  inputSha256:
    "33d922e94c8398b42b97d5956dce53803612633000c82a6c137a12f99846f43d",
  accreditedHtml:
    "6002194cc61b6f253d2c2048415e3ad022ad76af4722e3ca57e98431b45dc4aa",
  accreditedHeader:
    "5016cff2cb584a49431f57f02d511b0d638fb24d834b34904c408eb23af0e4e5",
  reRenderHtml:
    "6002194cc61b6f253d2c2048415e3ad022ad76af4722e3ca57e98431b45dc4aa",
  withheldHtmlLayout120:
    "2e3059973cf6bed7ec555c958b1abfa40459e0002f91fddc27cdba07fddd845c",
  withheldHtml:
    "cc6e6b626880525f96dfc085d1ca92bfb8955baacb589fcf66b833e1889b5eb1",
  withheldHeader:
    "f6a99c2fa24a69d9c5497a538c04aa1915cc65a03d9e3fee2aec211eb99b3efe",
};

describe("a Cgcre certificate renders byte-identically (golden)", () => {
  it("freezes the same input", () => {
    expect(certificateInputSha256(freeze(goldenJob()))).toBe(
      GOLDEN.inputSha256,
    );
  });

  it("layout 1.7.0 freezes the input of 1.6.0 for a pt-BR certificate, but for its version", () => {
    const input = freeze(goldenJob());
    expect(
      certificateInputSha256({
        ...input,
        layout: { ...input.layout, version: "1.6.0" },
      }),
    ).toBe(GOLDEN.inputSha256Layout160);
  });

  it("layout 1.6.0 freezes the input of 1.5.0 for a pt-BR certificate, but for its version", () => {
    const input = freeze(goldenJob());
    expect(
      certificateInputSha256({
        ...input,
        layout: { ...input.layout, version: "1.5.0" },
      }),
    ).toBe(GOLDEN.inputSha256Layout150);
  });

  it("layout 1.5.0 freezes the input of 1.4.0 for a pt-BR certificate, but for its version", () => {
    const input = freeze(goldenJob());
    expect(
      certificateInputSha256({
        ...input,
        layout: { ...input.layout, version: "1.4.0" },
      }),
    ).toBe(GOLDEN.inputSha256Layout140);
  });

  it("layout 1.4.0 and later freeze the input of 1.3.0 for a Brazilian lab with no accreditation rows, but for its version and the A4 sheet", () => {
    const input = freeze(goldenJob());
    expect(input.layout.version).toBe("1.7.0");
    const { paper, ...rest } = asLayout130(input);
    expect(paper).toBeUndefined();
    expect(certificateInputSha256(rest)).toBe(GOLDEN.inputSha256Layout130);
  });

  it("layout 1.3.0 and later add only the scope verdict to the input frozen under 1.2.0, which adds only its version to 1.1.0", () => {
    const input = freeze(goldenJob());
    expect(input.layout.version).toBe("1.7.0");
    expect(input.seal.verdict).toBe("inside");
    expect(input.seal.outsidePointsMarked).toBe(false);
    const layout120 = asLayout120(input);
    expect(certificateInputSha256(layout120)).toBe(GOLDEN.inputSha256Layout120);
    expect(
      certificateInputSha256({
        ...layout120,
        layout: { ...layout120.layout, version: "1.1.0" },
      }),
    ).toBe(GOLDEN.inputSha256Layout110);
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

  it("an input frozen under 1.2.0 without the seal re-renders the bytes it was issued with", () => {
    const { html, header } = render(
      asLayout120(freeze(goldenJob({ accreditationActive: false }))),
      { firstIssuance: true },
    );
    expect(sha256(html)).toBe(GOLDEN.withheldHtmlLayout120);
    expect(html).toContain(
      "Os resultados deste certificado não estão cobertos pela acreditação Cgcre/Inmetro.",
    );
    expect(sha256(header)).toBe(GOLDEN.withheldHeader);
  });

  it("from 1.3.0 a laboratory without accreditation makes no claim about accreditation", () => {
    const { html } = render(freeze(goldenJob({ accreditationActive: false })), {
      firstIssuance: true,
    });
    expect(html).not.toContain("acreditação Cgcre");
    expect(html).not.toContain("escopo da acreditação");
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

describe("an input frozen before the signatory's expiry became a calendar day", () => {
  const bytes = readFileSync(
    new URL("./signatory-frozen-input.golden.json", import.meta.url),
    "utf8",
  );
  const stored: unknown = JSON.parse(bytes);
  if (!isCertificateInput(stored)) throw new Error("unexpected shape");

  it("is the stored input, unchanged", () => {
    expect(sha256(bytes)).toBe(
      "209dc80abf21b3bb622ce8130f00c1d3baa742f616a844cc6c74814e70c5389e",
    );
    expect(certificateInputSha256(stored)).toBe(
      "b7a2be0adfd948ceebbc455bd94de2450233fcf9fd8567d718100d16b9d2da0d",
    );
    expect(stored.job.signatory?.title).toBe("Signatária Autorizada — Massa");
  });

  it("renders the same bytes, sealed and re-rendered", () => {
    const sealed = render(stored, { firstIssuance: true });
    expect(sha256(sealed.html)).toBe(
      "4f0d4966a967becc9d742515e79abdf00b36c245ecb40e34a0194daedf06be9a",
    );
    expect(sha256(sealed.header)).toBe(GOLDEN.accreditedHeader);
    const again = render(stored, { firstIssuance: false });
    expect(sha256(again.html)).toBe(
      "4f0d4966a967becc9d742515e79abdf00b36c245ecb40e34a0194daedf06be9a",
    );
  });

  it("is what approving the same job freezes today, but for the layout version", () => {
    const today = freeze({ ...goldenJob(), signatory: stored.job.signatory });
    expect(stored.layout.version).toBe("1.1.0");
    expect(today.layout.version).toBe("1.7.0");
    const layout120 = asLayout120(today);
    expect(
      certificateInputSha256({
        ...layout120,
        layout: { ...layout120.layout, version: stored.layout.version },
      }),
    ).toBe(certificateInputSha256(stored));
  });
});

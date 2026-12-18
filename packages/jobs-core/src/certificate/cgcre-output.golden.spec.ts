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
    "edd576ae6de798591f103382f1793e49234133175a30e24d5566f6626b540988",
  inputSha256Layout120:
    "e520bcc1158234fbcf0f8817a2080af788b6b7525609dbd647c7ec3981061d98",
  inputSha256Layout130:
    "71d6dac720b867a26b7b60a02a8421244300b8946ed2aa3621ec1170a8aad704",
  inputSha256Layout140:
    "89791ceebc293a528abfc47cac6f506148a7345e841d528f0ad92d4898b8cfaa",
  inputSha256Layout150:
    "2b11c50ef40d26f146e9c98ea12b35e52d1b1eb5e456fb7dd971b0d8d3819d83",
  inputSha256Layout160:
    "e5ddd83b86b18ed16835af2ac4b12c0a4ea675be5ff92e1b6986ae59ff22e4be",
  inputSha256:
    "619be698d2767d417c009848c3c4518a529944e0a5c8955c3781a293b074773b",
  accreditedHtml:
    "8ecbca298d3dd4e2234495cdfbebdd22d98e7c13e717a53b672fa44d3a6bc4f9",
  accreditedHeader:
    "5016cff2cb584a49431f57f02d511b0d638fb24d834b34904c408eb23af0e4e5",
  reRenderHtml:
    "8ecbca298d3dd4e2234495cdfbebdd22d98e7c13e717a53b672fa44d3a6bc4f9",
  withheldHtmlLayout120:
    "f2c5df649a6d685e8a0977645b53c1c7e1e0e7c2dde3eb26f9fc37b530ecbfc3",
  withheldHtml:
    "0477d13e9127efea09e57672c04a51d77bfbe787cfbbcc0a10bb08d607537b81",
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
      "f437101a14322564e71ee90dc2caaf679b86c1de46db1afbcf219ca912bf2f9a",
    );
    expect(certificateInputSha256(stored)).toBe(
      "997e48ce528d8cc96b9645ebaefb6f857b57aacdab620e2afe7a6d30aa76439a",
    );
    expect(stored.job.signatory?.title).toBe("Signatária Autorizada — Massa");
  });

  it("renders the same bytes, sealed and re-rendered", () => {
    const sealed = render(stored, { firstIssuance: true });
    expect(sha256(sealed.html)).toBe(
      "feaa5708d070ac888878e21cea9fe8b4f8705fa00c19c5e8127bd787b17ca327",
    );
    expect(sha256(sealed.header)).toBe(GOLDEN.accreditedHeader);
    const again = render(stored, { firstIssuance: false });
    expect(sha256(again.html)).toBe(
      "feaa5708d070ac888878e21cea9fe8b4f8705fa00c19c5e8127bd787b17ca327",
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


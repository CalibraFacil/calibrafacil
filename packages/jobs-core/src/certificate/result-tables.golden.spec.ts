import type {
  CertificateJobData,
  MethodFormula,
} from "@calibra-facil/certificate-data";
import { CalibrationCertificateHtml } from "@calibra-facil/documents";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildCheckedLayoutData, checkedJob } from "./checked-layout-fixture";
import { buildCertificateLayoutData } from "./layout-data";
import { recordedExecution } from "./recorded-execution-fixture";

const QR = "data:image/png;base64,R09MREVO";

function row(
  outputKey: string,
  tableKey: string,
  role: NonNullable<MethodFormula["reporting"]>["role"],
  unit?: string,
): MethodFormula {
  return {
    outputKey,
    expression: "x",
    ...(unit ? { unit } : {}),
    scope: { kind: "table_row", tableKey },
    reporting: { role, includeInCertificate: true },
  };
}

function twoTablesJob(
  overrides: Partial<CertificateJobData> = {},
): CertificateJobData {
  return {
    jobId: "CAL-2026-9101",
    verificationToken: "tok-tables",
    organizationId: "org-1",
    unitId: 1,
    performedAt: new Date("2026-06-25T12:00:00Z"),
    approvedAt: new Date("2026-06-26T12:00:00Z"),
    approverName: "Ana Aprovadora",
    lab: {
      name: "Laboratório Teste",
      city: "Canoas",
      state: "RS",
      accreditationNumber: null,
      accreditationActive: false,
      technicalManagerTitle: null,
    },
    customer: { name: "Cliente Teste", address: null },
    asset: {
      name: "Multímetro",
      serialNumber: "SN-9",
      tag: "TAG-9",
      model: null,
      manufacturer: null,
    },
    methodSnapshot: {
      methodId: 9,
      methodName: "Multímetro — tensão e corrente",
      methodVersion: 1,
      dataFields: [
        {
          key: "tensao",
          label: "Tensão contínua",
          type: "table",
          pointColumn: "nominal_v",
          columns: [
            {
              key: "nominal_v",
              label: "Nominal",
              type: "number",
              unit: "V",
              quantityKind: "reference",
            },
          ],
        },
        {
          key: "corrente",
          label: "Corrente contínua",
          type: "table",
          pointColumn: "nominal_a",
          columns: [
            {
              key: "nominal_a",
              label: "Nominal",
              type: "number",
              unit: "mA",
              quantityKind: "reference",
            },
          ],
        },
      ],
      formulas: [
        row("erro_v", "tensao", "primary_result", "V"),
        row("uc_v", "tensao", "combined_standard_uncertainty", "V"),
        row("k_v", "tensao", "coverage_factor"),
        row("veff_v", "tensao", "effective_degrees_of_freedom"),
        row("U_v", "tensao", "expanded_uncertainty", "V"),
        row("erro_a", "corrente", "primary_result", "mA"),
        row("uc_a", "corrente", "combined_standard_uncertainty", "mA"),
        row("k_a", "corrente", "coverage_factor"),
        row("veff_a", "corrente", "effective_degrees_of_freedom"),
        row("U_a", "corrente", "expanded_uncertainty", "mA"),
      ],
    },
    standardsSnapshot: null,
    data: {
      tensao: [{ nominal_v: "1" }, { nominal_v: "10" }],
      corrente: [{ nominal_a: "10" }],
    },
    results: {
      erro_v: ["0.00012", "-0.0011"],
      uc_v: ["0.00005", "0.0004"],
      k_v: ["2", "2"],
      veff_v: ["Infinity", "Infinity"],
      U_v: ["0.0001", "0.0008"],
      erro_a: ["0.012"],
      uc_a: ["0.004"],
      k_a: ["2.366419499743067783254442152733751"],
      veff_a: ["8"],
      U_a: ["0.009465677998972271133017768610935004"],
      ...recordedExecution({ coverageProbability: "0.9545" }),
    },
    ...overrides,
  };
}

function render(job: CertificateJobData) {
  const layout = buildCheckedLayoutData(job, {
    contentRules: "current",
    qrCodeDataUrl: QR,
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return {
    data: layout.data,
    html: renderToString(
      React.createElement(CalibrationCertificateHtml, { data: layout.data }),
    ),
  };
}

describe("a method that declares results in two tables prints both", () => {
  it("titles each table by its label and labels its points in its own unit", () => {
    const { data } = render(twoTablesJob());
    expect(data.resultTables.map((table) => table.title)).toEqual([
      "Tensão contínua",
      "Corrente contínua",
    ]);
    expect(data.resultTables.map((table) => table.unit)).toEqual(["V", "mA"]);
    expect(
      data.resultTables.map((table) => table.rows.map((point) => point.point)),
    ).toEqual([["1,00000 V", "10,00000 V"], ["10,0000 mA"]]);
    expect(
      data.resultTables.map((table) =>
        table.rows.map((point) => point.coverageFactor),
      ),
    ).toEqual([["2,00", "2,00"], ["2,37"]]);
  });

  it("states the coverage once per table where k and ν differ, never merged", () => {
    const { data } = render(twoTablesJob());
    expect(data.uncertaintyStatements).toEqual([
      expect.stringMatching(
        /^Tensão contínua: .*k = 2,00, o qual para uma distribuição normal, com ν\(eff\) = ∞ graus.*aproximadamente 95 %\.$/,
      ),
      expect.stringMatching(
        /^Corrente contínua: .*k = 2,37, o qual para uma distribuição t com ν\(eff\) = 8 graus.*aproximadamente 95 %\.$/,
      ),
    ]);
  });

  it("states it once where every table states the same", () => {
    const job = twoTablesJob();
    const { data } = render({
      ...job,
      results: {
        ...job.results,
        k_a: ["2"],
        veff_a: ["Infinity"],
        U_a: ["0.008"],
      },
    });
    expect(data.uncertaintyStatements).toBeUndefined();
    expect(data.uncertaintyStatement).toContain(
      "k = 2,00, o qual para uma distribuição normal, com ν(eff) = ∞",
    );
  });

  it("prints the same certificate (golden)", async () => {
    await expect(render(twoTablesJob()).html).toMatchFileSnapshot(
      "./__golden__/pt-BR/two-results-tables.html",
    );
  });
});

describe("a certificate is only printed from checked numbers", () => {
  it("refuses an input frozen without its checked coverage", () => {
    const layout = buildCertificateLayoutData(twoTablesJob());
    expect(layout).toEqual({
      ok: false,
      reasons: [{ gap: "coverage_unchecked" }],
    });
  });

  it("refuses an input whose checked coverage does not cover its rows", () => {
    const checked = checkedJob(twoTablesJob());
    const layout = buildCertificateLayoutData({
      ...checked,
      statedCoverage: {
        tables: (checked.statedCoverage?.tables ?? []).map((table) => ({
          ...table,
          rows: table.rows.slice(1),
        })),
      },
    });
    expect(layout.ok).toBe(false);
  });

  it("prints k and ν from the checked coverage, not from a recomputation of the results", () => {
    const checked = checkedJob(twoTablesJob());
    const tables = checked.statedCoverage?.tables ?? [];
    const layout = buildCertificateLayoutData({
      ...checked,
      statedCoverage: {
        tables: tables.map((table) =>
          table.tableKey === "corrente"
            ? {
                ...table,
                rows: [
                  { coverageFactor: "2.37", effectiveDegreesOfFreedom: "8" },
                ],
              }
            : table,
        ),
      },
    });
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    expect(layout.data.resultTables[1]?.rows[0]?.coverageFactor).toBe("2,37");
    expect(
      layout.data.resultTables[1]?.rows[0]?.effectiveDegreesOfFreedom,
    ).toBe("8");
  });
});

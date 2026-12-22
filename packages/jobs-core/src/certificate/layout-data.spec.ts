import type { CertificateJobData } from "@calibra-facil/certificate-data";
import { describe, expect, it } from "vitest";

import { buildCheckedLayoutData } from "./checked-layout-fixture";
import { recordedExecution } from "./recorded-execution-fixture";

function massJob(
  overrides: Partial<CertificateJobData> = {},
): CertificateJobData {
  return {
    jobId: "CAL-2026-9001",
    verificationToken: "tok-1",
    organizationId: "org-1",
    unitId: 1,
    performedAt: new Date("2026-06-25T12:00:00Z"),
    approvedAt: new Date("2026-06-26T12:00:00Z"),
    approverName: "Fulano de Tal",
    lab: {
      name: "Laboratório Teste",
      city: "Canoas",
      state: "RS",
      accreditationNumber: "9999",
      accreditationActive: true,
      technicalManagerTitle: "Signatário Autorizado",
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
      methodName: "Massa — balança",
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
        {
          key: "repeticoes",
          label: "Repetibilidade",
          type: "table",
          tableRole: "repeatability",
          columns: [
            {
              key: "condicao",
              label: "Condição",
              type: "text",
              role: "condition",
            },
            ...["leitura_1", "leitura_2", "leitura_3"].map((key) => ({
              key,
              label: key,
              type: "number" as const,
              unit: "g",
              role: "reading" as const,
            })),
          ],
        },
        {
          key: "excentric",
          label: "Excentricidade",
          type: "table",
          tableRole: "eccentricity",
          columns: [
            {
              key: "posicao",
              label: "Posição",
              type: "text",
              role: "position",
            },
            {
              key: "antes",
              label: "Antes",
              type: "number",
              unit: "g",
              role: "reading",
              phase: "before",
            },
            {
              key: "apos",
              label: "Após",
              type: "number",
              unit: "g",
              role: "reading",
              phase: "after",
            },
          ],
        },
      ],
      formulas: [
        {
          outputKey: "media_apos",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "mean_indication",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "erro_apos",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "primary_result",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "u_apos",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "veff_apos",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
            phase: "before",
          },
        },
        {
          outputKey: "k_apos",
          expression:
            "if_zero(u_rep, normal_coverage_factor, student_t(veff_apos))",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "coverage_factor",
            group: "uncertainty_budget",
            phase: "before",
          },
        },
        {
          outputKey: "dispersao",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "repeticoes" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "desvio_exc",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "excentric" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "erro_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "primary_result",
            group: "calibration_result",
            phase: "after",
          },
        },
        {
          outputKey: "u_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
            phase: "after",
          },
        },
        {
          outputKey: "k_depois",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "coverage_factor",
            group: "uncertainty_budget",
            phase: "after",
          },
        },
        {
          outputKey: "veff_depois",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
            phase: "after",
          },
        },
      ],
    },
    standardsSnapshot: [
      {
        id: 1,
        name: "Massa padrão",
        certificateNumber: "CERT-1",
        calibratedBy: "RBC Padrões",
        calibrationDate: "2026-01-01T00:00:00.000Z",
        nextCalibrationDate: "2027-01-01T00:00:00.000Z",
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ],
    data: {
      pontos: [{ carga_nominal: "500" }, { carga_nominal: "1000" }],
      repeticoes: [
        {
          condicao: "1000 kg",
          leitura_1: "999000",
          leitura_2: "999000",
          leitura_3: "999000",
        },
      ],
      excentric: [{ posicao: "A", antes: "499500", apos: "500000" }],
    },
    results: {
      media_apos: ["499500.4", "999000.4"],
      erro_apos: ["-500.4", "-1000.4"],
      u_apos: ["290.56691857412756", "296.16977678124834"],
      veff_apos: ["1000000000", "12"],
      k_apos: ["2", "2.231351317083424"],
      erro_antes: ["-1.2", "-2.3"],
      u_antes: ["12.345", "13.456"],
      k_depois: ["2", "2"],
      veff_depois: ["Infinity", "Infinity"],
      dispersao: ["0.5"],
      desvio_exc: ["-500"],
      ...recordedExecution(),
    },
    ...overrides,
  };
}

function unwrap(result: ReturnType<typeof buildCheckedLayoutData>) {
  if (!result.ok)
    throw new Error(`expected ok: ${JSON.stringify(result.reasons)}`);
  return result.data;
}

describe("buildCertificateLayoutData", () => {
  it("orders the tables by DECLARED phase, not by output-key spelling", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.resultTables.map((table) => table.title)).toEqual([
      "Resultados antes do ajuste",
      "Resultados após o ajuste",
    ]);
    expect(data.resultTables[0]?.rows[0]?.error).toBe("-500");
    expect(data.resultTables[1]?.rows[0]?.error).toBe("-1");
    expect(data.resultTables[1]?.rows[0]?.expandedUncertainty).toBe("12");
  });

  it("applies the A.6.3 rounding rule across the whole row", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    const row = data.resultTables[0]?.rows[0];
    expect(row?.expandedUncertainty).toBe("290");
    expect(row?.error).toBe("-500");
    expect(row?.indication).toBe("499500");
  });

  it("prints ν = ∞ rather than the engine's sentinel", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.resultTables[0]?.rows[0]?.effectiveDegreesOfFreedom).toBe("∞");
    expect(data.resultTables[0]?.rows[1]?.effectiveDegreesOfFreedom).toBe("12");
  });

  it("prints ν_eff truncated (GUM G.4.1), the ν its k was computed with", () => {
    const job = massJob();
    const data = unwrap(
      buildCheckedLayoutData({
        ...job,
        results: {
          ...job.results,
          media_apos: ["10", "50.0001"],
          erro_apos: ["0.0000012", "0.000094"],
          u_apos: ["0.00021904478702420659", "0.0008998411255682143"],
          veff_apos: ["38.741287691084", "40972.10211211111"],
          k_apos: ["2.072980349205883", "2.000063463197792"],
        },
      }),
    );
    const rows = data.resultTables[0]?.rows ?? [];
    expect(rows.map((row) => row.effectiveDegreesOfFreedom)).toEqual([
      "38",
      ">100",
    ]);
    expect(rows.map((row) => row.coverageFactor)).toEqual(["2,07", "2,00"]);
    expect(rows.map((row) => row.expandedUncertainty)).toEqual([
      "0,00022",
      "0,00090",
    ]);
    expect(rows.map((row) => row.error)).toEqual(["0,00000", "0,00009"]);
  });

  it("never prints a signed zero for an error that rounds to zero", () => {
    const job = massJob();
    const data = unwrap(
      buildCheckedLayoutData({
        ...job,
        results: {
          ...job.results,
          erro_apos: ["-0.0000012", "-0.0001"],
          u_apos: ["0.00022", "0.00040"],
        },
      }),
    );
    expect(data.resultTables[0]?.rows.map((row) => row.error)).toEqual([
      "0,00000",
      "-0,00010",
    ]);
  });

  it("prints ∞ for an engine's Infinity, not a dash", () => {
    const job = massJob();
    const data = unwrap(
      buildCheckedLayoutData({
        ...job,
        results: {
          ...job.results,
          veff_apos: ["Infinity", "1314.2"],
          k_apos: ["2", "2.0016"],
        },
      }),
    );
    expect(
      data.resultTables[0]?.rows.map((row) => row.effectiveDegreesOfFreedom),
    ).toEqual(["∞", ">100"]);
  });

  it("labels a point at the instrument's resolution, not at the reference mass's digits", () => {
    const job = massJob();
    const [points] = job.methodSnapshot.dataFields ?? [];
    points?.columns?.push({
      key: "resolucao",
      label: "Resolução",
      type: "number",
      unit: "g",
      quantityKind: "resolution",
    });
    const data = unwrap(
      buildCheckedLayoutData({
        ...job,
        data: {
          ...job.data,
          pontos: [
            { carga_nominal: "19.9999976", resolucao: "0.001" },
            { carga_nominal: "100.000012", resolucao: "0.001" },
          ],
        },
      }),
    );
    expect(data.resultTables[0]?.rows.map((row) => row.point)).toEqual([
      "20,000 g",
      "100,000 g",
    ]);
  });

  it("labels a point at the asset's division when the row records none", () => {
    const job = massJob();
    const data = unwrap(
      buildCheckedLayoutData({
        ...job,
        assetSnapshot: {
          assetId: 1,
          assetTypeId: 1,
          assetTypeName: "Balança",
          assetTypeSlug: "balanca-digital",
          baseMeasurementUnit: "g",
          name: "Balança",
          tag: "TAG-1",
          serialNumber: "SN-1",
          manufacturer: null,
          model: null,
          specifications: { resolution: 0.001, resolutionUnit: "g" },
          capturedAt: "2026-06-25T12:00:00.000Z",
        },
        data: {
          ...job.data,
          pontos: [{ carga_nominal: "19.9999976" }, { carga_nominal: "50" }],
        },
      }),
    );
    expect(data.resultTables[0]?.rows.map((row) => row.point)).toEqual([
      "20,000 g",
      "50,000 g",
    ]);
  });

  it("labels rows from the declared reference column", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.resultTables[0]?.rows.map((row) => row.point)).toEqual([
      "500 g",
      "1000 g",
    ]);
  });

  it("renders a single untitled-by-phase table when no phase is declared", () => {
    const job = massJob();
    job.methodSnapshot.formulas = (job.methodSnapshot.formulas ?? [])
      .filter((formula) => formula.reporting?.phase !== "after")
      .map((formula) => {
        if (formula.reporting) delete formula.reporting.phase;
        return formula;
      });
    const data = unwrap(buildCheckedLayoutData(job));
    expect(data.resultTables).toHaveLength(1);
    expect(data.resultTables[0]?.title).toBe("Resultados da calibração");
  });

  it("refuses when two formulas claim the same column in the same phase", () => {
    const job = massJob();
    const formulas = job.methodSnapshot.formulas ?? [];
    const indication = formulas.find(
      (formula) => formula.reporting?.role === "mean_indication",
    );
    if (!indication?.reporting) throw new Error("fixture must have one");
    indication.reporting.role = "primary_result";

    const result = buildCheckedLayoutData(job);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reasons).toHaveLength(1);
    const [gap] = result.reasons;
    expect(gap?.gap).toBe("ambiguous_formulas");
    const columns = gap?.gap === "ambiguous_formulas" ? gap.columns : [];
    expect(columns.join(" ")).toContain("media_apos");
    expect(columns.join(" ")).toContain("erro_apos");
  });

  it("refuses to build when the method declares no reported uncertainty", () => {
    const job = massJob();
    job.methodSnapshot.formulas = (job.methodSnapshot.formulas ?? []).filter(
      (formula) => formula.reporting?.role !== "expanded_uncertainty",
    );
    const result = buildCheckedLayoutData(job);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reasons).toEqual([{ gap: "no_results_table" }]);
  });

  it("refuses to build without an approver or an approval date", () => {
    const noApprover = buildCheckedLayoutData(massJob({ approverName: null }));
    expect(noApprover).toEqual({
      ok: false,
      reasons: [{ gap: "missing_approver" }],
    });
    const noDate = buildCheckedLayoutData(massJob({ approvedAt: null }));
    expect(noDate).toEqual({
      ok: false,
      reasons: [{ gap: "missing_approval_date" }],
    });
  });

  it("prints the repeatability dispersion the method computed", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.repeatability?.rows[0]?.value).toBe("0,5");
    expect(data.repeatability?.rows[0]?.readings).toHaveLength(3);
  });

  it("prints a dispersion at its recorded decimals up to four, and with at least two significant digits, ties to even", () => {
    const printedDispersion = (dispersao: string) => {
      const job = massJob();
      return unwrap(
        buildCheckedLayoutData({
          ...job,
          results: { ...job.results, dispersao: [dispersao] },
        }),
      ).repeatability?.rows[0]?.value;
    };
    expect(printedDispersion("0.5")).toBe("0,5");
    expect(printedDispersion("12.5")).toBe("12,5");
    expect(printedDispersion("0.123456")).toBe("0,1235");
    expect(printedDispersion("0.12345")).toBe("0,1234");
    expect(printedDispersion("0.000114")).toBe("0,00011");
    expect(printedDispersion("0.0000125")).toBe("0,000012");
    expect(printedDispersion("0.0000135")).toBe("0,000014");
    expect(printedDispersion("0")).toBe("0");
  });

  it("formats block values exactly like the results table", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.eccentricity?.rows[0]?.before).toBe("499500");
    expect(data.repeatability?.rows[0]?.readings[0]).toBe("999000");
    expect(data.eccentricity?.rows[0]?.before).not.toContain(".");
  });

  it("prints no signature image, even from an input frozen with one", () => {
    const frozen = {
      ...massJob(),
      approverSignatureUrl: "data:image/png;base64,SIG",
    };
    const data = unwrap(buildCheckedLayoutData(frozen));
    expect(data.signatory).toEqual(
      unwrap(buildCheckedLayoutData(massJob())).signatory,
    );
    expect(JSON.stringify(data)).not.toContain("data:image/png;base64,SIG");
  });

  it("never invents a conformity verdict", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.conformity).toBeNull();
  });

  describe("the statement of conformity (ISO/IEC 17025 7.8.6.2)", () => {
    const point = (
      row: number,
      decision: string,
      conformanceProbability: string,
      decisionRisk: string,
    ) => ({
      row,
      value: "-1.2",
      lowerLimit: "-20",
      upperLimit: "20",
      expandedUncertainty: "12.345",
      combinedStandardUncertainty: "6",
      decision,
      margin: "18.8",
      distribution: { kind: "student_t", degreesOfFreedom: "Infinity" },
      conformanceProbability,
      decisionRisk,
    });
    const withConformity = (
      rule: Record<string, unknown>,
      claimHolds: boolean,
      ilacBound: string | null,
      points = [
        point(0, "pass", "0.99781", "0.02275"),
        point(1, "fail", "0.9312", "0.02275"),
      ],
    ) => {
      const job = massJob();
      return {
        ...job,
        results: {
          ...job.results,
          __conformity: {
            rule,
            risk:
              rule.kind === "guarded_rejection"
                ? "false_reject"
                : "false_accept",
            ilacBound,
            claimHolds,
            tables: [
              {
                tableKey: "pontos",
                phase: "after",
                valueKey: "erro_antes",
                points,
              },
            ],
          },
        },
      };
    };
    const guarded = {
      kind: "guarded_acceptance",
      guardBand: { basis: "ilac_g8", multiplier: "1" },
      specification:
        "Erro máximo admissível da classe III (Portaria Inmetro 157/2022)",
      conformanceProbabilityOnCertificate: false,
    };

    it("states which results, which specification, the rule and its bound", () => {
      const data = unwrap(
        buildCheckedLayoutData(withConformity(guarded, true, "0.025")),
      );
      expect(data.conformity).toEqual({
        verdict: "Conforme em 500 g; Não conforme em 1000 g",
        appliesTo:
          "erro_antes (Resultados após o ajuste), nos pontos 500 g e 1000 g",
        specification:
          "Erro máximo admissível da classe III (Portaria Inmetro 157/2022)",
        decisionRule:
          "Aceitação com banda de guarda w = 1 × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): o resultado é conforme quando o valor medido está dentro do intervalo de tolerância e a pelo menos w de cada limite. Em nenhum ponto a probabilidade de que o item aceito seja não conforme excede 2,5 %, o limite que a ILAC-G8:09/2019 (Tabela 1) associa a esta banda de guarda; a probabilidade foi calculada em cada ponto aceito, na distribuição do seu resultado, contando cada limite de tolerância.",
      });
    });

    it("says every point conforms in one phrase", () => {
      const data = unwrap(
        buildCheckedLayoutData(
          withConformity(guarded, true, "0.025", [
            point(0, "pass", "1", "0.02275"),
            point(1, "pass", "0.9999", "0.02275"),
          ]),
        ),
      );
      expect(data.conformity?.verdict).toBe("Conforme em todos os pontos");
    });

    it("prints no bound it cannot keep, and states each point's conformance probability instead", () => {
      const data = unwrap(
        buildCheckedLayoutData(withConformity(guarded, false, "0.025")),
      );
      expect(data.conformity?.decisionRule).toContain(
        "supõe um único limite de tolerância e uma distribuição normal dos resultados de medição; o risco calculado em cada ponto, na distribuição do seu resultado e contando cada limite de tolerância, não se mantém dentro desse limite em todos os pontos",
      );
      expect(data.conformity?.decisionRule).not.toContain("não excede");
      expect(data.conformity?.conformanceProbability).toMatch(
        /^500 g: 99,8 %; 1000 g: 93,1 %\. É a probabilidade/,
      );
    });

    it("a customer's guard band claims no bound and prints the probabilities only when the rule asks", () => {
      const customer = {
        ...guarded,
        guardBand: { basis: "customer_agreed", multiplier: "0.5" },
        conformanceProbabilityOnCertificate: true,
      };
      const data = unwrap(
        buildCheckedLayoutData(withConformity(customer, false, null)),
      );
      expect(data.conformity?.decisionRule).toContain("w = 0,5 × U");
      expect(data.conformity?.decisionRule).toContain(
        "O multiplicador da banda de guarda foi acordado com o cliente.",
      );
      expect(data.conformity?.decisionRule).not.toContain("Tabela 1");
      expect(data.conformity?.conformanceProbability).toContain(
        "500 g: 99,8 %",
      );
    });

    it("is written in the certificate's language, and in both languages of a bilingual one", () => {
      const job = withConformity(guarded, true, "0.025");
      const english = unwrap(buildCheckedLayoutData(job, { language: "en" }));
      expect(english.conformity?.verdict).toBe(
        "Conforming at 500 g; Non-conforming at 1000 g",
      );
      expect(english.conformity?.decisionRule).toContain(
        "At no point does the probability that an accepted item is non-conforming exceed 2.5 %",
      );
      const bilingual = unwrap(
        buildCheckedLayoutData(job, { language: "fr-FR+en" }),
      );
      expect(bilingual.conformity?.verdict).toBe(
        "Conforme aux points 500 g\u202f; Non conforme aux points 1000 g",
      );
      expect(bilingual.secondary?.conformity?.verdict).toBe(
        "Conforming at 500 g; Non-conforming at 1000 g",
      );
    });
  });

  it("prints a standard's validity on the calendar day that was typed, not the evening before", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.standards[0]?.validUntilText).toBe("01/01/2027");
  });

  it("states traceability from the standards' calibrating bodies only", () => {
    const data = unwrap(buildCheckedLayoutData(massJob()));
    expect(data.traceabilityStatementText).toContain("RBC Padrões");

    const unattributed = massJob();
    unattributed.standardsSnapshot = [
      {
        id: 1,
        name: "Padrão",
        certificateNumber: "CERT-1",
        calibrationDate: "2026-01-01T00:00:00.000Z",
        nextCalibrationDate: "2027-01-01T00:00:00.000Z",
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ];
    expect(
      unwrap(buildCheckedLayoutData(unattributed)).traceabilityStatementText,
    ).toBeNull();
  });

  it("suppresses the seal when the scope was overridden at approval", () => {
    const data = unwrap(
      buildCheckedLayoutData(
        massJob({ scopeOverrideJustification: "Fora do escopo acreditado." }),
      ),
    );
    expect(data.accredited).toBe(false);
  });

  it("carries the §7.8.2.1 g/h/n fields the XLSX layout never printed", () => {
    const data = unwrap(
      buildCheckedLayoutData(
        massJob({
          methodDeviations: "Ponto de 2000 kg não executado.",
          serviceOrder: {
            receivedAt: "2026-06-20T12:00:00.000Z",
            intakeCondition: "Sujo, sem avarias.",
            accessories: "Cabo de força",
          },
        }),
      ),
    );
    expect(data.methodDeviations).toBe("Ponto de 2000 kg não executado.");
    expect(data.item.conditionOnReceipt).toBe("Sujo, sem avarias.");
    expect(data.dates.receivedAtText).toBe("20/06/2026");
  });
});

describe("certificate date block (REQ-FMT-2)", () => {
  it("REQ-FMT-2: prints moments in São Paulo, calendar days as named, numbers in pt-BR", () => {
    const data = unwrap(
      buildCheckedLayoutData(
        massJob({
          performedAt: new Date("2026-06-26T01:30:00Z"),
          approvedAt: new Date("2026-06-27T02:30:00Z"),
          serviceOrder: {
            receivedAt: "2026-06-20T02:59:59.999Z",
            intakeCondition: null,
            accessories: null,
          },
          environmentalSnapshot: {
            temperature: "21.46",
            humidity: "55",
            pressure: "1013.25",
            recordedAt: "2026-06-25T12:00:00.000Z",
            recordedBy: "Fulano de Tal",
            limits: null,
            withinLimits: true,
            outOfLimitsJustification: null,
          },
        }),
      ),
    );

    expect({
      dates: data.dates,
      placeAndDateText: data.signatory.placeAndDateText,
      standardsValidUntil: data.standards.map(
        (standard) => standard.validUntilText,
      ),
      environment: {
        temperatureText: data.environment?.temperatureText,
        humidityText: data.environment?.humidityText,
        pressureText: data.environment?.pressureText,
      },
      coverageFactors: data.resultTables.flatMap((table) =>
        table.rows.map((row) => row.coverageFactor),
      ),
    }).toMatchInlineSnapshot(`
      {
        "coverageFactors": [
          "2,00",
          "2,23",
          "2,00",
          "2,00",
        ],
        "dates": {
          "issuedAtText": "26/06/2026",
          "performedAtText": "25/06/2026",
          "receivedAtText": "19/06/2026",
        },
        "environment": {
          "humidityText": "55 %",
          "pressureText": "1.013,2 hPa",
          "temperatureText": "21,5 °C",
        },
        "placeAndDateText": "Canoas/RS, 26 de junho de 2026",
        "standardsValidUntil": [
          "01/01/2027",
        ],
      }
    `);
  });
});

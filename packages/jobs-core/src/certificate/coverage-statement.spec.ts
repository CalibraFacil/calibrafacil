import { certificateMessages } from "@calibra-facil/documents";
import { withFormatLocale } from "@calibra-facil/shared/format";
import { describe, expect, it } from "vitest";

import {
  buildCoverageStatement,
  certificateCoverage,
  type CertificateCoverage,
} from "./coverage-statement";

const BASE =
  "A incerteza de medição relatada é a incerteza expandida, obtida " +
  "multiplicando-se a incerteza padrão combinada pelo fator de abrangência k";

const P95 = {
  kind: "probability",
  probability: "0.95",
} satisfies CertificateCoverage;

describe("REQ-C1-1: the coverage sentence (golden)", () => {
  it("k = 2, ν_eff = ∞: the standard wording, normal distribution", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,00, o qual para uma distribuição normal corresponde a ` +
        "uma probabilidade de abrangência de aproximadamente 95 %.",
    );
  });

  it("k = 2 with no ν_eff column at all: the same standard wording", () => {
    expect(
      buildCoverageStatement({
        rows: [{ coverageFactor: "2,00", effectiveDegreesOfFreedom: null }],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,00, o qual para uma distribuição normal corresponde a ` +
        "uma probabilidade de abrangência de aproximadamente 95 %.",
    );
  });

  it("k ≠ 2 with a finite ν_eff: k and ν_eff are stated (A.6.2)", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,31", effectiveDegreesOfFreedom: "8" },
          { coverageFactor: "2,31", effectiveDegreesOfFreedom: "8" },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,31, o qual para uma distribuição t com ν(eff) = 8 graus de ` +
        "liberdade efetivos corresponde a uma probabilidade de abrangência de " +
        "aproximadamente 95 %.",
    );
  });

  it("k ≠ 2 with ν_eff = ∞: k stated, ν_eff = ∞, normal distribution", () => {
    expect(
      buildCoverageStatement({
        rows: [{ coverageFactor: "2,58", effectiveDegreesOfFreedom: "∞" }],
        coverage: { kind: "probability", probability: "0.99" },
      }),
    ).toBe(
      `${BASE} = 2,58, com ν(eff) = ∞ graus de liberdade efetivos, o qual ` +
        "para uma distribuição normal corresponde a uma probabilidade de " +
        "abrangência de aproximadamente 99 %.",
    );
  });

  it("k ≠ 2 with no ν_eff recorded: k stated, t distribution, no invented ν_eff", () => {
    expect(
      buildCoverageStatement({
        rows: [{ coverageFactor: "2,45", effectiveDegreesOfFreedom: null }],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,45, o qual para uma distribuição t corresponde a uma ` +
        "probabilidade de abrangência de aproximadamente 95 %.",
    );
  });

  it("k that differs by point: the sentence refers to the table, which carries k and ν_eff", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2,18", effectiveDegreesOfFreedom: "12" },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE}, indicado para cada ponto na tabela de resultados, o qual ` +
        "para uma distribuição t com os graus de liberdade efetivos ν(eff) " +
        "indicados na tabela de resultados corresponde a uma probabilidade de " +
        "abrangência de aproximadamente 95 %.",
    );
  });

  it("same k but different ν_eff per point: k stated, ν_eff by the table", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,10", effectiveDegreesOfFreedom: "15" },
          { coverageFactor: "2,10", effectiveDegreesOfFreedom: "17" },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,10, o qual para uma distribuição t com os graus de ` +
        "liberdade efetivos ν(eff) indicados para cada ponto na tabela de " +
        "resultados corresponde a uma probabilidade de abrangência de " +
        "aproximadamente 95 %.",
    );
  });

  it("a row with no k among rows that share one does not make the shared k speak for all", () => {
    const text = buildCoverageStatement({
      rows: [
        { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
        { coverageFactor: null, effectiveDegreesOfFreedom: null },
      ],
      coverage: P95,
    });
    expect(text).not.toContain("k = 2,00");
    expect(text).toContain("indicado para cada ponto na tabela de resultados");
  });

  it("a row with no ν_eff among rows that share one does not make it speak for all", () => {
    const text = buildCoverageStatement({
      rows: [
        { coverageFactor: "2,31", effectiveDegreesOfFreedom: "8" },
        { coverageFactor: "2,31", effectiveDegreesOfFreedom: null },
      ],
      coverage: P95,
    });
    expect(text).toContain("k = 2,31");
    expect(text).not.toContain("ν(eff) = 8 ");
    expect(text).toContain("indicados para cada ponto na tabela de resultados");
  });

  it("no k in the results at all: per point in the table, nothing invented", () => {
    expect(
      buildCoverageStatement({
        rows: [{ coverageFactor: null, effectiveDegreesOfFreedom: null }],
        coverage: P95,
      }),
    ).toBe(
      `${BASE}, indicado para cada ponto na tabela de resultados, ` +
        "correspondendo a uma probabilidade de abrangência de aproximadamente 95 %.",
    );
  });
});

describe("REQ-C1-1: the certificate states the coverage the calculation recorded", () => {
  const envelope = (
    measurementModelResults: unknown[],
    coverage?: unknown,
  ) => ({
    __compiledExecution: {
      measurementModelResults,
      ...(coverage === undefined ? {} : { coverage }),
    },
  });
  const stated = (coverageProbability: string, coverageFactor = "2.0") => ({
    value: "1",
    coverageFactor,
    coverageProbability,
  });
  const fixed = (coverageFactor: string) => ({ value: "1", coverageFactor });
  const ROW = { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" };

  it("prints the probability the model stated, exactly, with a decimal comma", () => {
    const coverage = certificateCoverage(
      envelope([{ key: "m", result: stated("0.9545") }]),
      [ROW],
    );
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    expect(
      buildCoverageStatement({ rows: [ROW], coverage: coverage.coverage }),
    ).toContain("aproximadamente 95,45 %");
  });

  it("reads a probability stated by every row of a row-scoped model", () => {
    expect(
      certificateCoverage(
        envelope([
          { key: "m", result: [stated("0.95"), stated("0.950", "1.96")] },
        ]),
        [ROW, ROW],
      ),
    ).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.95" },
    });
  });

  it("states k and no probability when the model fixed k", () => {
    const coverage = certificateCoverage(
      envelope([{ key: "m", result: fixed("2") }]),
      [ROW],
    );
    expect(coverage).toEqual({ ok: true, coverage: { kind: "factor" } });
    if (!coverage.ok) return;
    const text = buildCoverageStatement({
      rows: [ROW],
      coverage: coverage.coverage,
    });
    expect(text).toBe(`${BASE} = 2,00.`);
    expect(text).not.toContain("probabilidade");
    expect(text).not.toContain("95");
  });

  it("refers to the table for k fixed per point, still inventing no probability", () => {
    const text = buildCoverageStatement({
      rows: [ROW, { coverageFactor: "3,00", effectiveDegreesOfFreedom: "∞" }],
      coverage: { kind: "factor" },
    });
    expect(text).toBe(
      `${BASE}, indicado para cada ponto na tabela de resultados.`,
    );
  });

  it("does not let a stated probability speak for a model that fixed k", () => {
    expect(
      certificateCoverage(
        envelope([
          { key: "a", result: stated("0.95") },
          { key: "b", result: fixed("2") },
        ]),
        [ROW],
      ),
    ).toEqual({ ok: true, coverage: { kind: "factor" } });
  });

  it("asserts no number when the models state different probabilities", () => {
    const coverage = certificateCoverage(
      envelope([
        { key: "a", result: stated("0.95") },
        { key: "b", result: stated("0.99") },
      ]),
      [ROW],
    );
    expect(coverage).toEqual({ ok: true, coverage: { kind: "per_point" } });
    if (!coverage.ok) return;
    const text = buildCoverageStatement({
      rows: [ROW],
      coverage: coverage.coverage,
    });
    expect(text).toContain("registrada para cada ponto no cálculo");
    expect(text).not.toContain("95");
  });

  it("states the probability a method without models declared, exactly", () => {
    const coverage = certificateCoverage(
      envelope([], { kind: "probability", probability: "0.9545" }),
      [ROW, ROW],
    );
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    expect(
      buildCoverageStatement({ rows: [ROW, ROW], coverage: coverage.coverage }),
    ).toContain("aproximadamente 95,45 %");
  });

  it("states the factor alone when a method without models fixed k, and no probability", () => {
    const coverage = certificateCoverage(
      envelope([], { kind: "factor", factor: "2" }),
      [ROW, ROW],
    );
    expect(coverage).toEqual({ ok: true, coverage: { kind: "factor" } });
    if (!coverage.ok) return;
    const statement = buildCoverageStatement({
      rows: [ROW, ROW],
      coverage: coverage.coverage,
    });
    expect(statement).toContain("2,00");
    expect(statement).not.toContain("%");
  });

  it("refuses a method without models that declared nothing, even with k in every row", () => {
    expect(certificateCoverage(envelope([]), [ROW, ROW])).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(
      certificateCoverage(
        envelope([], { kind: "probability", probability: "95" }),
        [ROW],
      ),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });

  it("refuses when nothing records the coverage: never a default", () => {
    expect(certificateCoverage(envelope([]), [])).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(
      certificateCoverage(envelope([]), [
        ROW,
        { coverageFactor: null, effectiveDegreesOfFreedom: null },
      ]),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
    expect(certificateCoverage(null, [ROW])).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(certificateCoverage({ k: ["2"] }, [ROW])).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
  });

  it("refuses a recorded probability that is not decimal text strictly between 0 and 1", () => {
    for (const coverageProbability of [0.95, "95", "1", "0", "abc"]) {
      expect(
        certificateCoverage(
          envelope([
            {
              key: "m",
              result: { value: "1", coverageFactor: "2", coverageProbability },
            },
          ]),
          [ROW],
        ),
        String(coverageProbability),
      ).toEqual({ ok: false, code: "coverage_unrecorded" });
    }
  });

  it("refuses a model result without a coverage factor", () => {
    expect(
      certificateCoverage(envelope([{ key: "m", result: { value: "1" } }]), [
        ROW,
      ]),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });
});

describe("the coverage sentence in the certificate's language", () => {
  it("en: k = 2 is recognised as the table prints it there (2.00), not as pt-BR's 2,00", () => {
    const sentence = withFormatLocale("en-CA", () =>
      buildCoverageStatement({
        rows: [{ coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" }],
        coverage: { kind: "probability", probability: "0.9545" },
        messages: certificateMessages("en"),
      }),
    );
    expect(sentence).toBe(
      "The reported measurement uncertainty is the expanded uncertainty, " +
        "obtained by multiplying the combined standard uncertainty by the " +
        "coverage factor k = 2.00, which for a normal distribution corresponds " +
        "to a coverage probability of approximately 95.45 %.",
    );
  });

  it("fr-CA: k and ν(eff) stated (NIT-DICLA-021 A.6.2), decimal comma, non-breaking space before %", () => {
    const sentence = withFormatLocale("fr-CA", () =>
      buildCoverageStatement({
        rows: [{ coverageFactor: "2,20", effectiveDegreesOfFreedom: "14" }],
        coverage: P95,
        messages: certificateMessages("fr-CA"),
      }),
    );
    expect(sentence).toBe(
      "L'incertitude de mesure déclarée est l'incertitude élargie, obtenue en " +
        "multipliant l'incertitude-type composée par le facteur " +
        "d'élargissement k = 2,20, qui, pour une loi de Student à ν(eff) = 14 " +
        "degrés de liberté effectifs, correspond à une probabilité de " +
        "couverture d'environ 95\u00a0%.",
    );
  });

  it("es: per-point values refer to the table", () => {
    const sentence = withFormatLocale("es", () =>
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2,20", effectiveDegreesOfFreedom: "14" },
        ],
        coverage: { kind: "per_point" },
        messages: certificateMessages("es"),
      }),
    );
    expect(sentence).toBe(
      "La incertidumbre de medida declarada es la incertidumbre expandida, " +
        "obtenida multiplicando la incertidumbre estándar combinada por el " +
        "factor de cobertura k, indicado para cada punto en la tabla de " +
        "resultados, que para una distribución t con los grados de libertad " +
        "efectivos ν(eff) indicados en la tabla de resultados corresponde a " +
        "una probabilidad de cobertura registrada para cada punto en el cálculo.",
    );
  });
});

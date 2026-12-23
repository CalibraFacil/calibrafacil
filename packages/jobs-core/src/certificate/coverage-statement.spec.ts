import { certificateMessages } from "@calibra-facil/documents";
import { withFormatLocale } from "@calibra-facil/shared/format";
import { describe, expect, it } from "vitest";

import {
  buildCoverageStatement,
  certificateCoverage,
  type CertificateCoverage,
} from "./coverage-statement";

const BASE =
  "A incerteza expandida de medição relatada é declarada como a incerteza " +
  "padrão de medição multiplicada pelo fator de abrangência k";

const FIXED =
  "A incerteza expandida de medição relatada é declarada como a incerteza " +
  "padrão da medição multiplicada pelo fator de abrangência k";

const P95 = {
  kind: "probability",
  probability: "0.95",
} satisfies CertificateCoverage;

describe("REQ-C1-1: the coverage sentence (golden)", () => {
  it("k = 2, ν_eff = ∞: the normal distribution, with ν_eff stated", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 2,00, o qual para uma distribuição normal, com ν(eff) = ∞ ` +
        "graus de liberdade efetivos, corresponde a uma probabilidade de " +
        "abrangência de aproximadamente 95 %.",
    );
  });

  it("k printed as 2,00 from a large but finite ν_eff: a t distribution, never the normal one", () => {
    const text = buildCoverageStatement({
      rows: [{ coverageFactor: "2,00", effectiveDegreesOfFreedom: ">100" }],
      coverage: P95,
    });
    expect(text).toBe(
      `${BASE} = 2,00, o qual para uma distribuição t com mais de 100 graus ` +
        "de liberdade efetivos (ν(eff) > 100) corresponde a uma probabilidade " +
        "de abrangência de aproximadamente 95 %.",
    );
    expect(text).not.toContain("normal");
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
      `${BASE} = 2,58, o qual para uma distribuição normal, com ν(eff) = ∞ ` +
        "graus de liberdade efetivos, corresponde a uma probabilidade de " +
        "abrangência de aproximadamente 99 %.",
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

  it("k that differs by point with every ν_eff infinite: no t distribution claimed", () => {
    expect(
      buildCoverageStatement({
        rows: [
          { coverageFactor: "1,96", effectiveDegreesOfFreedom: "∞" },
          { coverageFactor: "2,58", effectiveDegreesOfFreedom: "∞" },
        ],
        coverage: { kind: "per_point" },
      }),
    ).toBe(
      `${BASE}, indicado para cada ponto na tabela de resultados, o qual ` +
        "para uma distribuição normal corresponde a uma probabilidade de " +
        "abrangência registrada para cada ponto no cálculo.",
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
});

describe("the sentence NIT-DICLA-021 A.6.2 adds where Appendix E of EA-4/02 was followed", () => {
  it("follows the t-distribution statement in pt-BR, verbatim", () => {
    expect(
      buildCoverageStatement({
        rows: [{ coverageFactor: "2,31", effectiveDegreesOfFreedom: "8" }],
        coverage: P95,
        statesEvaluationGuide: true,
      }),
    ).toBe(
      `${BASE} = 2,31, o qual para uma distribuição t com ν(eff) = 8 graus ` +
        "de liberdade efetivos corresponde a uma probabilidade de abrangência " +
        "de aproximadamente 95 %. A incerteza padrão da medição foi " +
        "determinada de acordo com a publicação EA-4/02.",
    );
  });

  it("is written in the certificate's language", () => {
    const text = withFormatLocale("en-US", () =>
      buildCoverageStatement({
        rows: [{ coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" }],
        coverage: P95,
        messages: certificateMessages("en"),
        statesEvaluationGuide: true,
      }),
    );
    expect(text).toMatch(
      / The standard measurement uncertainty was determined in accordance with publication EA-4\/02\.$/,
    );
  });

  it("is absent where the body does not ask for it, and beside a fixed factor", () => {
    const rows = [{ coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" }];
    expect(buildCoverageStatement({ rows, coverage: P95 })).not.toContain(
      "EA-4/02",
    );
    expect(
      buildCoverageStatement({
        rows,
        coverage: { kind: "factor", probability: "0.9545" },
        statesEvaluationGuide: true,
      }),
    ).toBe(
      `${FIXED} = 2,00, de tal forma que a probabilidade de abrangência ` +
        "corresponda a aproximadamente 95 %.",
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
  const fixedModel = (
    key: string,
    coverageFactor: string,
    claimed = "0.9545",
  ) => ({
    key,
    coverageFactorProbability: claimed,
    result: fixed(coverageFactor),
  });
  const ROW = { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" };

  it("prints the probability the model stated, exactly, with a decimal comma", () => {
    const coverage = certificateCoverage(
      envelope([{ key: "m", result: stated("0.9545") }]),
    );
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    expect(
      buildCoverageStatement({ rows: [ROW], coverage: coverage.coverage }),
    ).toContain("aproximadamente 95 %");
  });

  it("reads a probability stated by every row of a row-scoped model", () => {
    expect(
      certificateCoverage(
        envelope([
          { key: "m", result: [stated("0.95"), stated("0.950", "1.96")] },
        ]),
      ),
    ).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.95" },
    });
  });

  it("states k with the probability the model declared for it (NIT-DICLA-021 A.6.1.1)", () => {
    const coverage = certificateCoverage(envelope([fixedModel("m", "2")]));
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "factor", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    const text = buildCoverageStatement({
      rows: [ROW],
      coverage: coverage.coverage,
    });
    expect(text).toBe(
      `${FIXED} = 2,00, de tal forma que a probabilidade de abrangência ` +
        "corresponda a aproximadamente 95 %.",
    );
  });

  it("refuses a model that fixed k without the probability it gives", () => {
    expect(
      certificateCoverage(envelope([{ key: "m", result: fixed("2") }])),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });

  it("refers to the table for k fixed per point, with the probability", () => {
    const text = buildCoverageStatement({
      rows: [ROW, { coverageFactor: "3,00", effectiveDegreesOfFreedom: "∞" }],
      coverage: { kind: "factor", probability: "0.95" },
    });
    expect(text).toBe(
      `${FIXED}, indicado para cada ponto na tabela de resultados, de tal ` +
        "forma que a probabilidade de abrangência corresponda a " +
        "aproximadamente 95 %.",
    );
  });

  it("does not let a stated probability speak for a model that fixed k", () => {
    expect(
      certificateCoverage(
        envelope([
          { key: "a", result: stated("0.95") },
          fixedModel("b", "2", "0.95"),
        ]),
      ),
    ).toEqual({ ok: true, coverage: { kind: "per_point" } });
  });

  it("asserts no number when the models state different probabilities", () => {
    const coverage = certificateCoverage(
      envelope([
        { key: "a", result: stated("0.95") },
        { key: "b", result: stated("0.99") },
      ]),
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
    );
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "probability", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    expect(
      buildCoverageStatement({ rows: [ROW, ROW], coverage: coverage.coverage }),
    ).toContain("aproximadamente 95 %");
  });

  it("states the factor with its declared probability when a method without models fixed k", () => {
    const coverage = certificateCoverage(
      envelope([], { kind: "factor", factor: "2", probability: "0.9545" }),
    );
    expect(coverage).toEqual({
      ok: true,
      coverage: { kind: "factor", probability: "0.9545" },
    });
    if (!coverage.ok) return;
    const statement = buildCoverageStatement({
      rows: [ROW, ROW],
      coverage: coverage.coverage,
    });
    expect(statement).toContain("2,00");
    expect(statement).toContain("aproximadamente 95 %");
    expect(
      certificateCoverage(envelope([], { kind: "factor", factor: "2" })),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });

  it("refuses a method without models that declared nothing, even with k in every row", () => {
    expect(certificateCoverage(envelope([]))).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(
      certificateCoverage(
        envelope([], { kind: "probability", probability: "95" }),
      ),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });

  it("refuses when nothing records the coverage: never a default", () => {
    expect(certificateCoverage(envelope([]))).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(certificateCoverage(envelope([]))).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(certificateCoverage(null)).toEqual({
      ok: false,
      code: "coverage_unrecorded",
    });
    expect(certificateCoverage({ k: ["2"] })).toEqual({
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
        ),
        String(coverageProbability),
      ).toEqual({ ok: false, code: "coverage_unrecorded" });
    }
  });

  it("refuses a model result without a coverage factor", () => {
    expect(
      certificateCoverage(envelope([{ key: "m", result: { value: "1" } }])),
    ).toEqual({ ok: false, code: "coverage_unrecorded" });
  });
});

describe("the coverage sentence in the certificate's language", () => {
  it("en: k = 2.00 with ν(eff) = ∞, written as the table prints it there", () => {
    const sentence = withFormatLocale("en-CA", () =>
      buildCoverageStatement({
        rows: [{ coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" }],
        coverage: { kind: "probability", probability: "0.9545" },
        messages: certificateMessages("en"),
      }),
    );
    expect(sentence).toBe(
      "The reported expanded measurement uncertainty is stated as the " +
        "standard measurement uncertainty multiplied by the coverage factor " +
        "k = 2.00, which for a normal distribution, with ν(eff) = ∞ effective " +
        "degrees of freedom, corresponds to a coverage probability of " +
        "approximately 95 %.",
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

describe("a coverage factor taken from a dominant non-normal contribution", () => {
  it("says which distribution k comes from, as EA-4/02 S9.12 words it", () => {
    expect(
      buildCoverageStatement({
        rows: [
          {
            coverageFactor: "1,65",
            effectiveDegreesOfFreedom: null,
            dominantDistribution: "rectangular",
          },
        ],
        coverage: P95,
      }),
    ).toBe(
      `${BASE} = 1,65, o qual foi obtido da distribuição retangular da ` +
        "contribuição que domina a incerteza combinada, em conjunto com " +
        "as demais contribuições, para uma " +
        "probabilidade de abrangência de aproximadamente 95 %.",
    );
  });

  it("states per point where only some points are dominated", () => {
    const statement = buildCoverageStatement({
      rows: [
        {
          coverageFactor: "1,65",
          effectiveDegreesOfFreedom: null,
          dominantDistribution: "rectangular",
        },
        { coverageFactor: "2,05", effectiveDegreesOfFreedom: "52" },
      ],
      coverage: P95,
      messages: certificateMessages("en"),
    });
    expect(statement).toContain("at the points where a rectangular");
    expect(statement).toContain("from a t-distribution");
  });

  it("says, where a method kept Student's t, that the interval covers more", () => {
    const statement = buildCoverageStatement({
      rows: [
        {
          coverageFactor: "1,96",
          effectiveDegreesOfFreedom: "∞",
          dominantKeptStudent: "uShaped",
        },
      ],
      coverage: P95,
      messages: certificateMessages("en"),
    });
    expect(statement).toContain("with a U-shaped distribution dominates");
    expect(statement).toContain("higher than approximately 95 %");
  });
});

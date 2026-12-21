import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import {
  parseDecimal,
  plainDecimalText,
  roundToSignificantDigits,
} from "@calibra-facil/shared/decimal";

import { buildDraft } from "./templates/mass-balance";

const loaded = await loadMathEngine();

function significant(value: unknown, digits: number): string {
  const exact = typeof value === "string" ? parseDecimal(value) : null;
  if (exact === null) throw new Error(`not decimal text: ${String(value)}`);
  return plainDecimalText(roundToSignificantDigits(exact, digits, "half-even"));
}

const guidePoints = [
  {
    carga_nominal: "150",
    valor_padrao: "149.9999",
    composicao: "100 g + 50 g",
    divisao: "0.0001",
    incerteza_padrao_pesos: "0.00004",
    efeito_empuxo: "0.0023036",
    deriva_pesos: "0.0001",
    leituras: ["150.0007025", "150.0009", "150.0010975"],
  },
  {
    carga_nominal: "220",
    valor_padrao: "220.0001",
    composicao: "200 g + 20 g",
    divisao: "0.0001",
    incerteza_padrao_pesos: "0.000062",
    efeito_empuxo: "0.0033948",
    deriva_pesos: "0.000155",
    leituras: ["220.0012025", "220.0014", "220.0015975"],
  },
];

const REPEATABILITY_TEST = [
  "100.00076",
  "100.00024",
  "100.0006",
  "100.0004",
  "100.0005",
];

function repeatabilityReadings(prefix: string): Record<string, string> {
  return Object.fromEntries(
    REPEATABILITY_TEST.map((reading, index) => [
      `${prefix}_${index + 1}`,
      reading,
    ]),
  );
}

function guideInputs() {
  return {
    pontos_indicacao: guidePoints.map(({ leituras, ...point }) => ({
      ...point,
      antes_leitura_1: leituras[0],
      antes_leitura_2: leituras[1],
      antes_leitura_3: leituras[2],
      apos_leitura_1: leituras[0],
      apos_leitura_2: leituras[1],
      apos_leitura_3: leituras[2],
    })),
    repetibilidade: [
      {
        condicao: "100 g",
        ...repeatabilityReadings("leitura"),
        ...repeatabilityReadings("apos_leitura"),
      },
    ],
    excentricidade: [
      "100.0006",
      "100.0004",
      "100.0005",
      "100.0006",
      "100.0005",
    ].map((reading, index) => ({
      posicao: ["A", "B", "C", "D", "E"][index],
      antes: reading,
      apos: reading,
    })),
    divisao_zero: "0.0001",
    carga_excentricidade: "100",
  };
}

describe("the mass-balance budget on EURAMET cg-18 v4.0 Appendix H1/A, option 1", () => {
  const compiled = compileMethodDraft(buildDraft({ methodId: 6, version: 1 }), {
    engine: loaded,
  });
  const execution = compiled.ok
    ? executeCompiledMethod(
        compiled.method,
        { inputs: guideInputs() },
        { engine: loaded },
      )
    : null;

  it("compiles and evaluates the guide's two-weight loads", () => {
    expect(compiled.ok).toBe(true);
    expect(execution?.diagnostics).toEqual([]);
    expect(execution?.ok).toBe(true);
  });

  const before = execution?.measurementModelResults.find(
    (entry) => entry.key === "erro_indicacao_antes",
  );
  const rows = before && Array.isArray(before.result) ? before.result : [];
  const budgetOf = (index: number, symbol: string) =>
    rows[index]?.budget.find((line) => line.symbol === symbol)
      ?.standardUncertainty;

  it("states each contribution as the guide's table prints it", () => {
    const published = [
      {
        error: "0.001",
        weights: "0.00004",
        drift: "0.000058",
        buoyancy: "0.00133",
        eccentricity: "0.000087",
        eccentricityDigits: 2,
      },
      {
        error: "0.0013",
        weights: "0.000062",
        drift: "0.000089",
        buoyancy: "0.00196",
        eccentricity: "0.000127",
        eccentricityDigits: 3,
      },
    ];
    published.forEach((row, index) => {
      expect(rows[index]?.value).toBe(row.error);
      expect(significant(budgetOf(index, "dI_dig0"), 2)).toBe("0.000029");
      expect(significant(budgetOf(index, "dI_digL"), 2)).toBe("0.000029");
      expect(significant(budgetOf(index, "m_c"), 2)).toBe(row.weights);
      expect(significant(budgetOf(index, "dm_D"), 2)).toBe(row.drift);
      expect(significant(budgetOf(index, "dm_B"), 3)).toBe(row.buoyancy);
      expect(
        significant(budgetOf(index, "dI_ecc"), row.eccentricityDigits),
      ).toBe(row.eccentricity);
      expect(significant(budgetOf(index, "dI_rep"), 3)).toBe("0.000114");
    });
  });

  it("combines them into the guide's u(E), and takes k from the dominant buoyancy term as cg-18 B4 prescribes", () => {
    const published = [
      {
        combined: "0.00134",
        studentFactor: "2.00",
        studentExpanded: "0.00268",
        expanded: "0.00222",
      },
      {
        combined: "0.00197",
        studentFactor: "2.00",
        studentExpanded: "0.00394",
        expanded: "0.00326",
      },
    ];
    const dominant = Array.isArray(before?.dominantDistribution)
      ? before.dominantDistribution
      : [];
    published.forEach((row, index) => {
      expect(significant(rows[index]?.combinedStandardUncertainty, 3)).toBe(
        row.combined,
      );
      expect(dominant[index]).toMatchObject({
        quantity: "dm_B",
        distribution: "rectangular",
        probability: "0.9545",
      });
      expect(significant(dominant[index]?.studentT.coverageFactor, 3)).toBe(
        row.studentFactor,
      );
      expect(
        significant(dominant[index]?.studentT.expandedUncertainty, 3),
      ).toBe(row.studentExpanded);
      expect(significant(rows[index]?.coverageFactor, 3)).toBe("1.65");
      expect(significant(rows[index]?.expandedUncertainty, 3)).toBe(
        row.expanded,
      );
    });
  });

  it("sums the weights' standard uncertainties, where a sum of squares would understate them", () => {
    const quadrature = Math.hypot(0.000025, 0.000015);
    const stated = Number(budgetOf(0, "m_c"));
    expect(stated).toBeCloseTo(0.00004, 12);
    expect(stated / quadrature).toBeGreaterThan(1.37);
  });

  it("takes each point's repeatability from the repeatability test, for the mean of its three readings", () => {
    const line = rows[0]?.budget.find((entry) => entry.symbol === "dI_rep");
    expect(line?.degreesOfFreedom).toBe("4");
  });
});

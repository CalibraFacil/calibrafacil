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

function at(values: unknown, index: number): unknown {
  return Array.isArray(values) ? values[index] : values;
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
        leitura_1: "100.0006",
        leitura_2: "100.0003",
        leitura_3: "100.0005",
        leitura_4: "100.0004",
        leitura_5: "100.0005",
        apos_leitura_1: "100.0006",
        apos_leitura_2: "100.0003",
        apos_leitura_3: "100.0005",
        apos_leitura_4: "100.0004",
        apos_leitura_5: "100.0005",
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

describe("the mass-balance budget reproduces EURAMET cg-18 v4.0 Appendix H1/A, option 1", () => {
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

  it("states each contribution as the guide's table prints it", () => {
    const outputs = execution?.outputs ?? {};
    expect(significant(outputs.u_resolucao_zero, 2)).toBe("0.000029");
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
      expect(significant(at(outputs.u_resolucao, index), 2)).toBe("0.000029");
      expect(at(outputs.erro_indicacao_antes, index)).toBe(row.error);
      expect(significant(at(outputs.u_incerteza_pesos, index), 2)).toBe(
        row.weights,
      );
      expect(significant(at(outputs.u_deriva, index), 2)).toBe(row.drift);
      expect(significant(at(outputs.u_empuxo, index), 3)).toBe(row.buoyancy);
      expect(
        significant(
          at(outputs.u_excentricidade_antes, index),
          row.eccentricityDigits,
        ),
      ).toBe(row.eccentricity);
      expect(
        significant(at(outputs.u_repetibilidade_indicacao_antes, index), 3),
      ).toBe("0.000114");
    });
  });

  it("combines them into the guide's u(E), k and U(E)", () => {
    const outputs = execution?.outputs ?? {};
    const published = [
      { combined: "0.00134", factor: "2.00", expanded: "0.00268" },
      { combined: "0.00197", factor: "2.00", expanded: "0.00394" },
    ];
    published.forEach((row, index) => {
      expect(significant(at(outputs.u_combinada_antes, index), 3)).toBe(
        row.combined,
      );
      expect(significant(at(outputs.fator_k_antes, index), 3)).toBe(row.factor);
      expect(significant(at(outputs.incerteza_expandida_antes, index), 3)).toBe(
        row.expanded,
      );
    });
  });

  it("sums the weights' standard uncertainties, where a sum of squares would understate them", () => {
    const outputs = execution?.outputs ?? {};
    const quadrature = Math.hypot(0.000025, 0.000015);
    const stated = Number(at(outputs.u_incerteza_pesos, 0));
    expect(stated).toBeCloseTo(0.00004, 12);
    expect(stated / quadrature).toBeGreaterThan(1.37);
  });
});

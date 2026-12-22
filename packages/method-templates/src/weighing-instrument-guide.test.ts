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

import { TEMPLATE_REGISTRY } from "./index";

const engine = await loadMathEngine();
const template = TEMPLATE_REGISTRY["weighing-instrument"];

function significant(value: unknown, digits: number): string {
  const exact = typeof value === "string" ? parseDecimal(value) : null;
  if (exact === null) throw new Error(`not decimal text: ${String(value)}`);
  return plainDecimalText(roundToSignificantDigits(exact, digits, "half-even"));
}

const H1_REPEATABILITY = {
  carga: "100 g",
  leitura_1: "100.0006",
  leitura_2: "100.0003",
  leitura_3: "100.0005",
  leitura_4: "100.0004",
  leitura_5: "100.0005",
};

const H1_ECCENTRICITY = [
  { posicao: "Frente à esquerda", indicacao: "100.0004" },
  { posicao: "Atrás à esquerda", indicacao: "100.0005" },
  { posicao: "Atrás à direita", indicacao: "100.0007" },
  { posicao: "Frente à direita", indicacao: "100.0005" },
];

function point(load: string, reference: string, indication: string) {
  return {
    carga_nominal: load,
    m_ref: reference,
    indicacao: indication,
    incerteza_padrao: "0",
    k_referencia: "2",
    resolucao: "0.0001",
    u_empuxo: "0",
    u_deriva: "0",
  };
}

describe("the weighing template on the zero-load column of EURAMET cg-18 v4.0 Appendix H1 (H1.3/A)", () => {
  const compiled = compileMethodDraft(template.buildDraft(), { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const execution = executeCompiledMethod(
    compiled.method,
    {
      inputs: {
        pontos_pesagem: [
          point("0", "0", "0"),
          point("100", "99.9999", "100.0006"),
        ],
        repetibilidade: [H1_REPEATABILITY],
        excentricidade: H1_ECCENTRICITY,
        indicacao_centro: "100.0006",
        carga_excentricidade: "100",
      },
    },
    { engine },
  );
  const model = execution.measurementModelResults.find(
    (entry) => entry.key === "erro_indicacao",
  );
  const rows = model && Array.isArray(model.result) ? model.result : [];
  const budgetOf = (row: number, symbol: string) =>
    rows[row]?.budget.find((line) => line.symbol === symbol)
      ?.standardUncertainty;

  it("takes only the zero rounding and the repeatability at zero load: u 0.000118 g, ν 4, k 2.87, U 0.00034 g", () => {
    expect(execution.ok).toBe(true);
    expect(rows[0]?.value).toBe("0");
    expect(significant(budgetOf(0, "dI_rep"), 3)).toBe("0.000114");
    expect(significant(budgetOf(0, "dI_dig0"), 2)).toBe("0.000029");
    expect(budgetOf(0, "dI_digL")).toBe("0");
    expect(budgetOf(0, "dI_ecc")).toBe("0");
    expect(significant(rows[0]?.combinedStandardUncertainty, 3)).toBe(
      "0.000118",
    );
    expect(significant(rows[0]?.effectiveDegreesOfFreedom, 3)).toBe("4.53");
    expect(significant(rows[0]?.coverageFactor, 3)).toBe("2.87");
    expect(significant(rows[0]?.expandedUncertainty, 2)).toBe("0.00034");
  });

  it("keeps the load rounding at a loaded point, as the guide's table does", () => {
    expect(significant(budgetOf(1, "dI_digL"), 2)).toBe("0.000029");
    expect(significant(budgetOf(1, "dI_ecc"), 2)).toBe("0.000058");
  });
});

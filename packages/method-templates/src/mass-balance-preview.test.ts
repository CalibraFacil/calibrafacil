import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  type MethodEngine,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

import { buildDraft } from "./templates/mass-balance";

const NOMINALS = [
  "1",
  "2",
  "5",
  "10",
  "20",
  "50",
  "100",
  "200",
  "500",
  "1000",
  "2000",
  "5000",
];

function indicationRows(count: number) {
  return Array.from(
    { length: count },
    (_, index) => NOMINALS[index] ?? String(index + 1),
  ).map((nominal, index) => ({
    carga_nominal: nominal,
    valor_padrao: nominal,
    composicao: `peso ${nominal} g`,
    divisao: "0.001",
    incerteza_padrao_pesos: "0.0001",
    efeito_empuxo: "0.00001",
    deriva_pesos: "0.00005",
    antes_leitura_1: `${nominal}.00${index % 3}`,
    antes_leitura_2: `${nominal}.001`,
    antes_leitura_3: `${nominal}.002`,
    apos_leitura_1: `${nominal}.000`,
    apos_leitura_2: `${nominal}.001`,
    apos_leitura_3: `${nominal}.000`,
  }));
}

function inputs(points: number) {
  return {
    pontos_indicacao: indicationRows(points),
    repetibilidade: [
      {
        condicao: "meia carga",
        leitura_1: "100.001",
        leitura_2: "100.002",
        leitura_3: "100.000",
        leitura_4: "100.001",
        leitura_5: "100.003",
        apos_leitura_1: "100.000",
        apos_leitura_2: "100.001",
        apos_leitura_3: "100.000",
        apos_leitura_4: "100.001",
        apos_leitura_5: "100.000",
      },
      {
        condicao: "carga máxima",
        leitura_1: "200.002",
        leitura_2: "200.001",
        leitura_3: "200.003",
        leitura_4: "200.002",
        leitura_5: "200.004",
        apos_leitura_1: "200.001",
        apos_leitura_2: "200.000",
        apos_leitura_3: "200.001",
        apos_leitura_4: "200.002",
        apos_leitura_5: "200.001",
      },
    ],
    excentricidade: ["A", "B", "C", "D", "E"].map((posicao, index) => ({
      posicao,
      antes: `100.00${index}`,
      apos: `100.00${index % 2}`,
    })),
    divisao_zero: "0.001",
    carga_excentricidade: "100",
  };
}

const loaded = await loadMathEngine();

function counting(engine: MethodEngine) {
  const counter = { calls: 0 };
  const wrapped: MethodEngine = {
    identity: engine.identity,
    batch: (requests) => {
      counter.calls += 1;
      return engine.batch(requests);
    },
  };
  return { counter, engine: wrapped };
}

describe("mass-balance template on the 1.0 engine", () => {
  const compiled = compileMethodDraft(buildDraft({ methodId: 6, version: 1 }), {
    engine: loaded,
  });

  it("compiles with one engine call for the normal coverage factor and one for every formula check", () => {
    const { counter, engine } = counting(loaded);
    const result = compileMethodDraft(buildDraft({ methodId: 6, version: 1 }), {
      engine,
    });
    expect(result.ok).toBe(true);
    expect(counter.calls).toBe(2);
  });

  it("evaluates every formula of eight points in one worksheet", () => {
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const { counter, engine } = counting(loaded);
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: inputs(8) },
      { engine },
    );
    expect(execution.diagnostics).toEqual([]);
    expect(execution.ok).toBe(true);
    expect(counter.calls).toBe(1);
    expect(execution.calls).toHaveLength(1);
    expect(execution.outputs.maior_desvio_excentricidade_antes).toBe("0.002");
    const eccentricity = execution.outputs.u_excentricidade_antes;
    expect(
      Array.isArray(eccentricity) ? eccentricity.slice(0, 2) : null,
    ).toEqual([
      "0.00001154700538379251529018297561003915",
      "0.0000230940107675850305803659512200783",
    ]);
    const errors = execution.outputs.erro_indicacao_antes;
    expect(Array.isArray(errors) ? errors.length : 0).toBe(8);
  });

  it("keeps the number of engine calls independent of the number of points", () => {
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    for (const points of [1, 4, 8]) {
      const { counter, engine } = counting(loaded);
      const execution = executeCompiledMethod(
        compiled.method,
        { inputs: inputs(points) },
        { engine },
      );
      expect(execution.ok, `${points} points`).toBe(true);
      expect(counter.calls, `${points} points`).toBe(1);
    }
  });

  it("splits a worksheet beyond the engine's step limit into consecutive calls", () => {
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const { counter, engine } = counting(loaded);
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: inputs(200) },
      { engine },
    );
    expect(execution.diagnostics).toEqual([]);
    expect(execution.ok).toBe(true);
    expect(counter.calls).toBe(2);
    const reference = executeCompiledMethod(
      compiled.method,
      { inputs: { ...inputs(200), pontos_indicacao: indicationRows(8) } },
      { engine: loaded },
    );
    const split = execution.outputs.u_excentricidade_antes;
    expect(Array.isArray(split) ? split.slice(0, 8) : null).toEqual(
      reference.outputs.u_excentricidade_antes,
    );
  }, 60_000);

  it("reports an operator's missing reading as awaiting input, not as an error of the method", async () => {
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const { isAwaitingInput } =
      await import("@calibra-facil/method-definition");
    const rows = indicationRows(2);
    const [first, second] = rows;
    if (!first || !second) throw new Error("rows");
    const { antes_leitura_2: _missing, ...partial } = first;
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: { ...inputs(2), pontos_indicacao: [partial, second] } },
      { engine: loaded },
    );
    const failures = execution.diagnostics.filter(
      (item) => item.code === "ROW_FORMULA_PREVIEW_FAILED",
    );
    expect(failures.length).toBeGreaterThan(0);
    expect(failures.every((item) => isAwaitingInput(item))).toBe(true);
    expect(failures.map((item) => item.path)).toContain(
      "formulas.media_indicacao_antes.0",
    );
  });
});

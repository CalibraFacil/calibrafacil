import { formatNumber } from "@calibra-facil/shared/format";
import { isRecord } from "@calibra-facil/shared/record";

const DEFAULT_COVERAGE_PROBABILITY = 0.95;

export type CoverageRowFacts = {
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
};

const BASE =
  "A incerteza de medição relatada é a incerteza expandida, obtida " +
  "multiplicando-se a incerteza padrão combinada pelo fator de abrangência k";

function uniqueNonNull(
  values: ReadonlyArray<string | null | undefined>,
): string[] {
  return [
    ...new Set(
      values.filter(
        (value): value is string => value !== null && value !== undefined,
      ),
    ),
  ];
}

export function formatCoveragePercent(probability: number): string {
  return formatNumber(Math.round(probability * 10000) / 100, {
    maxDecimals: 2,
  });
}

export type FrozenCoverageProbability =
  | { kind: "recorded"; value: number }
  | { kind: "unrecorded" }
  | { kind: "conflict" };

export function frozenCoverageProbability(
  results: Record<string, unknown> | null | undefined,
): FrozenCoverageProbability {
  const compiled = results?.__compiledExecution;
  if (!isRecord(compiled)) return { kind: "unrecorded" };
  const models = compiled.measurementModelResults;
  if (!Array.isArray(models)) return { kind: "unrecorded" };

  const found = new Set<number>();
  for (const model of models) {
    if (!isRecord(model)) continue;
    const entries = Array.isArray(model.result) ? model.result : [model.result];
    for (const entry of entries) {
      if (!isRecord(entry)) continue;
      const probability = entry.coverageProbability;
      if (
        typeof probability === "number" &&
        Number.isFinite(probability) &&
        probability > 0 &&
        probability < 1
      ) {
        found.add(probability);
      }
    }
  }
  if (found.size === 0) return { kind: "unrecorded" };
  const [only] = [...found];
  return found.size === 1 && only !== undefined
    ? { kind: "recorded", value: only }
    : { kind: "conflict" };
}

export function buildCoverageStatement(params: {
  rows: readonly CoverageRowFacts[];
  probability: FrozenCoverageProbability;
}): string {
  const probability =
    params.probability.kind === "conflict"
      ? "registrada para cada ponto no cálculo"
      : `de aproximadamente ${formatCoveragePercent(
          params.probability.kind === "recorded"
            ? params.probability.value
            : DEFAULT_COVERAGE_PROBABILITY,
        )} %`;
  const ending = `uma probabilidade de abrangência ${probability}.`;
  const factors = uniqueNonNull(params.rows.map((row) => row.coverageFactor));
  const dofs = uniqueNonNull(
    params.rows.map((row) => row.effectiveDegreesOfFreedom),
  );

  const someMissingFactor = params.rows.some(
    (row) => row.coverageFactor === null || row.coverageFactor === undefined,
  );
  const someMissingDof = params.rows.some(
    (row) =>
      row.effectiveDegreesOfFreedom === null ||
      row.effectiveDegreesOfFreedom === undefined,
  );

  if (factors.length === 0) {
    return `${BASE}, indicado para cada ponto na tabela de resultados, correspondendo a ${ending}`;
  }

  if (factors.length > 1 || someMissingFactor) {
    const finiteDof = dofs.some((dof) => dof !== "∞");
    return finiteDof
      ? `${BASE}, indicado para cada ponto na tabela de resultados, o qual ` +
          "para uma distribuição t com os graus de liberdade efetivos ν(eff) " +
          `indicados na tabela de resultados corresponde a ${ending}`
      : `${BASE}, indicado para cada ponto na tabela de resultados, o qual ` +
          `corresponde a ${ending}`;
  }

  const [k] = factors;
  if (k === "2,00") {
    return `${BASE} = ${k}, o qual para uma distribuição normal corresponde a ${ending}`;
  }

  if (dofs.length === 0) {
    return `${BASE} = ${k}, o qual para uma distribuição t corresponde a ${ending}`;
  }
  const [dof] = dofs;
  if (dofs.length === 1 && !someMissingDof && dof === "∞") {
    return (
      `${BASE} = ${k}, com ν(eff) = ∞ graus de liberdade efetivos, o qual ` +
      `para uma distribuição normal corresponde a ${ending}`
    );
  }
  if (dofs.length === 1 && !someMissingDof) {
    return (
      `${BASE} = ${k}, o qual para uma distribuição t com ν(eff) = ${dof} ` +
      `graus de liberdade efetivos corresponde a ${ending}`
    );
  }
  return (
    `${BASE} = ${k}, o qual para uma distribuição t com os graus de ` +
    "liberdade efetivos ν(eff) indicados para cada ponto na tabela de " +
    `resultados corresponde a ${ending}`
  );
}

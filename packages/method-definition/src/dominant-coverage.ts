import type {
  DecimalText,
  Diagnostic,
  MathEngineRequest,
  ModelInput,
  ModelResult,
} from "@calibra-facil/math-engine";
import { compareDecimalText } from "@calibra-facil/shared/decimal";

import type { MethodEngine } from "./engine";
import type { DominantDistributionCoverage, EngineCallRecord } from "./types";
import { recordCall } from "./worksheet";

type DominantDiagnostic = Extract<
  Diagnostic,
  { code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION" }
>;

const NORMAL = "Infinity";

const USUAL_PROBABILITY = "0.95";
const FEWEST_ENLARGED = { usual: "2", below: "7" } as const;

const SMALLEST_U_SHAPED_RATIO = "0.01";

export type DominantModel = {
  readonly request: ModelInput;
  readonly result: ModelResult;
  readonly taken: DominantDistributionCoverage["taken"];
};

type RestTerm = {
  readonly symbol: string;
  readonly share: DecimalText;
  readonly degreesOfFreedom: string;
  readonly added: boolean;
};

type Rest = {
  readonly terms: readonly RestTerm[];
  readonly together: boolean;
  readonly allAdded: boolean;
};

type Pending = {
  readonly index: number;
  readonly model: DominantModel;
  readonly diagnostic: DominantDiagnostic;
  readonly probability: DecimalText;
  readonly own: DecimalText;
  readonly rest: Rest;
};

function dominantDiagnosticOf(result: ModelResult): DominantDiagnostic | null {
  for (const item of result.diagnostics) {
    if (item.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION") return item;
  }
  return null;
}

export function enlargedFrom(probability: string): string {
  return compareDecimalText(probability, USUAL_PROBABILITY) >= 0
    ? FEWEST_ENLARGED.usual
    : FEWEST_ENLARGED.below;
}

function restOf(
  request: ModelInput,
  result: ModelResult,
  dominant: string,
  probability: string,
): Rest {
  const fewest = enlargedFrom(probability);
  const others = result.budget.flatMap((entry) =>
    entry.symbol === dominant || entry.share === null || entry.share === "0"
      ? []
      : [{ ...entry, share: entry.share }],
  );
  const finite = others.filter((entry) => entry.degreesOfFreedom !== NORMAL);
  const term = (
    entry: Pick<RestTerm, "symbol" | "share" | "degreesOfFreedom">,
  ): RestTerm => ({
    symbol: entry.symbol,
    share: entry.share,
    degreesOfFreedom: entry.degreesOfFreedom,
    added: compareDecimalText(entry.degreesOfFreedom, fewest) < 0,
  });
  const related = new Set(
    (request.relationships ?? []).flatMap((item) => [...item.between]),
  );
  if (finite.some((entry) => related.has(entry.symbol))) {
    const least = term(
      finite.reduce((lowest, entry) =>
        compareDecimalText(entry.degreesOfFreedom, lowest.degreesOfFreedom) < 0
          ? entry
          : lowest,
      ),
    );
    return { terms: [least], together: true, allAdded: least.added };
  }
  const terms = finite.map(term);
  return {
    terms,
    together: false,
    allAdded: terms.length === others.length && terms.every((t) => t.added),
  };
}

type FactorRequest = Extract<
  MathEngineRequest,
  { op: "statistics.coverageFactor" }
>;

function factorRequest(
  probability: string,
  degreesOfFreedom: string,
): FactorRequest {
  return {
    op: "statistics.coverageFactor",
    input: {
      coverageProbability: probability,
      degreesOfFreedom,
      degreesOfFreedomRule:
        degreesOfFreedom !== NORMAL &&
        compareDecimalText(degreesOfFreedom, "1") < 0
          ? "fractional"
          : "truncated",
    },
  };
}

function factorKey(probability: string, degreesOfFreedom: string): string {
  return `${probability}|${degreesOfFreedom}`;
}

function quantilesOf(
  engine: MethodEngine,
  pending: readonly Pending[],
  calls: EngineCallRecord[],
): Map<string, DecimalText> {
  const wanted = new Map<string, FactorRequest>();
  for (const item of pending) {
    for (const degreesOfFreedom of [
      NORMAL,
      ...item.rest.terms.map((term) => term.degreesOfFreedom),
    ]) {
      wanted.set(
        factorKey(item.probability, degreesOfFreedom),
        factorRequest(item.probability, degreesOfFreedom),
      );
    }
  }
  const keys = [...wanted.keys()];
  const quantiles = new Map<string, DecimalText>();
  if (keys.length === 0) return quantiles;
  engine.batch([...wanted.values()]).forEach((outcome, position) => {
    recordCall(calls, "statistics.coverageFactor", outcome);
    const key = keys[position];
    if (outcome.ok && key !== undefined) {
      quantiles.set(key, outcome.result.coverageFactor);
    }
  });
  return quantiles;
}

type StepsRequest = Extract<MathEngineRequest, { op: "formula.evaluateSteps" }>;

function restRequest(
  item: Pending,
  quantiles: ReadonlyMap<string, DecimalText>,
  z: DecimalText,
): StepsRequest | null {
  const values: Record<string, DecimalText> = {
    r: item.diagnostic.params.ratio,
  };
  const added: string[] = [];
  const variance: string[] = ["r^2"];
  for (const [i, term] of item.rest.terms.entries()) {
    const t = quantiles.get(factorKey(item.probability, term.degreesOfFreedom));
    if (t === undefined) return null;
    values[`t${i}`] = t;
    if (item.rest.together) {
      if (term.added) added.push(`t${i}*r`);
      else {
        values.z = z;
        variance.push(`r^2*((t${i}/z)^2-1)`);
      }
      continue;
    }
    values[`s${i}`] = term.share;
    if (term.added) {
      added.push(`t${i}*sqrt((1+r^2)*s${i})`);
      if (!item.rest.allAdded) variance.push(`-(1+r^2)*s${i}`);
      continue;
    }
    values.z = z;
    variance.push(`(1+r^2)*s${i}*((t${i}/z)^2-1)`);
  }
  return {
    op: "formula.evaluateSteps",
    input: {
      values,
      steps: [
        {
          name: "m",
          formula: item.rest.allAdded
            ? "0"
            : `sqrt(max(0,${variance.join("+")}))`,
        },
        { name: "a", formula: added.length === 0 ? "0" : added.join("+") },
      ],
    },
  };
}

type Combined = {
  readonly item: Pending;
  readonly ratio: DecimalText;
  readonly added: DecimalText;
  readonly normal: DecimalText;
};

function stepValuesOf(
  outcome: ReturnType<MethodEngine["batch"]>[number] | undefined,
): Map<string, DecimalText> {
  const values = new Map<string, DecimalText>();
  if (!outcome?.ok || !("steps" in outcome.result)) return values;
  for (const step of outcome.result.steps) {
    if ("value" in step) values.set(step.name, step.value);
  }
  return values;
}

function combinedRests(
  engine: MethodEngine,
  pending: readonly Pending[],
  quantiles: ReadonlyMap<string, DecimalText>,
  calls: EngineCallRecord[],
): Combined[] {
  const asked = pending.flatMap((item) => {
    const normal = quantiles.get(factorKey(item.probability, NORMAL));
    if (normal === undefined) return [];
    const request = restRequest(item, quantiles, normal);
    return request === null ? [] : [{ item, request, normal }];
  });
  if (asked.length === 0) return [];
  return engine
    .batch(asked.map((entry) => entry.request))
    .flatMap((outcome, position) => {
      recordCall(calls, "formula.evaluateSteps", outcome);
      const question = asked[position];
      const values = stepValuesOf(outcome);
      const ratio = values.get("m");
      const added = values.get("a");
      return question === undefined ||
        ratio === undefined ||
        added === undefined
        ? []
        : [{ item: question.item, normal: question.normal, ratio, added }];
    });
}

function convolutionIsAsked(combined: Combined): boolean {
  return (
    combined.ratio === "0" ||
    combined.item.diagnostic.params.distribution !== "uShaped" ||
    compareDecimalText(combined.ratio, SMALLEST_U_SHAPED_RATIO) >= 0
  );
}

function convolutionFactors(
  engine: MethodEngine,
  combined: readonly Combined[],
  calls: EngineCallRecord[],
): Map<Combined, DecimalText> {
  const factors = new Map<Combined, DecimalText>();
  const asked = combined.filter(convolutionIsAsked);
  if (asked.length === 0) return factors;
  engine
    .batch(
      asked.map((entry) => ({
        op: "statistics.dominantCoverageFactor" as const,
        input: {
          distribution: entry.item.diagnostic.params.distribution,
          coverageProbability: entry.item.probability,
          ratio: entry.ratio,
        },
      })),
    )
    .forEach((outcome, position) => {
      recordCall(calls, "statistics.dominantCoverageFactor", outcome);
      const entry = asked[position];
      if (outcome.ok && entry !== undefined) {
        factors.set(entry, outcome.result.convolutionCoverageFactor);
      }
    });
  return factors;
}

function finalRequest(
  entry: Combined,
  factor: DecimalText | undefined,
): StepsRequest {
  const { item } = entry;
  const values: Record<string, DecimalText> = {
    r: item.diagnostic.params.ratio,
    a: entry.added,
    m: entry.ratio,
  };
  if (factor !== undefined) {
    values.c = factor;
    return {
      op: "formula.evaluateSteps",
      input: {
        values,
        steps: [{ name: "k", formula: "(c*sqrt(1+m^2)+a)/sqrt(1+r^2)" }],
      },
    };
  }
  values.c = item.own;
  values.z = entry.normal;
  return {
    op: "formula.evaluateSteps",
    input: {
      values,
      steps: [{ name: "k", formula: "(c+z*m+a)/sqrt(1+r^2)" }],
    },
  };
}

function annotation(
  item: Omit<Pending, "index" | "own">,
  coverageFactor: DecimalText,
): DominantDistributionCoverage {
  const { result, taken } = item.model;
  return {
    taken,
    probability: item.probability,
    quantity: item.diagnostic.params.quantity,
    distribution: item.diagnostic.params.distribution,
    share: item.diagnostic.params.share,
    ratio: item.diagnostic.params.ratio,
    coverageFactor,
    enlargedQuantities: item.rest.terms.map((term) => term.symbol),
    studentT: {
      coverageFactor: result.coverageFactor,
      coverageDegreesOfFreedom: result.coverageDegreesOfFreedom ?? NORMAL,
      expandedUncertainty: result.expandedUncertainty,
    },
  };
}

export function dominantCoverages(
  engine: MethodEngine,
  models: readonly DominantModel[],
  calls: EngineCallRecord[],
): (DominantDistributionCoverage | null)[] {
  const answers: (DominantDistributionCoverage | null)[] = models.map(
    () => null,
  );
  const pending: Pending[] = [];
  models.forEach((model, index) => {
    const { request, result } = model;
    const diagnostic = dominantDiagnosticOf(result);
    const probability = result.coverageProbability;
    const own = diagnostic?.params.coverageFactor;
    if (!diagnostic || probability === undefined || own === undefined) return;
    const rest = restOf(
      request,
      result,
      diagnostic.params.quantity,
      probability,
    );
    const stated = diagnostic.params.convolutionCoverageFactor;
    if (rest.terms.length === 0 && stated !== undefined) {
      answers[index] = annotation(
        { model, diagnostic, probability, rest },
        stated,
      );
      return;
    }
    pending.push({ index, model, diagnostic, probability, own, rest });
  });
  if (pending.length === 0) return answers;
  const quantiles = quantilesOf(engine, pending, calls);
  const combined = combinedRests(engine, pending, quantiles, calls);
  if (combined.length === 0) return answers;
  const factors = convolutionFactors(engine, combined, calls);
  engine
    .batch(combined.map((entry) => finalRequest(entry, factors.get(entry))))
    .forEach((outcome, position) => {
      recordCall(calls, "formula.evaluateSteps", outcome);
      const entry = combined[position];
      const k = stepValuesOf(outcome).get("k");
      if (entry !== undefined && k !== undefined) {
        answers[entry.item.index] = annotation(entry.item, k);
      }
    });
  return answers;
}

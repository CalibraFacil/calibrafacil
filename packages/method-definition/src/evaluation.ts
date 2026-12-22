import type { MethodDiagnosticCode } from "./diagnostic-codes";
import {
  canonicalDecimalText,
  type DecimalText,
  type JointInput,
  type JointQuantity,
  type JointResult,
  type MeasurandResult,
  type ModelInput,
  type ModelResult,
  type Quantity,
  type Relationship,
  type TypeAStatedSource,
  type TypeBSource,
  type UncertaintySource,
} from "@calibra-facil/math-engine";
import { errorDiagnostic } from "./diagnostics";
import { dominantFactorAdmitted } from "./dominant-coverage";
import {
  engineFailureOf,
  type EngineFailure,
  type MethodEngine,
} from "./engine";
import {
  meanText,
  renameIdentifiers,
  squaredDeviationsText,
  standardDeviationText,
  sumText,
} from "./expression";
import type { EvaluationValues } from "./inputs";
import { linkTargets } from "./links";
import { isActive } from "./plan";
import {
  consequenceOf,
  missingFailure,
  ownFailure,
  recordCall,
  runWorksheet,
  type StepFailure,
  type StepOutcome,
  type WorksheetStep,
} from "./worksheet";
import type {
  CalibrationPhaseSnapshot,
  CompiledBound,
  CompiledMeasurementModelDefinition,
  CompiledMethod,
  CompiledQuantity,
  CompiledValue,
  DominantDistributionCoverage,
  EngineCallRecord,
  JointModelResult,
  MethodDiagnostic,
  PlanJointGroup,
  PlanListItem,
  PlanReference,
  PlanSeries,
  PlanStep,
} from "./types";

const PARTIAL_TERMS = 64;
const INLINE_MEAN_TERMS = 8;

export type ModelOutcome =
  | {
      readonly ok: true;
      readonly result: ModelResult;
      readonly request: ModelInput;
      readonly dominant?: DominantDistributionCoverage;
    }
  | { readonly ok: false; readonly failure: StepFailure };

export type PlanEvaluation = {
  readonly steps: ReadonlyMap<string, StepOutcome>;
  readonly models: ReadonlyMap<string, readonly ModelOutcome[]>;
  readonly joint: readonly JointModelResult[];
  readonly criterionSteps: ReadonlyMap<string, StepOutcome>;
  readonly rowCounts: ReadonlyMap<string, number>;
  readonly missingTables: ReadonlySet<string>;
  readonly calls: EngineCallRecord[];
};

type Layout = {
  readonly tableIndex: ReadonlyMap<string, number>;
  readonly values: EvaluationValues;
};

export function rowName(tableIndex: number, row: number, name: string): string {
  return `_t${tableIndex}r${row}_${name}`;
}

function cellName(tableIndex: number, row: number, column: string): string {
  return `_t${tableIndex}r${row}c_${column}`;
}

function countName(tableIndex: number, column: string): string {
  return `_t${tableIndex}n_${column}`;
}

function observationName(index: number, input: string): string {
  return `_o${index}_${input}`;
}

export function methodNameOf(worksheetName: string): string {
  const row = /^_t[0-9]+r[0-9]+c?_(.+)$/.exec(worksheetName);
  if (row?.[1]) return methodNameOf(row[1]);
  const count = /^_t[0-9]+n_(.+)$/.exec(worksheetName);
  if (count?.[1]) return count[1];
  const observation = /^_o[0-9]+_(.+)$/.exec(worksheetName);
  if (observation?.[1]) return observation[1];
  const helper = /^_(?:[pq][0-9]+|m)_(.+)$/.exec(worksheetName);
  if (helper?.[1]) return methodNameOf(helper[1]);
  return worksheetName;
}

function tableIndexOf(layout: Layout, table: string): number {
  const index = layout.tableIndex.get(table);
  if (index === undefined) throw new Error(`unknown table ${table}`);
  return index;
}

function rowsOf(layout: Layout, table: string): number {
  return layout.values.tables.get(table)?.rows.length ?? 0;
}

function countOf(layout: Layout, table: string, column: string): DecimalText {
  const rows = layout.values.tables.get(table)?.rows ?? [];
  const count = rows.filter((row) => row.has(column)).length;
  const text = canonicalDecimalText(String(count));
  if (text === undefined) throw new Error(`count ${count} is not decimal text`);
  return text;
}

type ResolvedName =
  | {
      readonly kind: "value";
      readonly name: string;
      readonly value?: DecimalText;
    }
  | { readonly kind: "step"; readonly name: string };

function resolveName(
  layout: Layout,
  reference: PlanReference,
  row: number | undefined,
): ResolvedName {
  switch (reference.kind) {
    case "value":
      return {
        kind: "value",
        name: reference.name,
        ...valueField(layout.values.scalars.get(reference.name)),
      };
    case "count": {
      const index = tableIndexOf(layout, reference.table);
      return {
        kind: "value",
        name: countName(index, reference.column),
        value: countOf(layout, reference.table, reference.column),
      };
    }
    case "cell": {
      if (row === undefined) throw new Error("a cell outside a row");
      const index = tableIndexOf(layout, reference.table);
      return {
        kind: "value",
        name: cellName(index, row, reference.column),
        ...valueField(
          layout.values.tables
            .get(reference.table)
            ?.rows[row]?.get(reference.column),
        ),
      };
    }
    case "step":
      return { kind: "step", name: reference.name };
    case "rowStep": {
      if (row === undefined) throw new Error("a row step outside a row");
      return {
        kind: "step",
        name: rowName(
          tableIndexOf(layout, reference.table),
          row,
          reference.name,
        ),
      };
    }
    case "model":
      return { kind: "step", name: reference.name };
  }
}

function valueField(value: DecimalText | undefined): { value?: DecimalText } {
  return value === undefined ? {} : { value };
}

function seriesNames(layout: Layout, series: PlanSeries): ResolvedName[] {
  switch (series.kind) {
    case "observations": {
      const values = layout.values.observations.get(series.input) ?? [];
      return values.map((value, index) => ({
        kind: "value",
        name: observationName(index, series.input),
        value,
      }));
    }
    case "column":
      return Array.from({ length: rowsOf(layout, series.table) }, (_, row) =>
        resolveName(
          layout,
          { kind: "cell", table: series.table, column: series.column },
          row,
        ),
      );
    case "rowSteps":
    case "rowModels": {
      const index = tableIndexOf(layout, series.table);
      return Array.from({ length: rowsOf(layout, series.table) }, (_, row) => ({
        kind: "step",
        name: rowName(index, row, series.name),
      }));
    }
  }
}

function emptySeriesName(layout: Layout, series: PlanSeries): string {
  switch (series.kind) {
    case "observations":
      return observationName(0, series.input);
    case "column":
      return cellName(tableIndexOf(layout, series.table), 0, series.column);
    default:
      return rowName(tableIndexOf(layout, series.table), 0, series.name);
  }
}

class StepCollector {
  readonly steps: WorksheetStep[] = [];
  private values = new Map<string, DecimalText>();
  private dependencies = new Set<string>();

  use(resolved: ResolvedName): string {
    if (resolved.kind === "value") {
      if (resolved.value !== undefined)
        this.values.set(resolved.name, resolved.value);
    } else {
      this.dependencies.add(resolved.name);
    }
    return resolved.name;
  }

  emit(name: string, formula: string): void {
    this.steps.push({
      name,
      formula,
      values: this.values,
      steps: [...this.dependencies],
    });
    this.values = new Map();
    this.dependencies = new Set();
  }

  emitHelper(name: string, formula: string, uses: readonly string[]): string {
    const values = new Map<string, DecimalText>();
    const dependencies: string[] = [];
    for (const used of uses) {
      const value = this.values.get(used);
      if (value !== undefined) values.set(used, value);
      else dependencies.push(used);
    }
    this.steps.push({ name, formula, values, steps: dependencies });
    this.dependencies.add(name);
    return name;
  }
}

function itemTerms(
  layout: Layout,
  item: PlanListItem,
  row: number | undefined,
  collector: StepCollector,
): string[] | "empty" {
  if (item.kind === "literal") return [`(${item.value})`];
  if (item.kind === "reference")
    return [collector.use(resolveName(layout, item.reference, row))];
  const names = seriesNames(layout, item.series);
  if (names.length === 0) {
    collector.use({
      kind: "value",
      name: emptySeriesName(layout, item.series),
    });
    return "empty";
  }
  return names.map((name) => collector.use(name));
}

function partialTerms(
  collector: StepCollector,
  prefix: "p" | "q",
  owner: string,
  terms: readonly string[],
  combine: (part: readonly string[]) => string,
): string[] {
  if (terms.length <= PARTIAL_TERMS) return [combine(terms)];
  const parts: string[] = [];
  for (let start = 0; start < terms.length; start += PARTIAL_TERMS) {
    const part = terms.slice(start, start + PARTIAL_TERMS);
    parts.push(
      collector.emitHelper(
        `_${prefix}${parts.length}_${owner}`,
        combine(part),
        part,
      ),
    );
  }
  return parts;
}

function aggregateFormula(
  step: Extract<PlanStep, { kind: "aggregate" }>,
  name: string,
  terms: readonly string[],
  collector: StepCollector,
): string {
  if (step.reduce === "first") return terms[0] ?? "";
  if (step.reduce === "count") return String(terms.length);
  if (step.reduce === "min" || step.reduce === "max") {
    const fn = step.reduce;
    const reduce = (part: readonly string[]) => `${fn}(${part.join(",")})`;
    const parts = partialTerms(collector, "p", name, terms, reduce);
    return parts.length === 1 ? (parts[0] ?? reduce(terms)) : reduce(parts);
  }
  const sums = partialTerms(collector, "p", name, terms, sumText);
  const mean = `(${sums.length === 1 ? (sums[0] ?? "") : sumText(sums)})/${terms.length}`;
  if (step.reduce === "mean") return mean;
  const meanTerm =
    terms.length <= INLINE_MEAN_TERMS
      ? `(${meanText(terms)})`
      : collector.emitHelper(`_m_${name}`, mean, sums);
  const squares = partialTerms(collector, "q", name, terms, (part) =>
    squaredDeviationsText(part, meanTerm),
  );
  return standardDeviationText(
    squares.length === 1 ? (squares[0] ?? "") : sumText(squares),
    terms.length,
    step.ddof,
  );
}

function instantiate(
  layout: Layout,
  steps: readonly PlanStep[],
  phases: CalibrationPhaseSnapshot | undefined,
): WorksheetStep[] {
  const collector = new StepCollector();
  for (const step of steps) {
    if (!isActive(step.activation, phases)) continue;
    const rows =
      step.scope.kind === "row"
        ? Array.from(
            { length: rowsOf(layout, step.scope.table) },
            (_, row) => row,
          )
        : [undefined];
    for (const row of rows) {
      const name =
        row === undefined || step.scope.kind !== "row"
          ? step.name
          : rowName(tableIndexOf(layout, step.scope.table), row, step.name);
      if (step.kind === "formula") {
        const formula = renameIdentifiers(step.formula, (identifier) => {
          const reference = step.references[identifier];
          if (reference === undefined) return identifier;
          return collector.use(resolveName(layout, reference, row));
        });
        collector.emit(name, formula);
        continue;
      }
      const terms: string[] = [];
      let empty = "";
      for (const item of step.items) {
        const itemResult = itemTerms(layout, item, row, collector);
        if (itemResult === "empty") {
          empty =
            item.kind === "series" ? emptySeriesName(layout, item.series) : "";
          continue;
        }
        terms.push(...itemResult);
      }
      const formula =
        terms.length === 0
          ? empty
          : aggregateFormula(step, name, terms, collector);
      collector.emit(name, formula);
    }
  }
  return collector.steps;
}

type ValueResolution =
  | { readonly ok: true; readonly value: DecimalText | "Infinity" }
  | { readonly ok: false; readonly failure: StepFailure };

function resolveValue(
  layout: Layout,
  value: CompiledValue,
  row: number | undefined,
  outcomes: ReadonlyMap<string, StepOutcome>,
): ValueResolution {
  if (value.kind === "decimal") return { ok: true, value: value.value };
  if (value.kind === "infinity") return { ok: true, value: "Infinity" };
  const resolved = resolveName(layout, value.reference, row);
  if (resolved.kind === "value") {
    return resolved.value === undefined
      ? { ok: false, failure: missingFailure(methodNameOf(resolved.name)) }
      : { ok: true, value: resolved.value };
  }
  const outcome = outcomes.get(resolved.name);
  if (outcome === undefined) {
    return { ok: false, failure: missingFailure(methodNameOf(resolved.name)) };
  }
  return outcome.ok
    ? { ok: true, value: outcome.value }
    : { ok: false, failure: consequenceOf(outcome.failure) };
}

class ModelInputBuilder {
  failure: StepFailure | undefined;

  constructor(
    private readonly layout: Layout,
    private readonly row: number | undefined,
    private readonly outcomes: ReadonlyMap<string, StepOutcome>,
  ) {}

  decimal(value: CompiledValue): string {
    const resolved = resolveValue(this.layout, value, this.row, this.outcomes);
    if (!resolved.ok) {
      this.failure ??= resolved.failure;
      return "0";
    }
    return resolved.value;
  }

  bound(bound: CompiledBound) {
    return bound.kind === "halfWidth"
      ? { halfWidth: this.decimal(bound.halfWidth) }
      : {
          limits: {
            lower: this.decimal(bound.lower),
            upper: this.decimal(bound.upper),
          },
        };
  }

  series(series: PlanSeries): string[] {
    return seriesNames(this.layout, series).map((resolved) => {
      if (resolved.kind === "value") {
        if (resolved.value === undefined) {
          this.failure ??= missingFailure(methodNameOf(resolved.name));
          return "0";
        }
        return resolved.value;
      }
      const outcome = this.outcomes.get(resolved.name);
      if (outcome === undefined) {
        this.failure ??= missingFailure(methodNameOf(resolved.name));
        return "0";
      }
      if (!outcome.ok) {
        this.failure ??= consequenceOf(outcome.failure);
        return "0";
      }
      return outcome.value;
    });
  }
}

function typeBSource(
  builder: ModelInputBuilder,
  quantity: CompiledQuantity,
): TypeBSource | undefined {
  const uncertainty = quantity.uncertainty;
  switch (uncertainty.kind) {
    case "standard":
      return "variance" in uncertainty
        ? { kind: "standard", variance: builder.decimal(uncertainty.variance) }
        : {
            kind: "standard",
            standardUncertainty: builder.decimal(
              uncertainty.standardUncertainty,
            ),
          };
    case "normal":
      return {
        kind: "normal",
        expandedUncertainty: builder.decimal(uncertainty.expandedUncertainty),
        coverageFactor: builder.decimal(uncertainty.coverageFactor),
      };
    case "custom":
      return {
        kind: "custom",
        divisor: builder.decimal(uncertainty.divisor),
        ...builder.bound(uncertainty.bound),
      };
    case "trapezoidal":
      return {
        kind: "trapezoidal",
        beta: builder.decimal(uncertainty.beta),
        ...builder.bound(uncertainty.bound),
      };
    case "curvilinearTrapezoid":
      return {
        kind: "curvilinearTrapezoid",
        limitHalfWidth: builder.decimal(uncertainty.limitHalfWidth),
        ...builder.bound(uncertainty.bound),
      };
    case "rectangular":
    case "triangular":
    case "uShaped":
      return { kind: uncertainty.kind, ...builder.bound(uncertainty.bound) };
    case "typeA":
      return undefined;
  }
}

function engineQuantity(
  builder: ModelInputBuilder,
  quantity: CompiledQuantity,
): Quantity {
  const common = {
    ...(quantity.degreesOfFreedom
      ? { degreesOfFreedom: builder.decimal(quantity.degreesOfFreedom) }
      : {}),
    ...(quantity.sensitivity
      ? { sensitivity: builder.decimal(quantity.sensitivity) }
      : {}),
    ...(quantity.unit ? { unit: quantity.unit } : {}),
    ...(quantity.label ? { metadata: { label: quantity.label } } : {}),
  };
  const estimate = quantity.estimate
    ? builder.decimal(quantity.estimate)
    : undefined;
  const uncertainty = quantity.uncertainty;
  if (uncertainty.kind === "typeA" && "spread" in uncertainty) {
    const averagedReadings = builder.decimal(uncertainty.averagedReadings);
    const spread = builder.decimal(uncertainty.spread.value);
    const degreesOfFreedom = quantity.degreesOfFreedom
      ? builder.decimal(quantity.degreesOfFreedom)
      : "Infinity";
    const source: TypeAStatedSource =
      uncertainty.spread.kind === "variance"
        ? { kind: "typeA", variance: spread, averagedReadings }
        : { kind: "typeA", standardDeviation: spread, averagedReadings };
    return {
      ...common,
      estimate: estimate ?? "0",
      degreesOfFreedom,
      uncertainty: source,
    };
  }
  if (uncertainty.kind === "typeA") {
    const source: UncertaintySource = {
      kind: "typeA",
      observations:
        uncertainty.observations.kind === "series"
          ? builder.series(uncertainty.observations.series)
          : uncertainty.observations.values.map((value) =>
              builder.decimal(value),
            ),
    };
    return {
      ...common,
      ...(estimate === undefined ? {} : { estimate }),
      uncertainty: source,
    };
  }
  const source = typeBSource(builder, quantity);
  if (source === undefined || estimate === undefined) {
    throw new Error(`quantity ${quantity.symbol} has no estimate`);
  }
  return { ...common, estimate, uncertainty: source };
}

function modelInput(
  layout: Layout,
  model: CompiledMeasurementModelDefinition,
  row: number | undefined,
  outcomes: ReadonlyMap<string, StepOutcome>,
): { ok: true; input: ModelInput } | { ok: false; failure: StepFailure } {
  const builder = new ModelInputBuilder(layout, row, outcomes);
  const quantities: Record<string, Quantity> = {};
  for (const quantity of model.quantities) {
    quantities[quantity.symbol] = engineQuantity(builder, quantity);
  }
  const relationships: Relationship[] = model.relationships.map(
    (relationship) => ({
      kind: relationship.kind,
      between: relationship.between,
      value: builder.decimal(relationship.value),
    }),
  );
  const common = {
    formula: model.normalForm,
    quantities,
    ...(relationships.length > 0 ? { relationships } : {}),
  };
  const input: ModelInput =
    model.coverage.kind === "probability"
      ? {
          ...common,
          coverageProbability: model.coverage.probability,
          degreesOfFreedomRule: model.coverage.degreesOfFreedomRule,
        }
      : { ...common, coverageFactor: builder.decimal(model.coverage.factor) };
  if (builder.failure) return { ok: false, failure: builder.failure };
  return { ok: true, input };
}

function evaluateModels(
  engine: MethodEngine,
  method: CompiledMethod,
  layout: Layout,
  phases: CalibrationPhaseSnapshot | undefined,
  outcomes: ReadonlyMap<string, StepOutcome>,
  calls: EngineCallRecord[],
): Map<string, ModelOutcome[]> {
  const results = new Map<string, ModelOutcome[]>();
  const requests: { op: "model.evaluate"; input: ModelInput }[] = [];
  const slots: { key: string; index: number }[] = [];
  const jointEvaluated = new Set(
    (method.plan.jointGroups ?? []).flatMap((group) => group.evaluated),
  );
  for (const planModel of method.plan.models) {
    if (!isActive(planModel.activation, phases)) continue;
    if (jointEvaluated.has(planModel.key)) continue;
    const model = method.measurementModels.find(
      (item) => item.key === planModel.key,
    );
    if (!model) continue;
    const rows =
      model.scope?.kind === "table_row"
        ? Array.from(
            { length: rowsOf(layout, model.scope.tableKey) },
            (_, row) => row,
          )
        : [undefined];
    const modelOutcomes: ModelOutcome[] = [];
    results.set(model.key, modelOutcomes);
    rows.forEach((row, index) => {
      const built = modelInput(layout, model, row, outcomes);
      if (!built.ok) {
        modelOutcomes[index] = { ok: false, failure: built.failure };
        return;
      }
      requests.push({ op: "model.evaluate", input: built.input });
      slots.push({ key: model.key, index });
    });
  }
  if (requests.length === 0) return results;
  const answered = engine.batch(requests);
  const retakes: {
    request: { op: "model.evaluate"; input: ModelInput };
    slot: { key: string; index: number };
    dominant: DominantDistributionCoverage;
  }[] = [];
  answered.forEach((outcome, position) => {
    const slot = slots[position];
    const request = requests[position];
    if (!slot || !request) return;
    recordCall(calls, "model.evaluate", outcome);
    const target = results.get(slot.key);
    if (!target) return;
    if (!outcome.ok) {
      target[slot.index] = {
        ok: false,
        failure: ownFailure(engineFailureOf(outcome.error)),
      };
      return;
    }
    target[slot.index] = {
      ok: true,
      result: outcome.result,
      request: request.input,
    };
    const model = method.measurementModels.find(
      (item) => item.key === slot.key,
    );
    const retake =
      model === undefined
        ? null
        : distributionFactorRetake(model, request.input, outcome.result);
    if (retake) retakes.push({ ...retake, slot });
  });
  if (retakes.length === 0) return results;
  const retaken = engine.batch(retakes.map((retake) => retake.request));
  retaken.forEach((outcome, position) => {
    const retake = retakes[position];
    if (!retake) return;
    recordCall(calls, "model.evaluate", outcome);
    const target = results.get(retake.slot.key);
    if (!target) return;
    target[retake.slot.index] = outcome.ok
      ? {
          ok: true,
          result: outcome.result,
          request: retake.request.input,
          dominant: retake.dominant,
        }
      : { ok: false, failure: ownFailure(engineFailureOf(outcome.error)) };
  });
  return results;
}

function distributionFactorRetake(
  model: CompiledMeasurementModelDefinition,
  input: ModelInput,
  result: ModelResult,
): {
  request: { op: "model.evaluate"; input: ModelInput };
  dominant: DominantDistributionCoverage;
} | null {
  if (model.coverage.kind !== "probability") return null;
  if (model.coverage.dominantContributionCoverage !== "distribution_factor") {
    return null;
  }
  const diagnostic = result.diagnostics.find(
    (item) => item.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
  );
  if (diagnostic?.code !== "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION") return null;
  const factor = diagnostic.params.coverageFactor;
  if (
    factor === undefined ||
    result.coverageProbability === undefined ||
    result.coverageDegreesOfFreedom === undefined ||
    !dominantFactorAdmitted(
      diagnostic.params.distribution,
      result.coverageProbability,
      diagnostic.params.ratio,
    )
  ) {
    return null;
  }
  const {
    coverageProbability: _probability,
    degreesOfFreedomRule: _rule,
    ...common
  } = input;
  return {
    request: {
      op: "model.evaluate",
      input: { ...common, coverageFactor: factor },
    },
    dominant: {
      probability: result.coverageProbability,
      quantity: diagnostic.params.quantity,
      distribution: diagnostic.params.distribution,
      share: diagnostic.params.share,
      ratio: diagnostic.params.ratio,
      studentT: {
        coverageFactor: result.coverageFactor,
        coverageDegreesOfFreedom: result.coverageDegreesOfFreedom,
        expandedUncertainty: result.expandedUncertainty,
      },
    },
  };
}

type JointBuilt =
  | {
      readonly ok: true;
      readonly input: JointInput;
      readonly composed: ReadonlyMap<string, ModelInput>;
    }
  | { readonly ok: false; readonly failure: StepFailure };

function linkOf(
  model: CompiledMeasurementModelDefinition,
  symbol: string,
): string | undefined {
  const quantity = model.quantities.find((item) => item.symbol === symbol);
  return quantity?.uncertainty.kind === "measurementModel"
    ? quantity.uncertainty.model
    : undefined;
}

function identifiersOf(formula: string): Set<string> {
  const found = new Set<string>();
  renameIdentifiers(formula, (name) => {
    found.add(name);
    return name;
  });
  return found;
}

function jointQuantity(quantity: Quantity): JointQuantity {
  const uncertainty = quantity.uncertainty;
  const common = {
    ...(quantity.unit === undefined ? {} : { unit: quantity.unit }),
    ...(quantity.metadata === undefined ? {} : { metadata: quantity.metadata }),
  };
  switch (uncertainty.kind) {
    case "influences":
      return { ...common, estimate: quantity.estimate ?? "0", uncertainty };
    case "typeA":
      if (uncertainty.observations !== undefined) {
        return {
          ...common,
          ...(quantity.estimate === undefined
            ? {}
            : { estimate: quantity.estimate }),
          ...(quantity.degreesOfFreedom === undefined
            ? {}
            : { degreesOfFreedom: quantity.degreesOfFreedom }),
          uncertainty,
        };
      }
      return {
        ...common,
        estimate: quantity.estimate ?? "0",
        degreesOfFreedom: quantity.degreesOfFreedom ?? "Infinity",
        uncertainty,
      };
    default:
      return {
        ...common,
        estimate: quantity.estimate ?? "0",
        ...(quantity.degreesOfFreedom === undefined
          ? {}
          : { degreesOfFreedom: quantity.degreesOfFreedom }),
        uncertainty,
      };
  }
}

function buildJointInput(
  layout: Layout,
  group: PlanJointGroup,
  active: readonly CompiledMeasurementModelDefinition[],
  row: number | undefined,
  outcomes: ReadonlyMap<string, StepOutcome>,
): JointBuilt {
  const builder = new ModelInputBuilder(layout, row, outcomes);
  const quantities: Record<string, JointQuantity> = {};
  const relationships = new Map<string, Relationship>();
  const formulas = new Map<string, string>();
  for (const model of active) {
    const own = group.symbols[model.key] ?? {};
    const joint = (symbol: string) => own[symbol] ?? symbol;
    for (const quantity of model.quantities) {
      if (quantity.uncertainty.kind === "measurementModel") continue;
      const symbol = joint(quantity.symbol);
      if (quantities[symbol] !== undefined) continue;
      quantities[symbol] = jointQuantity(
        engineQuantity(builder, { ...quantity, symbol }),
      );
    }
    for (const relationship of model.relationships) {
      const between: [string, string] = [
        joint(relationship.between[0]),
        joint(relationship.between[1]),
      ];
      const pair = [...between]
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        .join("\u0000");
      if (relationships.has(pair)) continue;
      relationships.set(pair, {
        kind: relationship.kind,
        between,
        value: builder.decimal(relationship.value),
      });
    }
    formulas.set(
      model.key,
      renameIdentifiers(
        model.normalForm,
        (name) => linkOf(model, name) ?? joint(name),
      ),
    );
  }
  const first = active[0];
  if (first === undefined) throw new Error("a joint group with no measurand");
  const coverage =
    first.coverage.kind === "probability"
      ? {
          coverageProbability: first.coverage.probability,
          degreesOfFreedomRule: first.coverage.degreesOfFreedomRule,
        }
      : { coverageFactor: builder.decimal(first.coverage.factor) };
  if (builder.failure) return { ok: false, failure: builder.failure };
  const composedFormulas = new Map<string, string>();
  const compose = (key: string): string => {
    const known = composedFormulas.get(key);
    if (known !== undefined) return known;
    const model = active.find((item) => item.key === key);
    const own = group.symbols[key] ?? {};
    const written = model
      ? renameIdentifiers(model.normalForm, (name) => {
          const target = linkOf(model, name);
          return target === undefined
            ? (own[name] ?? name)
            : `(${compose(target)})`;
        })
      : key;
    composedFormulas.set(key, written);
    return written;
  };
  const composed = new Map<string, ModelInput>();
  for (const model of active) {
    const formula = compose(model.key);
    const used = identifiersOf(formula);
    const own = Object.fromEntries(
      Object.entries(quantities).filter(([symbol]) => used.has(symbol)),
    );
    const related = [...relationships.values()].filter((relationship) =>
      relationship.between.every((symbol) => used.has(symbol)),
    );
    composed.set(model.key, {
      formula,
      quantities: own,
      ...(related.length > 0 ? { relationships: related } : {}),
      ...coverage,
    });
  }
  const related = [...relationships.values()];
  return {
    ok: true,
    composed,
    input: {
      quantities,
      ...(related.length > 0 ? { relationships: related } : {}),
      measurands: active.map((model) => ({
        name: model.key,
        formula: formulas.get(model.key) ?? model.normalForm,
      })),
      ...coverage,
    },
  };
}

function measurandModelResult(
  measurand: MeasurandResult,
  joint: JointResult,
): ModelResult {
  const { name: _name, ...result } = measurand;
  return {
    ...result,
    inputFingerprint: joint.inputFingerprint,
    resultFingerprint: joint.resultFingerprint,
    build: joint.build,
  };
}

function evaluateJointGroups(
  engine: MethodEngine,
  method: CompiledMethod,
  layout: Layout,
  phases: CalibrationPhaseSnapshot | undefined,
  outcomes: ReadonlyMap<string, StepOutcome>,
  calls: EngineCallRecord[],
  results: Map<string, ModelOutcome[]>,
): JointModelResult[] {
  const records: JointModelResult[] = [];
  for (const group of method.plan.jointGroups ?? []) {
    const activeKeys = new Set<string>();
    const active: CompiledMeasurementModelDefinition[] = [];
    for (const key of group.measurands) {
      const model = method.measurementModels.find((item) => item.key === key);
      const planModel = method.plan.models.find((item) => item.key === key);
      if (!model || !isActive(planModel?.activation, phases)) continue;
      if (!linkTargets(model).every((target) => activeKeys.has(target))) {
        continue;
      }
      activeKeys.add(key);
      active.push(model);
    }
    const evaluated = active.filter((model) =>
      group.evaluated.includes(model.key),
    );
    if (evaluated.length === 0) continue;
    const rows =
      group.scope.kind === "row"
        ? Array.from(
            { length: rowsOf(layout, group.scope.table) },
            (_, row) => row,
          )
        : [undefined];
    for (const model of evaluated) results.set(model.key, []);
    const requests: { op: "model.evaluateJoint"; input: JointInput }[] = [];
    const pending: {
      index: number;
      row: number | undefined;
      composed: ReadonlyMap<string, ModelInput>;
    }[] = [];
    rows.forEach((row, index) => {
      const built = buildJointInput(layout, group, active, row, outcomes);
      if (!built.ok) {
        for (const model of evaluated) {
          const target = results.get(model.key);
          if (target) target[index] = { ok: false, failure: built.failure };
        }
        return;
      }
      requests.push({ op: "model.evaluateJoint", input: built.input });
      pending.push({ index, row, composed: built.composed });
    });
    if (requests.length === 0) continue;
    const answered = engine.batch(requests);
    const retakes: {
      request: { op: "model.evaluate"; input: ModelInput };
      key: string;
      index: number;
      dominant: DominantDistributionCoverage;
    }[] = [];
    answered.forEach((outcome, position) => {
      const slot = pending[position];
      if (!slot) return;
      recordCall(calls, "model.evaluateJoint", outcome);
      if (!outcome.ok) {
        for (const model of evaluated) {
          const target = results.get(model.key);
          if (target) {
            target[slot.index] = {
              ok: false,
              failure: ownFailure(engineFailureOf(outcome.error)),
            };
          }
        }
        return;
      }
      records.push({
        group: group.key,
        row: slot.row ?? null,
        models: active.map((model) => model.key),
        inputFingerprint: outcome.result.inputFingerprint,
        resultFingerprint: outcome.result.resultFingerprint,
        covariance: outcome.result.covariance.map((line) => [...line]),
        correlation: outcome.result.correlation.map((line) => [...line]),
      });
      for (const model of evaluated) {
        const measurand = outcome.result.measurands.find(
          (item) => item.name === model.key,
        );
        const request = slot.composed.get(model.key);
        const target = results.get(model.key);
        if (!measurand || !request || !target) continue;
        const result = measurandModelResult(measurand, outcome.result);
        target[slot.index] = { ok: true, result, request };
        const retake = distributionFactorRetake(model, request, result);
        if (retake)
          retakes.push({ ...retake, key: model.key, index: slot.index });
      }
    });
    if (retakes.length === 0) continue;
    const retaken = engine.batch(retakes.map((retake) => retake.request));
    retaken.forEach((outcome, position) => {
      const retake = retakes[position];
      if (!retake) return;
      recordCall(calls, "model.evaluate", outcome);
      const target = results.get(retake.key);
      if (!target) return;
      target[retake.index] = outcome.ok
        ? {
            ok: true,
            result: outcome.result,
            request: retake.request.input,
            dominant: retake.dominant,
          }
        : { ok: false, failure: ownFailure(engineFailureOf(outcome.error)) };
    });
  }
  return records;
}

function modelValueOutcomes(
  method: CompiledMethod,
  layout: Layout,
  models: ReadonlyMap<string, readonly ModelOutcome[]>,
): Map<string, StepOutcome> {
  const outcomes = new Map<string, StepOutcome>();
  for (const model of method.measurementModels) {
    const results = models.get(model.key);
    if (!results) continue;
    results.forEach((result, row) => {
      const name =
        model.scope?.kind === "table_row"
          ? rowName(tableIndexOf(layout, model.scope.tableKey), row, model.key)
          : model.key;
      outcomes.set(
        name,
        result.ok
          ? { ok: true, value: result.result.value }
          : { ok: false, failure: result.failure },
      );
    });
  }
  return outcomes;
}

export function evaluatePlan(
  engine: MethodEngine,
  method: CompiledMethod,
  values: EvaluationValues,
  phases: CalibrationPhaseSnapshot | undefined,
): PlanEvaluation {
  const tableIndex = tableIndexes(method);
  const layout: Layout = { tableIndex, values };
  const calls: EngineCallRecord[] = [];
  const formulaSteps = instantiate(layout, method.plan.formulaSteps, phases);
  const steps =
    formulaSteps.length === 0
      ? new Map<string, StepOutcome>()
      : runWorksheet(engine, formulaSteps, new Map(), calls);
  const models = evaluateModels(engine, method, layout, phases, steps, calls);
  const joint = evaluateJointGroups(
    engine,
    method,
    layout,
    phases,
    steps,
    calls,
    models,
  );
  const criterionInstances = instantiate(
    layout,
    method.plan.criterionSteps,
    phases,
  );
  const prior = new Map<string, StepOutcome>([
    ...steps,
    ...modelValueOutcomes(method, layout, models),
  ]);
  const criterionSteps =
    criterionInstances.length === 0
      ? new Map<string, StepOutcome>()
      : runWorksheet(engine, criterionInstances, prior, calls);
  const rowCounts = new Map<string, number>();
  const missingTables = new Set<string>();
  for (const table of tableIndex.keys()) {
    rowCounts.set(table, rowsOf(layout, table));
    if (!values.tables.has(table)) missingTables.add(table);
  }
  return {
    steps,
    models,
    joint,
    criterionSteps,
    rowCounts,
    missingTables,
    calls,
  };
}

export function tableIndexes(method: CompiledMethod): Map<string, number> {
  const tableIndex = new Map<string, number>();
  for (const input of method.inputs) {
    if (input.kind === "table") tableIndex.set(input.key, tableIndex.size);
  }
  return tableIndex;
}

function translated(error: EngineFailure): EngineFailure {
  if (error.code === "ERR_UNKNOWN_IDENTIFIER") {
    return {
      ...error,
      params: {
        identifier: methodNameOf(error.params.identifier),
        identifiers: error.params.identifiers.map(methodNameOf),
      },
    };
  }
  if (error.code === "ERR_DEPENDENCY_FAILED") {
    return { ...error, params: { step: methodNameOf(error.params.step) } };
  }
  return error;
}

export function failureDiagnostic(
  code: MethodDiagnosticCode,
  fallback: string,
  path: string,
  failure: StepFailure,
  details?: MethodDiagnostic["details"],
): MethodDiagnostic {
  const own = failure.engine ? translated(failure.engine) : undefined;
  const sameAsOwn =
    failure.engine !== undefined &&
    failure.cause.kind === "engine" &&
    failure.cause.error === failure.engine;
  const cause = sameAsOwn
    ? undefined
    : failure.cause.kind === "engine"
      ? { kind: "engine" as const, error: translated(failure.cause.error) }
      : failure.cause;
  const message =
    own?.message ??
    (failure.cause.kind === "missing"
      ? `${fallback}: the value ${failure.cause.name} is missing`
      : `${fallback}: ${failure.cause.error.message}`);
  return {
    ...errorDiagnostic(code, message, path, details),
    ...(own ? { engine: own } : {}),
    ...(cause ? { cause } : {}),
  };
}

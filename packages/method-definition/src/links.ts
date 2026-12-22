import { canonicalJson } from "./fingerprint";
import { errorDiagnostic } from "./diagnostics";
import type {
  CompiledMeasurementModelDefinition,
  CompiledQuantity,
  CompiledRelationship,
  MethodDiagnostic,
  MethodMeasurementModel,
  PlanJointGroup,
  PlanScope,
} from "./types";

type Model = CompiledMeasurementModelDefinition;

function tableOf(model: Model): string | null {
  return model.scope?.kind === "table_row" ? model.scope.tableKey : null;
}

export function linkTargets(model: Model): string[] {
  return model.quantities.flatMap((quantity) =>
    quantity.uncertainty.kind === "measurementModel"
      ? [quantity.uncertainty.model]
      : [],
  );
}

function linkProblems(models: readonly Model[]): MethodDiagnostic[] {
  const problems: MethodDiagnostic[] = [];
  const index = new Map(models.map((model, position) => [model.key, position]));
  models.forEach((model, position) => {
    for (const quantity of model.quantities) {
      if (quantity.uncertainty.kind !== "measurementModel") continue;
      const path = `measurementModels.${model.key}.quantities.${quantity.symbol}`;
      const target = quantity.uncertainty.model;
      const refuse = (reason: string, message: string) =>
        problems.push(
          errorDiagnostic("MEASUREMENT_MODEL_LINK_INVALID", message, path, {
            reason,
            model: target,
          }),
        );
      const at = index.get(target);
      if (at === undefined) {
        refuse(
          "unknown",
          `Measurement model ${model.key}: quantity ${quantity.symbol} reads measurement model ${target}, which the method does not declare`,
        );
        continue;
      }
      if (at >= position) {
        refuse(
          "order",
          `Measurement model ${model.key}: quantity ${quantity.symbol} reads measurement model ${target}, which is not declared before it; a model reads only the models above it`,
        );
        continue;
      }
      const linked = models[at];
      const own = tableOf(model);
      const theirs = linked ? tableOf(linked) : null;
      if (theirs !== null && theirs !== own) {
        refuse(
          "scope",
          own === null
            ? `Measurement model ${model.key} is evaluated once and cannot read ${target}, which is evaluated per row of ${theirs}`
            : `Measurement model ${model.key} is evaluated per row of ${own} and cannot read ${target}, which is evaluated per row of ${theirs}`,
        );
        continue;
      }
      if (
        quantity.estimate !== undefined ||
        quantity.degreesOfFreedom !== undefined ||
        quantity.sensitivity !== undefined
      ) {
        refuse(
          "fields",
          `Measurement model ${model.key}: quantity ${quantity.symbol} is the result of ${target}, which gives its estimate, uncertainty and degrees of freedom; it states no source, degrees of freedom or sensitivity of its own`,
        );
      }
    }
  });
  return problems;
}

function components(
  members: readonly Model[],
  edges: ReadonlyMap<string, readonly string[]>,
): Model[][] {
  const keys = new Set(members.map((model) => model.key));
  const neighbours = new Map<string, Set<string>>();
  for (const model of members) neighbours.set(model.key, new Set());
  for (const model of members) {
    for (const target of edges.get(model.key) ?? []) {
      if (!keys.has(target)) continue;
      neighbours.get(model.key)?.add(target);
      neighbours.get(target)?.add(model.key);
    }
  }
  const seen = new Set<string>();
  const groups: Model[][] = [];
  for (const model of members) {
    if (seen.has(model.key)) continue;
    const stack = [model.key];
    const found = new Set<string>();
    while (stack.length > 0) {
      const key = stack.pop();
      if (key === undefined || found.has(key)) continue;
      found.add(key);
      for (const next of neighbours.get(key) ?? []) stack.push(next);
    }
    for (const key of found) seen.add(key);
    groups.push(members.filter((candidate) => found.has(candidate.key)));
  }
  return groups;
}

function closure(
  start: readonly Model[],
  byKey: ReadonlyMap<string, Model>,
): Model[] {
  const found = new Set(start.map((model) => model.key));
  const stack = [...start];
  while (stack.length > 0) {
    const model = stack.pop();
    if (!model) continue;
    for (const target of linkTargets(model)) {
      const linked = byKey.get(target);
      if (!linked || found.has(target)) continue;
      found.add(target);
      stack.push(linked);
    }
  }
  return [...byKey.values()].filter((model) => found.has(model.key));
}

type Declared = ReadonlyMap<string, MethodMeasurementModel>;

function quantityIdentity(
  declared: Declared,
  model: string,
  quantity: CompiledQuantity,
): string {
  const source = declared
    .get(model)
    ?.quantities.find((item) => item.symbol === quantity.symbol);
  return canonicalJson({
    source: source?.source ?? null,
    uncertainty: source?.uncertainty ?? null,
    degreesOfFreedom: source?.degreesOfFreedom ?? null,
    unit: source?.unit ?? null,
  });
}

function relationshipIdentity(
  declared: Declared,
  model: string,
  relationship: CompiledRelationship,
): string {
  const source = declared
    .get(model)
    ?.relationships?.find(
      (item) =>
        item.between[0] === relationship.between[0] &&
        item.between[1] === relationship.between[1],
    );
  return canonicalJson({
    kind: relationship.kind,
    value: source?.value ?? null,
  });
}

function coverageIdentity(model: Model): string {
  const coverage = model.coverage;
  return canonicalJson(
    coverage.kind === "probability"
      ? {
          kind: coverage.kind,
          probability: coverage.probability,
          rule: coverage.degreesOfFreedomRule,
        }
      : {
          kind: coverage.kind,
          factor: coverage.factor,
          probability: coverage.probability,
        },
  );
}

function groupProblems(
  key: string,
  measurands: readonly Model[],
  declared: Declared,
): { symbols: PlanJointGroup["symbols"]; problems: MethodDiagnostic[] } {
  const problems: MethodDiagnostic[] = [];
  const path = `measurementModels.${key}`;
  const first = measurands[0];
  if (
    first &&
    measurands.some(
      (model) => coverageIdentity(model) !== coverageIdentity(first),
    )
  ) {
    problems.push(
      errorDiagnostic(
        "MEASUREMENT_MODEL_LINKED_COVERAGE_DIFFERS",
        `The measurement models ${measurands.map((model) => model.key).join(", ")} are evaluated together, with one coverage: they must declare the same coverage probability and rule for the degrees of freedom, or the same fixed coverage factor`,
        path,
        { models: measurands.map((model) => model.key).join(",") },
      ),
    );
  }
  const declarations = new Map<
    string,
    { model: Model; quantity: CompiledQuantity }[]
  >();
  for (const model of measurands) {
    for (const quantity of model.quantities) {
      if (quantity.uncertainty.kind === "measurementModel") continue;
      if (quantity.sensitivity !== undefined) {
        problems.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_LINKED_SENSITIVITY",
            `Measurement model ${model.key} is evaluated together with the models it reads or that read it, and its quantity ${quantity.symbol} has an explicit sensitivity, which belongs to one formula: write the quantity into the model equation`,
            `measurementModels.${model.key}.quantities.${quantity.symbol}`,
          ),
        );
      }
      const list = declarations.get(quantity.symbol) ?? [];
      list.push({ model, quantity });
      declarations.set(quantity.symbol, list);
    }
  }
  const symbols: PlanJointGroup["symbols"] = {};
  for (const model of measurands) symbols[model.key] = {};
  const taken = new Set(measurands.map((model) => model.key));
  for (const [symbol, list] of declarations) {
    if (list.length === 1) {
      const [only] = list;
      if (only) {
        const own = symbols[only.model.key];
        if (own) own[symbol] = symbol;
      }
      continue;
    }
    const shared = list.map((entry) => entry.quantity.shared);
    const models = list.map((entry) => entry.model.key).join(",");
    if (shared.every((value) => value === true)) {
      const [head] = list;
      if (
        head &&
        list.some(
          (entry) =>
            quantityIdentity(declared, entry.model.key, entry.quantity) !==
            quantityIdentity(declared, head.model.key, head.quantity),
        )
      ) {
        problems.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_LINKED_QUANTITY_DIFFERS",
            `The quantity ${symbol} is declared shared by the models ${models}, but its estimate, uncertainty, degrees of freedom or unit differ between them: one quantity has one declaration`,
            `measurementModels.${list[1]?.model.key ?? key}.quantities.${symbol}`,
            { symbol, models },
          ),
        );
      }
      for (const entry of list) {
        const own = symbols[entry.model.key];
        if (own) own[symbol] = symbol;
      }
      continue;
    }
    if (shared.every((value) => value === false)) {
      for (const entry of list) {
        const own = symbols[entry.model.key];
        if (own) own[symbol] = `${entry.model.key}__${symbol}`;
      }
      continue;
    }
    problems.push(
      errorDiagnostic(
        "MEASUREMENT_MODEL_LINKED_QUANTITY_UNDECLARED",
        `The models ${models} are evaluated together and each declares a quantity ${symbol}: say in each whether it is one quantity they share (the same declaration) or a quantity of its own`,
        `measurementModels.${list[1]?.model.key ?? key}.quantities.${symbol}`,
        { symbol, models },
      ),
    );
  }
  for (const own of Object.values(symbols)) {
    for (const joint of Object.values(own)) {
      if (taken.has(joint)) {
        problems.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_LINK_NAME_TAKEN",
            `The quantity ${joint} has the key of a measurement model evaluated with it: rename the quantity or the model`,
            path,
            { symbol: joint },
          ),
        );
      }
    }
  }
  const pairs = new Map<string, string>();
  for (const model of measurands) {
    for (const relationship of model.relationships) {
      const own = symbols[model.key] ?? {};
      const between = relationship.between
        .map((symbol) => own[symbol] ?? symbol)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const pair = between.join("\u0000");
      const value = relationshipIdentity(declared, model.key, relationship);
      const existing = pairs.get(pair);
      if (existing !== undefined && existing !== value) {
        problems.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_LINKED_QUANTITY_DIFFERS",
            `The models ${measurands.map((item) => item.key).join(", ")} declare different relationships between ${between.join(" and ")}`,
            `measurementModels.${model.key}.relationships`,
            { symbol: between.join(",") },
          ),
        );
      }
      pairs.set(pair, value);
    }
  }
  return { symbols, problems };
}

export function jointGroups(
  models: readonly Model[],
  declarations: readonly MethodMeasurementModel[],
): {
  groups: PlanJointGroup[];
  diagnostics: MethodDiagnostic[];
} {
  const diagnostics = linkProblems(models);
  if (diagnostics.length > 0) return { groups: [], diagnostics };
  const byKey = new Map(models.map((model) => [model.key, model]));
  const declared: Declared = new Map(
    declarations.map((model) => [model.key, model]),
  );
  const edges = new Map(models.map((model) => [model.key, linkTargets(model)]));
  const linked = (group: readonly Model[]) =>
    group.some((model) => (edges.get(model.key) ?? []).length > 0);
  const groups: PlanJointGroup[] = [];
  const add = (scope: PlanScope, evaluated: Model[], measurands: Model[]) => {
    const [first] = evaluated;
    if (!first) return;
    const { symbols, problems } = groupProblems(
      first.key,
      measurands,
      declared,
    );
    diagnostics.push(...problems);
    groups.push({
      key: first.key,
      scope,
      measurands: measurands.map((model) => model.key),
      evaluated: evaluated.map((model) => model.key),
      symbols,
    });
  };
  const scalars = models.filter((model) => tableOf(model) === null);
  for (const group of components(scalars, edges)) {
    if (linked(group)) add({ kind: "scalar" }, group, group);
  }
  const tables = [
    ...new Set(
      models.flatMap((model) => {
        const table = tableOf(model);
        return table === null ? [] : [table];
      }),
    ),
  ];
  for (const table of tables) {
    const rows = models.filter((model) => tableOf(model) === table);
    for (const group of components(rows, edges)) {
      if (!linked(group)) continue;
      add({ kind: "row", table }, group, closure(group, byKey));
    }
  }
  return { groups, diagnostics };
}

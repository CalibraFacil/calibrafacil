/**
 * wire-values: what the wire says about values that are not plain data, through
 * real ops. Symbols with and without a description (the details of an error quote
 * `String(symbol)`), class instances and other non-plain objects that keep their
 * own enumerable properties (canonical JSON writes an instance as a record), and
 * an own accessor property that is not enumerable (refused by the reference, which
 * reads the descriptors, though it never iterates over the key).
 *
 * No accessor goes into an argument of canonicalJson or fingerprintCanonical: the
 * reference runs the getter there.
 */

import { ACCESSOR_READING_OPS } from "../corpus.js";
import { AreaContext, request, type Area } from "./context.js";
import { TEMPLATES, type Template } from "./malformed.js";

type Json = unknown;
type Path = (string | number)[];

const symbol = (description?: string): Json => (description === undefined ? { $js: "symbol" } : { $js: "symbol", description });
const instance = (entries: [string, Json][], tag = "Object"): Json => (entries.length === 0 ? { $js: "object", tag } : { $js: "object", tag, entries });
const HIDDEN: Json = { $js: "accessor", enumerable: false };

const DESCRIPTIONS: readonly (string | undefined)[] = [undefined, "", "desc", "caf\u00e9 \u{1f600} \"q\"", "Symbol(x)"];

function symbols(context: AreaContext): void {
  const file = "symbols";
  for (const description of DESCRIPTIONS) {
    const s = symbol(description);
    context.add(file, request("engine.evaluateFormula", ["a + 1", { a: s }]));
    context.add(file, request("engine.evaluateFormula", ["a + b", { a: "1", b: s }], { numericMode: "number" }));
    context.add(file, request("typeBStandardUncertainty", [{ distribution: "rectangular", halfWidth: s }]));
    context.add(file, request("typeAFromRepeatedObservations", [["1", s, "2"]]));
    context.add(file, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: { a: { estimate: s, standardUncertainty: "0.1" } } }]));
    context.add(file, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: { a: { estimate: "1", standardUncertainty: "0.1", metadata: { lot: s } } } }]));
    context.add(file, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: { a: { estimate: "1", standardUncertainty: "0.1", source: s } } }]));
    context.add(file, request("canonicalJson", [s]));
    context.add(file, request("fingerprintCanonical", [{ k: [1, s] }]));
  }
}

function instances(context: AreaContext): void {
  const canonical = "canonical";
  const fields = instance([["b", 1], ["a", "x"]]);
  const cases: Json[] = [
    fields,
    instance([]),
    [fields, 2],
    { k: fields },
    { k: [instance([["z", null], ["y", true]])] },
    instance([["inner", fields], ["list", [1, 2, fields]]]),
    instance([["u", { $js: "undefined" }], ["v", 1]]),
    instance([["u", { $js: "undefined" }]]),
    instance([["n", { $js: "Infinity" }]]),
    instance([["f", { $js: "function" }]]),
    instance([["s", symbol("in an instance")]]),
    instance([["$js", "x"], ["a", 1]]),
    instance([["__proto__", 1], ["constructor", 2]]),
    instance([["", 1], ["10", 2], ["9", 3], ["2", 4]]),
    instance([["d", instance([], "Date")]]),
    instance([["x", 1]], "Date"),
    instance([["x", 1]], "Map"),
    instance([["x", 1]], "Number"),
    instance([["0", "s"]], "String"),
    instance([["x", 1]], "RegExp"),
    instance([["x", 1]], "Uint8Array"),
    instance([["x", 1]], "Error"),
  ];
  for (const value of cases) {
    context.add(canonical, request("canonicalJson", [value]));
    context.add(canonical, request("fingerprintCanonical", [value]));
    context.add(canonical, request("fingerprintCanonical", [value, "sha256"]));
  }

  const engine = "engine-inputs";
  const quantity = instance([["estimate", "1"], ["standardUncertainty", "0.1"]]);
  const model = (extra: Record<string, Json>): Json => ({ formula: "a + b", quantities: { a: { estimate: "1", standardUncertainty: "0.1" }, b: { estimate: "2", standardUncertainty: "0.2" } }, ...extra });
  context.add(engine, request("engine.evaluateFormula", ["a + 1", instance([["a", "1"]])]));
  context.add(engine, request("engine.evaluateFormula", ["a + 1", { a: instance([["v", "1"]]) }]));
  context.add(engine, request("engine.evaluateFormula", ["a + 1", { a: "1" }, instance([["rejectUnusedInputs", false]])]));
  context.add(engine, request("engine.evaluateFormula", ["a + 1", { a: "1" }], instance([["numericMode", "number"]])));
  context.add(engine, request("engine.evaluateFormula", ["a + 1", { a: "1" }], instance([])));
  context.add(engine, request("engine.compileFormula", ["a + 1", instance([["allowedVariables", ["a"]]])]));
  context.add(engine, request("normalizeEngineOptions", [instance([["decimalPrecision", 8]])]));
  context.add(engine, request("normalizeEngineOptions", [instance([])]));
  context.add(engine, request("engine.evaluateMeasurementModel", [instance([["formula", "a"], ["quantities", { a: { estimate: "1", standardUncertainty: "0.1" } }]])]));
  context.add(engine, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: { a: quantity } }]));
  context.add(engine, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: instance([["a", { estimate: "1", standardUncertainty: "0.1" }]]) }]));
  context.add(engine, request("engine.evaluateMeasurementModel", [{ formula: "a", quantities: { a: { estimate: "1", standardUncertainty: "0.1", metadata: instance([["lot", "x"]]) } } }]));
  context.add(engine, request("engine.evaluateMeasurementModel", [model({ correlations: [["a", "b", 0.3]] })]));
  context.add(engine, request("engine.evaluateMeasurementModel", [model({ correlations: instance([["a", { b: 0.3 }]]) })]));
  context.add(engine, request("engine.evaluateMeasurementModel", [model({ correlations: { a: instance([["b", 0.3]]) } })]));
  context.add(engine, request("engine.evaluateMeasurementModel", [model({ covariances: [instance([["symbols", ["a", "b"]], ["covariance", "0.000001"]])] })]));
  context.add(engine, request("typeBStandardUncertainty", [instance([["distribution", "rectangular"], ["halfWidth", "0.5"]])]));
  context.add(engine, request("typeBStandardUncertainty", [{ distribution: "rectangular", halfWidth: "0.5" }, instance([["decimalPrecision", 8]])]));
  context.add(engine, request("typeAFromRepeatedObservations", [[instance([["v", "1"]]), "2"]]));
  context.add(engine, request("typeAFromRepeatedObservations", [["1", "2", "3"], instance([["decimalPrecision", 8]])]));
  context.add(engine, request("mean", [[1, instance([["v", 1]])]]));
  context.add(engine, request("erf", [instance([["v", 1]])]));
  context.add(engine, request("stableHash", [instance([["v", "1"]])]));
  context.add(engine, request("fingerprintText", ["x", instance([["v", "1"]])]));
}

function isTag(value: Json): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, "$js");
}

function containers(value: Json, path: Path, out: Path[]): void {
  if (typeof value !== "object" || value === null || isTag(value)) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => containers(item, [...path, index], out));
    return;
  }
  out.push(path);
  for (const key of Object.keys(value)) containers((value as Record<string, Json>)[key], [...path, key], out);
}

function clone(value: Json): Json {
  return JSON.parse(JSON.stringify(value));
}

function at(root: Json, path: Path): Json {
  let current = root;
  for (const segment of path) current = (current as Record<string | number, Json>)[segment];
  return current;
}

function rootOf(template: Template): { engine?: Json; args: Json[] } {
  return { ...(template.engine === undefined ? {} : { engine: clone(template.engine) }), args: clone(template.args) as Json[] };
}

function toRequest(template: Template, root: { engine?: Json; args: Json[] }) {
  return request(template.op, root.args, root.engine);
}

function hiddenAccessors(context: AreaContext): void {
  const file = "hidden-accessors";
  for (const template of TEMPLATES) {
    if (ACCESSOR_READING_OPS.has(template.op)) continue;
    const found: Path[] = [];
    containers(rootOf(template), [], found);
    const paths = found.filter((path) => path.length > 0);
    for (const path of paths) {
      const root = rootOf(template);
      (at(root, path) as Record<string, Json>).hidden = HIDDEN;
      context.add(file, toRequest(template, root));
    }
    const firstArgument = paths.find((path) => path[0] === "args");
    if (firstArgument === undefined) continue;
    const root = rootOf(template);
    const target = at(root, firstArgument) as Record<string, Json>;
    const replacement = { $js: "record", entries: [...Object.keys(target).map((key) => [key, target[key]]), ["$js", HIDDEN]] };
    const parent = at(root, firstArgument.slice(0, -1)) as Record<string | number, Json>;
    parent[firstArgument[firstArgument.length - 1] as string | number] = replacement;
    context.add(file, toRequest(template, root));
  }
}

export const wireValuesArea: Area = {
  name: "wire-values",
  run(context: AreaContext): void {
    symbols(context);
    instances(context);
    hiddenAccessors(context);
  },
};

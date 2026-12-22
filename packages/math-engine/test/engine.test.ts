// The engine object: every method, single calls that throw, batches that do
// not, the raw entry, the fingerprints PROTOCOL.md pins, Monte Carlo, and
// loading from every kind of source.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { decodeEnvelope, decodeResult } from "../src/decode.ts";
import { defaultModuleUrl, loadMathEngine, MathEngineDecodeError, MathEngineError, MathEngineLoadError, PINNED_MODULE_SHA256, sha256Hex } from "../src/index.ts";
import type { MathEngine, ModelInput } from "../src/index.ts";
import { testEngine, testModule } from "./support/engine.ts";

function moduleBytes(): Uint8Array<ArrayBuffer> {
  const { path } = testModule();
  return new Uint8Array(readFileSync(path ?? defaultModuleUrl()));
}

function moduleSha256(): string {
  return testModule().sha256 ?? PINNED_MODULE_SHA256;
}

function refusal(run: () => unknown): MathEngineError {
  try {
    run();
  } catch (error) {
    if (error instanceof MathEngineError) return error;
    throw error;
  }
  return assert.fail("not refused");
}

const MODEL = {
  formula: "m * g / A",
  quantities: {
    m: { estimate: "10.000", uncertainty: { kind: "normal", expandedUncertainty: "0.002", coverageFactor: 2 }, unit: "kg", metadata: { certificate: "C-1", page: "3", checked: true, note: null } },
    g: { estimate: 9.80665, uncertainty: { kind: "standard", standardUncertainty: "0" } },
    A: { uncertainty: { kind: "typeA", observations: ["0.01001", "0.00999", "0.01000", 0.01002] }, degreesOfFreedom: "Infinity" },
  },
  coverageProbability: "0.9545", degreesOfFreedomRule: "fractional",
} as const satisfies ModelInput;

test("the identity and info of the loaded module", async () => {
  const engine = await testEngine();
  assert.equal(engine.identity.contractVersion, "1.4");
  assert.equal(engine.identity.moduleSha256, moduleSha256());
  assert.equal(engine.identity.verified, true);
  assert.match(engine.identity.engineVersion, /^1\.4\.0/);
  assert.equal(engine.info().operations.length, 16);
  assert.equal(engine.info().limits.requestBytes, "16777216");
});

test("every operation through its method", async () => {
  const engine = await testEngine();
  assert.equal(engine.evaluateFormula({ formula: "x * 2", values: { x: 0.1 } }).value, "0.2");
  const check = engine.checkFormula({ formula: "-a^2 + sqrt(b) * pi()", variables: ["a", "b"] });
  assert.equal(check.normalForm, "-a^2+sqrt(b)*pi()");
  assert.deepEqual(check.variables, ["a", "b"]);
  assert.equal(check.tree.kind, "binary");
  const steps = engine.evaluateSteps({ values: { m: "2.50", g: 9.81 }, steps: [{ name: "w", formula: "m * g" }, { name: "bad", formula: "w +" }, { name: "after", formula: "bad * 2" }] });
  assert.deepEqual(
    steps.steps.map((step) => ("value" in step ? step.value : step.error.code)),
    ["24.525", "ERR_FORMULA_SYNTAX", "ERR_DEPENDENCY_FAILED"],
  );
  const model = engine.evaluateModel(MODEL);
  assert.equal(model.budget.length, 3);
  assert.equal(model.budget.find((entry) => entry.symbol === "m")?.unit, "kg");
  const metadata = model.budget.find((entry) => entry.symbol === "m")?.metadata;
  assert.deepEqual({ ...metadata }, { certificate: "C-1", page: "3", checked: true, note: null });
  assert.equal(Object.getPrototypeOf(metadata), null);
  assert.equal(model.coverageProbability, "0.9545");
  assert.ok(model.diagnostics.some((diagnostic) => diagnostic.code === "DIAG_TYPE_A_ESTIMATE_GIVEN") === false);
  assert.equal(engine.typeA({ observations: [1, 2, 3n, "4"] }).mean, "2.5");
  assert.equal(engine.typeB({ kind: "rectangular", limits: { lower: -1, upper: 1 } }).halfWidth, "1");
  assert.equal(engine.typeB({ kind: "standard", standardUncertainty: "0.5" }).variance, "0.25");
  assert.equal(engine.normalQuantile({ cumulativeProbability: "0.975" }).quantile, "1.959963984540054235524594430520552");
  assert.equal(engine.studentTCdf({ t: 0, degreesOfFreedom: 3 }).cdf, "0.5");
  assert.match(engine.studentTQuantile({ cumulativeProbability: "0.975", degreesOfFreedom: 10 }).quantile, /^2\.228138851986/);
  assert.match(engine.coverageFactor({ coverageProbability: "0.95", degreesOfFreedomRule: "fractional", degreesOfFreedom: "Infinity" }).coverageFactor, /^1\.959963984540/);
  assert.deepEqual(engine.welchSatterthwaite({ terms: { a: { scaledUncertainty: "0.3" }, b: { scaledUncertainty: "0.4", degreesOfFreedom: 10 } } }).effectiveDegreesOfFreedom, "24.4140625");
});

test("the fingerprints of the worked examples of PROTOCOL 8.1", async () => {
  const engine = await testEngine();
  assert.equal(engine.normalQuantile({ cumulativeProbability: "0.975" }).inputFingerprint, "cce0e3622afa71085bf4129c497b5b08881fa5a8b24646c51c2d609636e8ae47");
  const worksheet = engine.evaluateSteps({
    values: { m: "2.50", g: 9.81 },
    steps: [
      { name: "w", formula: "m * g" },
      { name: "half", formula: "w / 2" },
      { name: "bad", formula: "w +" },
      { name: "after", formula: "bad * 2" },
    ],
  });
  assert.equal(worksheet.inputFingerprint, "0631c760587aa24e3b874478f4f9a89219da7f9dbd51376e8a0553be098c50fa");
  assert.equal(worksheet.resultFingerprint, "6e3104ed14eddbf43ea3b58a288b204d2ba5b83abe68e355335fe070543dc43c");
  assert.equal(worksheet.build.moduleSha256, engine.identity.moduleSha256);
});

test("a number is one input however it is written", async () => {
  const engine = await testEngine();
  const fingerprints = [0.5, "0.50", "5e-1", 5e-1].map((x) => engine.evaluateFormula({ formula: "x", values: { x } }).inputFingerprint);
  assert.equal(new Set(fingerprints).size, 1);
  const zero = [0, -0, "0", "-0", 0n].map((x) => engine.evaluateFormula({ formula: "x", values: { x } }).inputFingerprint);
  assert.equal(new Set(zero).size, 1);
});

test("a single call throws the refusal, typed by its code", async () => {
  const engine = await testEngine();
  const domain = refusal(() => engine.evaluateFormula({ formula: "asin(2)", values: {} }));
  assert.equal(domain.path, "input.formula");
  assert.ok(domain.isEngineError());
  if (domain.detail.code === "ERR_DOMAIN") {
    assert.equal(domain.detail.params.function, "asin");
    assert.equal(domain.detail.params.argument, "2");
  } else assert.fail(domain.detail.code);
  const unused = refusal(() => engine.evaluateFormula({ formula: "x", values: { x: 1, y: 2 } }));
  assert.deepEqual(unused.detail, { code: "ERR_UNUSED_QUANTITY", path: "input.values.y", params: { symbol: "y" }, message: unused.message });
  const negative = refusal(() => engine.typeB({ kind: "standard", standardUncertainty: "-1" }));
  assert.equal(negative.code, "ERR_NEGATIVE_VALUE");
  assert.equal(negative.path, "input.standardUncertainty");
});

test("model.evaluateJoint: results that share an influence, with their covariance (GUM-6 10.5)", async () => {
  const engine = await testEngine();
  const quantities: Record<string, { estimate: string; uncertainty: { kind: "standard"; standardUncertainty: string } }> = {
    RS: { estimate: "1000", uncertainty: { kind: "standard", standardUncertainty: "0.1" } },
  };
  const measurands = [];
  for (let i = 1; i <= 10; i += 1) {
    quantities[`a${i}`] = { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "0" } };
    measurands.push({ name: `R${i}`, formula: `a${i}*RS` });
  }
  measurands.push({ name: "Rref", formula: measurands.map((m) => m.name).join("+") });
  const result = engine.evaluateJoint({ quantities, measurands, coverageProbability: "0.95", degreesOfFreedomRule: "truncated" }, { secondOrder: false });
  const last = result.measurands.at(-1);
  assert.equal(last?.name, "Rref");
  assert.equal(last?.combinedStandardUncertainty, "1");
  assert.equal(result.covariance.length, 11);
  assert.equal(result.correlation[0]?.[1], "1");
  assert.match(result.inputFingerprint, /^[0-9a-f]{64}$/);
});

test("the new sources of contract 1.2 through model.evaluate and uncertainty.typeB", async () => {
  const engine = await testEngine();
  const trapezoid = engine.typeB({ kind: "trapezoidal", halfWidth: 1, beta: "0.5" });
  assert.equal(trapezoid.variance, "0.2083333333333333333333333333333333");
  const stated = engine.evaluateModel(
    { formula: "I", quantities: { I: { estimate: "100.0002", degreesOfFreedom: 9, uncertainty: { kind: "typeA", standardDeviation: "0.0003", averagedReadings: 3 } } }, coverageProbability: "0.95", degreesOfFreedomRule: "truncated" },
    { secondOrder: false },
  );
  assert.equal(stated.combinedVariance, "3E-8");
  assert.equal(stated.budget[0]?.kind, "typeA");
});

test("a batch answers every request in order and throws for none of their refusals", async () => {
  const engine = await testEngine();
  const outcomes = engine.batch([
    { op: "formula.evaluate", input: { formula: "1 / 3", values: {} } },
    { op: "formula.evaluate", input: { formula: "1 / 0", values: {} } },
    { op: "uncertainty.typeA", input: { observations: [1, Number.NaN] } },
    { op: "statistics.normalQuantile", input: { cumulativeProbability: "0.5" } },
    { op: "info" },
  ]);
  assert.equal(outcomes.length, 5);
  const [third, zero, nan, half, info] = outcomes;
  assert.ok(third.ok && third.result.value === "0.3333333333333333333333333333333333");
  assert.ok(!zero.ok && zero.error.code === "ERR_DIVISION_BY_ZERO");
  assert.ok(!nan.ok && nan.error.code === "CLIENT_NOT_FINITE" && nan.error.path === "input.observations[1]");
  assert.ok(half.ok && half.result.quantile === "0");
  assert.ok(info.ok && info.result.contractVersion === "1.4");
  assert.deepEqual(engine.batch([]), []);
});

test("a batch gives the same answers as single calls", async () => {
  const engine = await testEngine();
  const formulas = Array.from({ length: 50 }, (_, index) => `sqrt(${index + 2}) * x + ${index}`);
  const batched = engine.batch(formulas.map((formula) => ({ op: "formula.evaluate", input: { formula, values: { x: "1.5" } } }) as const));
  for (const [index, formula] of formulas.entries()) {
    const outcome = batched[index];
    assert.ok(outcome?.ok);
    assert.deepEqual(outcome.result, engine.evaluateFormula({ formula, values: { x: "1.5" } }));
  }
});

test("raw text and bytes, for what no typed request can be", async () => {
  const engine = await testEngine();
  const syntax = engine.raw('{"op":"formula.evaluate","input":{"formula":"1","values":{},}}');
  assert.ok(!syntax.ok && syntax.error.code === "ERR_JSON_SYNTAX");
  const utf8 = engine.raw(new Uint8Array([...new TextEncoder().encode('{"op":"formula.evaluate","input":{"formula":"'), 0xc0, 0xaf, ...new TextEncoder().encode('","values":{}}}')]));
  assert.ok(!utf8.ok && utf8.error.code === "ERR_INVALID_UTF8" && utf8.error.path === "input.formula");
  const lineFeed = engine.raw('{"op":"info"}\n{"op":"info"}');
  assert.ok(!lineFeed.ok && lineFeed.error.code === "CLIENT_LINE_BREAK");
  const ok = engine.raw('{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}');
  assert.ok(ok.ok && ok.result.quantile === "1.959963984540054235524594430520552");
  const many = engine.rawBatch(["{", '{"op":"info"}', "\uD800"]);
  assert.deepEqual(
    many.map((outcome) => (outcome.ok ? "ok" : outcome.error.code)),
    ["ERR_JSON_SYNTAX", "ok", "CLIENT_LONE_SURROGATE"],
  );
});

test("Monte Carlo: a fixed run with a seed and an adaptive run, both reproducible", async () => {
  const engine = await testEngine();
  const fixed = engine.evaluateModel(
    { formula: "x * y", quantities: { x: { estimate: 2, uncertainty: { kind: "standard", standardUncertainty: "0.1" } }, y: { estimate: 3, uncertainty: { kind: "rectangular", halfWidth: "0.2" } } }, coverageFactor: 2 },
    { monteCarlo: { kind: "fixed", trials: 20000, seed: 18446744073709551615n, coverageProbability: "0.95" } },
  );
  assert.ok(fixed.monteCarlo !== undefined);
  assert.equal(fixed.monteCarlo.trials, "20000");
  assert.equal(fixed.monteCarlo.seed, "18446744073709551615");
  assert.equal(fixed.monteCarlo.stabilized, undefined);
  assert.equal(fixed.coverageProbability, undefined);
  const again = engine.evaluateModel(
    { formula: "x * y", quantities: { x: { estimate: 2, uncertainty: { kind: "standard", standardUncertainty: "0.1" } }, y: { estimate: 3, uncertainty: { kind: "rectangular", halfWidth: "0.2" } } }, coverageFactor: 2 },
    { monteCarlo: { kind: "fixed", trials: 20000, seed: "18446744073709551615", coverageProbability: "0.95" } },
  );
  assert.deepEqual(again, fixed);
  const adaptive = engine.evaluateModel({ formula: "x + 1", quantities: { x: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: 1 } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" }, { monteCarlo: { kind: "adaptive", significantDigits: 1, maxTrials: 1_000_000 } });
  assert.ok(adaptive.monteCarlo !== undefined);
  assert.equal(typeof adaptive.monteCarlo.stabilized, "boolean");
  assert.equal(adaptive.monteCarlo.trialCap, "1000000");
  const exclusive = refusal(() =>
    engine.evaluateModel({ formula: "x", quantities: { x: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: 1 } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" }, { monteCarlo: { kind: "fixed", trials: 1000, coverageProbability: "0.9" } }),
  );
  assert.equal(exclusive.code, "ERR_EXCLUSIVE_FIELDS");
  assert.equal(exclusive.path, "options.monteCarlo.coverageProbability");
});

test("loading from bytes, a Response, a file URL, a path and a compiled module", async () => {
  const bytes = moduleBytes();
  const expected = { expectedSha256: moduleSha256() };
  const engines: MathEngine[] = [
    await loadMathEngine({ bytes }, expected),
    await loadMathEngine({ bytes: bytes.buffer }, expected),
    await loadMathEngine({ response: new Response(bytes) }, expected),
    await loadMathEngine({ response: Promise.resolve(new Response(bytes)) }, expected),
    await loadMathEngine({ url: pathToFileURL(testModule().path ?? defaultModuleUrl().pathname) }, expected),
  ];
  for (const engine of engines) {
    assert.equal(engine.identity.moduleSha256, moduleSha256());
    assert.equal(engine.identity.verified, true);
    assert.equal(engine.evaluateFormula({ formula: "1 + 1", values: {} }).value, "2");
  }
  const compiled = await WebAssembly.compile(bytes);
  const fromModule = await loadMathEngine({ module: compiled, sha256: moduleSha256() });
  assert.equal(fromModule.identity.verified, false);
  assert.equal(fromModule.evaluateFormula({ formula: "2 + 2", values: {} }).build.moduleSha256, moduleSha256());
});

test("the bytes are copied before they are hashed: changing them afterwards changes nothing", async () => {
  const bytes = moduleBytes();
  const pending = loadMathEngine({ bytes }, { expectedSha256: moduleSha256() });
  bytes.fill(0);
  const engine = await pending;
  assert.equal(engine.evaluateFormula({ formula: "3", values: {} }).value, "3");
});

test("a module that is not the pinned one is refused before it is compiled", async () => {
  const bytes = moduleBytes();
  const other = new Uint8Array(bytes);
  other[other.length - 1] = (other[other.length - 1] ?? 0) ^ 1;
  await assert.rejects(loadMathEngine({ bytes: other }, { expectedSha256: moduleSha256() }), (error: unknown) => error instanceof MathEngineLoadError && /SHA-256/.test(error.message));
  const truncated = bytes.subarray(0, Math.floor(bytes.length / 2));
  await assert.rejects(loadMathEngine({ bytes: truncated }, { expectedSha256: moduleSha256() }), MathEngineLoadError);
  await assert.rejects(loadMathEngine({ bytes: truncated }, { expectedSha256: sha256Hex(truncated) }), (error: unknown) => error instanceof MathEngineLoadError && /cannot be compiled/.test(error.message));
  await assert.rejects(loadMathEngine({ bytes }, { expectedSha256: "not a digest" }), MathEngineLoadError);
  await assert.rejects(loadMathEngine({ path: "/nonexistent/calibra_math_engine.wasm" }), MathEngineLoadError);
});

test("a module that does not have the engine's interface is refused", async () => {
  const importsEnvF = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00, 0x02, 0x09, 0x01, 0x03, 0x65, 0x6e, 0x76, 0x01, 0x66, 0x00, 0x00]);
  const module = await WebAssembly.compile(importsEnvF);
  await assert.rejects(loadMathEngine({ module, sha256: "0".repeat(64) }), (error: unknown) => error instanceof MathEngineLoadError && /imports env\.f/.test(error.message));
});

test("formula.check leaves the tree out when options.tree is false, and the fingerprints do not change", async () => {
  const engine = await testEngine();
  const full = engine.checkFormula({ formula: "a * (b + 1)" });
  const bare = engine.checkFormula({ formula: "a * (b + 1)" }, { tree: false });
  assert.equal(full.tree.kind, "binary");
  assert.equal("tree" in bare, false);
  assert.equal(bare.normalForm, full.normalForm);
  assert.equal(bare.inputFingerprint, full.inputFingerprint);
  assert.equal(bare.resultFingerprint, full.resultFingerprint);
  assert.equal(engine.checkFormula({ formula: "x" }, { tree: true }).tree.kind, "variable");
  const [withTree, withoutTree] = engine.batch([
    { op: "formula.check", input: { formula: "x + 1" } },
    { op: "formula.check", input: { formula: "x + 1" }, options: { tree: false } },
  ]);
  assert.ok(withTree.ok && withTree.result.tree.kind === "binary");
  assert.ok(withoutTree.ok && !("tree" in withoutTree.result));
});

test("ERR_UNKNOWN_IDENTIFIER lists every unknown name, in UTF-16 order, and the first", async () => {
  const engine = await testEngine();
  const unknown = refusal(() => engine.evaluateFormula({ formula: "b + a + c * zz + a", values: { c: 1 } }));
  assert.deepEqual(unknown.detail, { code: "ERR_UNKNOWN_IDENTIFIER", path: "input.formula", params: { identifier: "a", identifiers: ["a", "b", "zz"] }, message: unknown.message });
  const steps = engine.evaluateSteps({ values: { x: 1 }, steps: [{ name: "y", formula: "x + later + Z" }, { name: "later", formula: "1" }] });
  const first = steps.steps[0];
  assert.ok(first !== undefined && "error" in first);
  assert.deepEqual(first.error.params, { identifier: "Z", identifiers: ["Z", "later"] });
});

function modelWithMetadata(metadata: unknown): unknown {
  return { formula: "x", quantities: { x: { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, metadata } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" };
}

function workExceededLine(params: string): string {
  return `{"ok":false,"error":{"code":"ERR_WORK_EXCEEDED","path":"options.monteCarlo","params":${params},"message":"m"}}`;
}

test("a metadata value is text, a boolean or null: the client refuses a number before any call, the engine names it too", async () => {
  const engine = await testEngine();
  const model = modelWithMetadata;
  for (const value of [3, 3n, Number.NaN]) {
    const refused = refusal(() => Reflect.apply(engine.evaluateModel, undefined, [model({ note: "n", page: value })]));
    assert.deepEqual(refused.detail, { code: "CLIENT_METADATA_NUMBER", path: "input.quantities.x.metadata.page", params: {} });
  }
  const batched: unknown = Reflect.apply(engine.batch, undefined, [[{ op: "model.evaluate", input: model({ page: 3 }) }]]);
  assert.ok(Array.isArray(batched));
  const [outcome]: unknown[] = batched;
  assert.ok(typeof outcome === "object" && outcome !== null && Reflect.get(outcome, "ok") === false);
  assert.equal(Reflect.get(Reflect.get(outcome, "error"), "code"), "CLIENT_METADATA_NUMBER");
  const accepted = engine.evaluateModel({ formula: "x", quantities: { x: { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, metadata: { page: "3", checked: false, note: null } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" });
  assert.deepEqual({ ...accepted.budget[0]?.metadata }, { page: "3", checked: false, note: null });
  const values = engine.evaluateFormula({ formula: "metadata", values: { metadata: 3 } });
  assert.equal(values.value, "3", "a value named metadata is not metadata");
  const raw = engine.raw('{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"metadata":{"page":3}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}');
  assert.ok(!raw.ok);
  assert.deepEqual(raw.error.detail, { code: "ERR_WRONG_TYPE", path: "input.quantities.x.metadata.page", params: { expected: "metadata value", found: "number" }, message: raw.error.message });
});

test("every error of a Type A series is at its observations field, never at one element", async () => {
  const engine = await testEngine();
  const alone = refusal(() => engine.typeA({ observations: ["9e4931", "-9e4931"] }));
  assert.equal(alone.code, "ERR_RESULT_RANGE");
  assert.equal(alone.path, "input.observations");
  const inModel = refusal(() => engine.evaluateModel({ formula: "x", quantities: { x: { uncertainty: { kind: "typeA", observations: ["9e4931", "-9e4931"] } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" }));
  assert.equal(inModel.path, "input.quantities.x.uncertainty.observations");
});

test("a Type A source's default degrees of freedom is one input with the default written out", async () => {
  const engine = await testEngine();
  const model = (degreesOfFreedom?: number) =>
    engine.evaluateModel({ formula: "x", quantities: { x: { uncertainty: { kind: "typeA", observations: [1, 2, 4] }, ...(degreesOfFreedom === undefined ? {} : { degreesOfFreedom }) } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" });
  assert.equal(model().inputFingerprint, model(2).inputFingerprint);
  assert.notEqual(model().inputFingerprint, model(3).inputFingerprint);
});

test("Monte Carlo that is not reported: DIAG_MONTE_CARLO_UNAVAILABLE with its reason, no monteCarlo, the GUM result stands", async () => {
  const engine = await testEngine();
  const run = { monteCarlo: { kind: "fixed", trials: 10_000, seed: 1 } } as const;
  const cases = [
    { reason: "precision", input: { formula: "x", quantities: { x: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "1e-15" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } },
    { reason: "undefined", input: { formula: "sqrt(-abs(x - 1))", quantities: { x: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "1" }, sensitivity: 1 } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } },
    { reason: "overflow", input: { formula: "x", quantities: { x: { estimate: "1e308", uncertainty: { kind: "standard", standardUncertainty: "1e300" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } },
  ] as const satisfies readonly { reason: string; input: ModelInput }[];
  for (const { reason, input } of cases) {
    const result = engine.evaluateModel(input, run);
    assert.equal(result.monteCarlo, undefined, reason);
    const diagnostic = result.diagnostics.find((item) => item.code === "DIAG_MONTE_CARLO_UNAVAILABLE");
    assert.ok(diagnostic !== undefined && diagnostic.code === "DIAG_MONTE_CARLO_UNAVAILABLE");
    assert.equal(diagnostic.severity, "warning");
    assert.equal(diagnostic.params.reason, reason);
    assert.ok(result.expandedUncertainty !== "");
  }
});

test("the decoders hold the module to the new rules: ERR_WORK_EXCEEDED's shapes, no run beside DIAG_MONTE_CARLO_UNAVAILABLE, no number in metadata, the tree as asked", async () => {
  const engine = await testEngine();
  const module = { sha256: "0".repeat(64), verified: true };
  const refusalLine = workExceededLine;
  for (const params of ['{"maximumTrials":"1000"}', '{"trials":"17"}', "{}"]) assert.equal(decodeEnvelope(refusalLine(params)).ok, false);
  assert.throws(() => decodeEnvelope(refusalLine('{"maximumTrials":"1000","trials":"17"}')), MathEngineDecodeError);
  assert.throws(() => decodeEnvelope('{"ok":false,"error":{"code":"ERR_MONTE_CARLO_UNDEFINED","path":"options.monteCarlo","params":{"trials":"1"},"message":"m"}}'), MathEngineDecodeError);
  const withRun = engine.raw('{"op":"model.evaluate","input":{"formula":"x","quantities":{"x":{"estimate":1,"uncertainty":{"kind":"standard","standardUncertainty":1},"metadata":{"a":"b"}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"},"options":{"monteCarlo":{"kind":"fixed","trials":1000,"seed":1}}}');
  assert.ok(withRun.ok);
  const members = structuredClone(withRun.result);
  const at = { parent: undefined, key: "result" };
  decodeResult("model.evaluate", members, at, module);
  const unavailable = { ...members, diagnostics: [...(Array.isArray(members.diagnostics) ? members.diagnostics : []), { code: "DIAG_MONTE_CARLO_UNAVAILABLE", severity: "warning", params: { reason: "precision" } }] };
  assert.throws(() => decodeResult("model.evaluate", unavailable, at, module), (error: unknown) => error instanceof MathEngineDecodeError && error.path === "result.monteCarlo");
  const budget = Array.isArray(members.budget) ? members.budget : [];
  const numeric = { ...members, budget: budget.map((entry: unknown) => ({ ...(typeof entry === "object" ? entry : {}), metadata: { a: 3 } })) };
  assert.throws(() => decodeResult("model.evaluate", numeric, at, module), (error: unknown) => error instanceof MathEngineDecodeError && error.path === "result.budget[0].metadata.a");
  const check = engine.raw('{"op":"formula.check","input":{"formula":"x"}}');
  const bare = engine.raw('{"op":"formula.check","input":{"formula":"x"},"options":{"tree":false}}');
  assert.ok(check.ok && bare.ok);
  assert.throws(() => decodeResult("formula.check", bare.result, at, module), (error: unknown) => error instanceof MathEngineDecodeError && error.path === "result.tree");
  assert.throws(() => decodeResult("formula.check", check.result, at, module, { tree: false }), (error: unknown) => error instanceof MathEngineDecodeError && error.path === "result.tree");
  assert.equal("tree" in decodeResult("formula.check", bare.result, at, module, { tree: false }), false);
});

test("curve.fit through the client: a line by ordinary least squares, its covariance, its prediction, and its parameters stated by the observations", async () => {
  const engine = await testEngine();
  const fit = engine.fitCurve({
    model: { kind: "polynomial", degree: 1 },
    points: [
      { x: "1", y: "2.1" },
      { x: "2", y: "3.9" },
      { x: "3", y: "6.2" },
      { x: "4", y: "7.8" },
    ],
    evaluateAt: ["2.5"],
    coverageProbability: "0.95",
    degreesOfFreedomRule: "truncated",
  });
  // By hand: x̄ = 2.5, ȳ = 5, S_xx = 5, S_xy = 9.7, so b1 = 1.94 and b0 = 5 − 1.94·2.5 = 0.15; the residuals are
  // 0.01, −0.13, 0.23, −0.11, their squares sum to 0.082 and s² = 0.082/2 = 0.041; u²(b0) = s²(1/4 + 2.5²/5) = 0.0615,
  // u²(b1) = s²/5 = 0.0082, u(b0, b1) = −s²·2.5/5 = −0.0205; at x̄ the fitted value is ȳ with variance s²/4.
  assert.deepEqual(
    fit.parameters.map((parameter) => [parameter.name, parameter.value]),
    [
      ["b0", "0.15"],
      ["b1", "1.94"],
    ],
  );
  assert.deepEqual(fit.covariance, [
    ["0.0615", "-0.0205"],
    ["-0.0205", "0.0082"],
  ]);
  assert.equal(fit.residualSumOfSquares, "0.082");
  assert.equal(fit.degreesOfFreedom, "2");
  assert.equal(fit.predictions[0]?.value, "5");
  assert.equal(fit.predictions[0]?.coverageDegreesOfFreedom, "2");
  // The quantities are keyed by names that are data: the observations y1 … y4, each with the residual variance and the
  // fit's degrees of freedom, and the parameters stated by their exact sensitivities to the observations.
  assert.deepEqual(Object.keys(fit.quantities ?? {}), ["y1", "y2", "y3", "y4", "b0", "b1"]);
  assert.deepEqual(fit.quantities?.y1, { estimate: "2.1", uncertainty: { kind: "standard", variance: "0.041" }, degreesOfFreedom: "2" });
  const slope = fit.quantities?.b1;
  assert.equal(slope?.estimate, "1.94");
  assert.equal(slope?.uncertainty.kind, "influences");
  assert.deepEqual(
    slope?.uncertainty.kind === "influences" ? Object.entries(slope.uncertainty.sensitivities) : [],
    [
      ["y1", "-0.3"],
      ["y2", "-0.1"],
      ["y3", "0.1"],
      ["y4", "0.3"],
    ],
  );
  // Taken back by a model, the stated parameters give the prediction's variance with their correlation: s²/4.
  const later = engine.evaluateModel({
    formula: "b0 + b1 * 2.5",
    quantities: fit.quantities ?? {},
    coverageFactor: "2",
  });
  assert.equal(later.value, "5");
  assert.equal(later.combinedVariance, "0.01025");
});

test("contract 1.4 through the client: the fitted values, a fit with a shared influence, worked by hand", async () => {
  const engine = await testEngine();
  // The line through (1, 1), (2, 3), (3, 2) by ordinary least squares: b = (1, 1/2), ŷ = 3/2, 2, 5/2, residuals −1/2, 1,
  // −1/2, s² = (1/4 + 1 + 1/4)/1 = 3/2, u²(ŷ₁) = s²·(1/3 + 1/2) = 5/4, u²(ŷ₂) = s²/3 = 1/2.
  const plain = engine.fitCurve({
    model: { kind: "polynomial", degree: 1 },
    points: [
      { x: 1, y: 1 },
      { x: 2, y: 3 },
      { x: 3, y: 2 },
    ],
    coverageFactor: "2",
  });
  assert.deepEqual(
    plain.fitted.map((point) => [point.value, point.residual, point.standardUncertainty]),
    [
      ["1.5", "-0.5", "1.118033988749894848204586834365638"],
      ["2", "1", "0.707106781186547524400844362104849"],
      ["2.5", "-0.5", "1.118033988749894848204586834365638"],
    ],
  );
  assert.equal(plain.fitted[1]?.expandedUncertainty, "1.414213562373095048801688724209698");
  // Two points (0, 1), (2, 3), own u = 0.1 each, and a shared offset o of u = 0.1 (sensitivity 1 on both): the line goes
  // through both, b = (1, 1); with Φ = [[1, 0], [1, 2]] and V = [[0.02, 0.01], [0.01, 0.02]], U(b) = Φ⁻¹VΦ⁻ᵀ =
  // [[0.02, −0.005], [−0.005, 0.005]]; at x = 1 the prediction's variance is 0.02 − 0.01 + 0.005 = 0.015.
  const shared = engine.fitCurve({
    model: { kind: "polynomial", degree: 1 },
    points: [
      { x: 0, y: 1, standardUncertainty: "0.1", influences: { o: 1 } },
      { x: 2, y: 3, standardUncertainty: "0.1", influences: { o: 1 } },
    ],
    quantities: { o: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "0.1" } } },
    evaluateAt: ["1"],
  });
  assert.deepEqual(
    shared.parameters.map((parameter) => [parameter.value, parameter.standardUncertainty]),
    [
      ["1", "0.1414213562373095048801688724209698"],
      ["1", "0.0707106781186547524400844362104849"],
    ],
  );
  assert.deepEqual(shared.covariance, [
    ["0.02", "-0.005"],
    ["-0.005", "0.005"],
  ]);
  assert.equal(shared.predictions[0]?.value, "2");
  assert.equal(shared.predictions[0]?.standardUncertainty, "0.1224744871391589049098642037352946");
  assert.deepEqual(
    shared.fitted.map((point) => point.residual),
    ["0", "0"],
  );
  // The intercept stated down to the shared quantity: b0 is the first observation, which carries the offset, so its
  // sensitivities are 1 to y1's own part, 0 to y2's and 1 to o.
  const intercept = shared.quantities?.b0;
  assert.deepEqual(intercept?.uncertainty.kind === "influences" ? Object.entries(intercept.uncertainty.sensitivities) : [], [
    ["y1", "1"],
    ["y2", "0"],
    ["o", "1"],
  ]);
});

test("contract 1.4 through the client: the dominant contribution's factors, the price of a run, and its work", async () => {
  const engine = await testEngine();
  // With no rest the convolution is the rectangular distribution itself: k = p·√3 = √0.75 at p = 0.5.
  const alone = engine.dominantCoverageFactor({ distribution: "rectangular", coverageProbability: "0.5", ratio: "0" });
  assert.equal(alone.convolutionCoverageFactor, "0.8660254037844386467637231707529362");
  assert.equal(alone.distributionCoverageFactor, "0.8660254037844386467637231707529362");
  // At u_R/u_1 = 0.3 and p = 0.9545 (mpmath at 50 and 70 digits, Arb's enclosures: the review's 92.9 %).
  const edge = engine.dominantCoverageFactor({ distribution: "rectangular", coverageProbability: "0.9545", ratio: "0.3" });
  assert.equal(edge.convolutionCoverageFactor, "1.748283030368573274573042182801597");
  assert.equal(edge.distributionFactorCoverage, "0.9291509099026961733364939992554636");
  // One normal input and a + 1 cost 57 units a trial (mc::cost: a trial 33, a normal deviate 23, an addition 1), with no
  // data-dependent path: 1 000 trials cost 999·57 + 57 = 57 000 at most, and the run does exactly that.
  const model = {
    formula: "a + 1",
    quantities: { a: { estimate: "0", uncertainty: { kind: "standard", standardUncertainty: "1" } } },
    coverageProbability: "0.95",
    degreesOfFreedomRule: "fractional",
  } as const satisfies ModelInput;
  const run = { kind: "fixed", trials: 1000, seed: 1 } as const;
  const price = engine.estimateModel(model, { secondOrder: false, monteCarlo: run });
  assert.equal(price.unavailable, undefined);
  if (price.unavailable === undefined) {
    assert.deepEqual([price.trialWork, price.trialWorkBound, price.trials, price.workLimit, price.maximumWork], ["57", "57", "1000", "500000000", "57000"]);
  }
  const ran = engine.evaluateModel(model, { secondOrder: false, monteCarlo: { ...run, maxWork: 100000 } });
  assert.equal(ran.monteCarlo?.work, "57000");
  assert.equal(ran.monteCarlo?.workLimit, "100000");
});

test("contract 1.4 through the client: a joint request with a measurand's own coverage, its fingerprints, and a joint run", async () => {
  const engine = await testEngine();
  const quantities = {
    x1: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "1" } },
    x2: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "1" } },
    x3: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "1" } },
  } as const;
  const joint = engine.evaluateJoint(
    {
      quantities,
      measurands: [
        { name: "y1", formula: "x1 + x3" },
        { name: "y2", formula: "x2 + x3", coverageFactor: "2" },
      ],
      coverageProbability: "0.95",
      degreesOfFreedomRule: "fractional",
    },
    { secondOrder: false, monteCarlo: { kind: "fixed", trials: 100000, seed: 3, coverageProbability: "0.95" } },
  );
  // JCGM 102 9.2.2: U_y = [[2, 1], [1, 2]] exactly; the second measurand at its own k = 2, so U = 2·√2.
  assert.deepEqual(joint.covariance, [
    ["2", "1"],
    ["1", "2"],
  ]);
  assert.equal(joint.measurands[1]?.coverageFactor, "2");
  assert.equal(joint.measurands[1]?.expandedUncertainty, "2.828427124746190097603377448419396");
  // Each measurand's fingerprints are model.evaluate's of its formula over its own quantities at its own coverage.
  const lone = engine.evaluateModel(
    { formula: "x2 + x3", quantities: { x2: quantities.x2, x3: quantities.x3 }, coverageFactor: "2" },
    { secondOrder: false },
  );
  assert.equal(joint.measurands[1]?.inputFingerprint, lone.inputFingerprint);
  assert.equal(joint.measurands[1]?.resultFingerprint, lone.resultFingerprint);
  // The run: each sample covariance within four of its standard errors of the exact one.
  const sample = joint.monteCarlo;
  assert.equal(sample?.trials, "100000");
  for (const [row, column, exact] of [
    [0, 0, 2],
    [0, 1, 1],
    [1, 1, 2],
  ] as const) {
    const value = Number(sample?.covariance[row]?.[column]);
    const error = Number(sample?.covarianceStandardError[row]?.[column]);
    assert.ok(Math.abs(value - exact) <= 4 * error, `${row}, ${column}: ${value} ± ${error}`);
  }
  assert.equal(joint.measurands[0]?.monteCarlo?.trials, "100000");
});

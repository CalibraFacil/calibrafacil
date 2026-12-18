// The requests that make the engine recurse the deepest, one per recursive
// path. They are what the stack size of the module is measured and tested
// with (stack-probe.ts) and what the hostile-input test sends (hostile.test.ts).
// Each is a request the engine accepts or answers with an engine error; none
// is refused at the door for its depth.

/** `value::json::MAX_DEPTH` of the engine: the deepest nesting of arrays and objects its reader accepts. */
export const MAX_JSON_DEPTH = 1200;

/** The formula limits of the widest request the engine's options allow, plus the expression length of the reader's cap. */
export const WIDE_LIMITS = '{"maxExpressionLength":100000,"maxAstDepth":500,"maxAstNodes":1000000,"maxIdentifierLength":96,"maxNumberLiteralLength":128,"maxExponentMagnitude":12}';

export interface DeepRequest {
  readonly name: string;
  readonly text: string;
}

function request(op: string, argsText: string): string {
  return `{"op":"${op}","args":[${argsText}]}`;
}

/** `levels` nested layers of `open`...`close` around `core`. */
function wrap(open: string, core: string, close: string, levels: number): string {
  return open.repeat(levels) + core + close.repeat(levels);
}

/** A JSON value nested to exactly `depth` levels of arrays and objects, root included (the request object is level 1, `args` level 2). */
export function canonicalJsonNesting(kind: "alternating" | "arrays" | "objects", depth: number, op = "canonicalJson"): string {
  const levels = depth - 2;
  if (kind === "arrays") return request(op, wrap("[", "1", "]", levels));
  if (kind === "objects") return request(op, wrap('{"a":', "1", "}", levels));
  const pairs = Math.floor(levels / 2);
  const odd = levels % 2 === 1;
  const inner = wrap('{"a":[', "1", '],"b":1}', pairs);
  return request(op, odd ? `[${inner}]` : inner);
}

/** A tagged value (README, "Values") that nests through the three JSON levels of each `$js` layer. */
export function taggedNesting(tag: "object" | "record", depth: number): string {
  const layers = Math.floor((depth - 2) / 3);
  const open = tag === "object" ? '{"$js":"object","tag":"Object","entries":[["k",' : '{"$js":"record","entries":[["$js",';
  return request("canonicalJson", wrap(open, "1", "]]}", layers));
}

/** An AST that leans left `depth` levels: validateAst walks it, parseFormula would build it. */
export function leaningAst(depth: number): string {
  let ast = '{"kind":"Variable","name":"x"}';
  for (let level = 1; level < depth; level += 1) ast = `{"kind":"BinaryExpression","operator":"+","left":${ast},"right":{"kind":"Variable","name":"x"}}`;
  return ast;
}

export function formulaNesting(path: "parens" | "unary" | "call", levels: number): string {
  const text = path === "parens" ? wrap("(", "x", ")", levels) : path === "unary" ? "-".repeat(levels) + "x" : wrap("abs(", "x", ")", levels);
  return request("internal.parseFormula", `${JSON.stringify(text)},${WIDE_LIMITS}`);
}

export function formulaChain(operator: "+" | "*", terms: number): string {
  return request("internal.parseFormula", `${JSON.stringify(Array.from({ length: terms }, () => "a").join(operator))},${WIDE_LIMITS}`);
}

/** `engine.evaluateFormula` of an expression the options allow to nest 500 levels, in both numeric modes: the evaluator recurses on the tree. */
export function evaluation(mode: "number" | "decimal", expression: string): string {
  return `{"op":"engine.evaluateFormula","engine":{"numericMode":"${mode}","maxAstDepth":500,"maxAstNodes":2000,"maxExpressionLength":5000},"args":[${JSON.stringify(expression)},{"x":"1"}]}`;
}

export function deepRequests(): DeepRequest[] {
  const depth = MAX_JSON_DEPTH;
  return [
    { name: "json alternating objects and arrays, canonicalJson", text: canonicalJsonNesting("alternating", depth) },
    { name: "json alternating, fingerprintCanonical", text: canonicalJsonNesting("alternating", depth, "fingerprintCanonical") },
    { name: "json arrays only", text: canonicalJsonNesting("arrays", depth) },
    { name: "json objects only", text: canonicalJsonNesting("objects", depth) },
    { name: "tagged objects", text: taggedNesting("object", depth) },
    { name: "tagged records", text: taggedNesting("record", depth) },
    { name: "formula parentheses at maxAstDepth 500", text: formulaNesting("parens", 500) },
    { name: "formula unary minus at maxAstDepth 500", text: formulaNesting("unary", 500) },
    { name: "formula calls at maxAstDepth 500", text: formulaNesting("call", 500) },
    { name: "formula chain of 49999 additions", text: formulaChain("+", 50000) },
    { name: "formula chain of 49999 multiplications", text: formulaChain("*", 50000) },
    { name: "evaluateFormula, 499 chained additions, number mode", text: evaluation("number", Array.from({ length: 500 }, () => "x").join("+")) },
    { name: "evaluateFormula, 499 chained additions, decimal mode", text: evaluation("decimal", Array.from({ length: 500 }, () => "x").join("+")) },
    { name: "evaluateFormula, 250 nested calls, decimal mode", text: evaluation("decimal", wrap("abs(", "x", ")", 250)) },
    { name: "evaluateFormula, 499 nested parentheses, number mode", text: evaluation("number", wrap("(", "x", ")", 499)) },
    { name: "symbolicDerivative of a left-leaning AST, depth 1190", text: request("internal.symbolicDerivative", `${leaningAst(1190)},"x"`) },
    { name: "numericalDerivative of a left-leaning AST, depth 1190", text: request("internal.numericalDerivative", `${leaningAst(1190)},"x",{"x":0.001},{"maxExponentMagnitude":12,"decimalPrecision":16}`) },
    { name: "validateAst of a left-leaning AST, depth 1190", text: request("internal.validateAst", `${leaningAst(1190)},${WIDE_LIMITS.replace('"maxAstDepth":500', '"maxAstDepth":100000')}`) },
  ];
}

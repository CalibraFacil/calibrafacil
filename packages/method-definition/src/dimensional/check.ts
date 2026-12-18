import type { SyntaxNode } from "@calibra-facil/math-engine/client";
import {
  parseUnitExpression,
  rational,
  type Rational,
} from "@calibra-facil/shared/units";

import type { MethodEngine } from "../engine";
import { parseAggregates, replaceAggregates } from "../expression";
import {
  concreteExpr,
  dimensionlessExpr,
  divExpr,
  formatDimExpr,
  isDimensionlessExpr,
  isFullyConcrete,
  mulExpr,
  powExpr,
  unify,
  wildcardExpr,
  type DimExpr,
} from "./dim-expr";

type DimensionalDiagnosticCode =
  | "DIMENSIONAL_MISMATCH"
  | "DIMENSIONAL_EXPONENT"
  | "DIMENSIONAL_TRANSCENDENTAL_ARGUMENT"
  | "DIMENSIONAL_RESULT_UNIT";

export interface DimensionalDiagnostic {
  readonly code: DimensionalDiagnosticCode;
  readonly formulaId: string;
  readonly message: string;
  readonly detail: {
    readonly fragment: string;
    readonly left?: string;
    readonly right?: string;
  };
}

export interface DimensionalFieldInput {
  readonly symbol: string;
  readonly unit?: string | null;
}

export interface DimensionalFormulaInput {
  readonly id: string;
  readonly expression: string;
  readonly resultUnit?: string | null;
  readonly resultSymbol?: string | null;
}

export interface CheckMethodDimensionsInput {
  readonly fields: readonly DimensionalFieldInput[];
  readonly quantities?: readonly DimensionalFieldInput[];
  readonly formulas: readonly DimensionalFormulaInput[];
}

const TRANSCENDENTAL = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "log",
  "log10",
  "exp",
]);
const PRESERVING = new Set(["abs", "floor", "ceil", "round"]);

const HALF: Rational = rational(1, 2);

const CANONICAL_LITERAL = /^([0-9]+)(?:\.([0-9]+))?(?:E([+-][0-9]+))?$/;

function literalRational(value: string): Rational | null {
  const match = CANONICAL_LITERAL.exec(value);
  if (!match) return null;
  const fraction = match[2] ?? "";
  const exponent = Number(match[3] ?? "0") - fraction.length;
  const digits = Number(`${match[1] ?? ""}${fraction}`);
  if (!Number.isSafeInteger(digits) || Math.abs(exponent) > 15) return null;
  const scale = 10 ** Math.abs(exponent);
  if (!Number.isSafeInteger(scale)) return null;
  if (exponent >= 0) {
    const numerator = digits * scale;
    return Number.isSafeInteger(numerator) ? rational(numerator) : null;
  }
  return rational(digits, scale);
}

function numericLiteralRational(node: SyntaxNode): Rational | null {
  if (node.kind === "literal") return literalRational(node.value);
  if (node.kind === "negate" && node.operand.kind === "literal") {
    const value = literalRational(node.operand.value);
    return value ? rational(-value.n, value.d) : null;
  }
  return null;
}

function needsParens(node: SyntaxNode): boolean {
  return node.kind === "binary" || node.kind === "negate";
}

function formatAst(node: SyntaxNode): string {
  const operand = (child: SyntaxNode) =>
    needsParens(child) ? `(${formatAst(child)})` : formatAst(child);
  switch (node.kind) {
    case "literal":
      return node.value;
    case "variable":
      return node.name;
    case "negate":
      return `-${operand(node.operand)}`;
    case "binary":
      return `${operand(node.left)} ${node.operator} ${operand(node.right)}`;
    case "call":
      return `${node.function}(${node.arguments.map(formatAst).join(", ")})`;
  }
}

interface InferenceContext {
  readonly symbols: Map<string, DimExpr>;
  readonly diagnostics: DimensionalDiagnostic[];
  readonly formulaId: string;
  nextWildcard: number;
}

function fresh(ctx: InferenceContext): DimExpr {
  const id = ctx.nextWildcard;
  ctx.nextWildcard += 1;
  return wildcardExpr(id);
}

function resolveSymbol(ctx: InferenceContext, name: string): DimExpr {
  const existing = ctx.symbols.get(name);
  if (existing) return existing;
  const created = fresh(ctx);
  ctx.symbols.set(name, created);
  return created;
}

function addDiagnostic(
  ctx: InferenceContext,
  code: DimensionalDiagnosticCode,
  message: string,
  fragment: string,
  left?: string,
  right?: string,
): void {
  ctx.diagnostics.push({
    code,
    formulaId: ctx.formulaId,
    message,
    detail: {
      fragment,
      ...(left ? { left } : {}),
      ...(right ? { right } : {}),
    },
  });
}

function inferBinary(
  ctx: InferenceContext,
  node: Extract<SyntaxNode, { kind: "binary" }>,
): DimExpr {
  const left = infer(ctx, node.left);
  if (node.operator === "*") return mulExpr(left, infer(ctx, node.right));
  if (node.operator === "/") return divExpr(left, infer(ctx, node.right));
  if (node.operator === "+" || node.operator === "-") {
    const right = infer(ctx, node.right);
    const result = unify(left, right);
    if (!result.ok) {
      addDiagnostic(
        ctx,
        "DIMENSIONAL_MISMATCH",
        `Soma/subtração combina grandezas de dimensões incompatíveis (${formatDimExpr(left)} e ${formatDimExpr(right)}).`,
        formatAst(node),
        formatDimExpr(left),
        formatDimExpr(right),
      );
    }
    return result.dim;
  }
  const exponent = infer(ctx, node.right);
  const exponentDimensionless = unify(exponent, dimensionlessExpr());
  if (!exponentDimensionless.ok) {
    addDiagnostic(
      ctx,
      "DIMENSIONAL_EXPONENT",
      `O expoente deve ser adimensional, mas tem dimensão ${formatDimExpr(exponent)}.`,
      formatAst(node),
      formatDimExpr(exponent),
    );
    return fresh(ctx);
  }
  const literalExponent = numericLiteralRational(node.right);
  if (isFullyConcrete(left) && !isDimensionlessExpr(left)) {
    if (literalExponent) return powExpr(left, literalExponent);
    addDiagnostic(
      ctx,
      "DIMENSIONAL_EXPONENT",
      `Base dimensional (${formatDimExpr(left)}) elevada a um expoente variável — o expoente de uma grandeza dimensional deve ser um literal racional.`,
      formatAst(node),
      formatDimExpr(left),
    );
    return fresh(ctx);
  }
  if (isFullyConcrete(left)) return dimensionlessExpr();
  if (literalExponent) return powExpr(left, literalExponent);
  return fresh(ctx);
}

function inferCall(
  ctx: InferenceContext,
  node: Extract<SyntaxNode, { kind: "call" }>,
): DimExpr {
  const fn = node.function;

  if (TRANSCENDENTAL.has(fn)) {
    const arg = node.arguments[0];
    const argDim = arg ? infer(ctx, arg) : dimensionlessExpr();
    if (!unify(argDim, dimensionlessExpr()).ok) {
      addDiagnostic(
        ctx,
        "DIMENSIONAL_TRANSCENDENTAL_ARGUMENT",
        `O argumento de ${fn}() deve ser adimensional, mas tem dimensão ${formatDimExpr(argDim)}.`,
        formatAst(node),
        formatDimExpr(argDim),
      );
    }
    return dimensionlessExpr();
  }

  if (fn === "sqrt") {
    const arg = node.arguments[0];
    const argDim = arg ? infer(ctx, arg) : dimensionlessExpr();
    return powExpr(argDim, HALF);
  }

  if (PRESERVING.has(fn)) {
    const arg = node.arguments[0];
    return arg ? infer(ctx, arg) : dimensionlessExpr();
  }

  if (fn === "min" || fn === "max") {
    let acc: DimExpr | null = null;
    for (const arg of node.arguments) {
      const argDim = infer(ctx, arg);
      if (acc === null) {
        acc = argDim;
        continue;
      }
      const result = unify(acc, argDim);
      if (!result.ok) {
        addDiagnostic(
          ctx,
          "DIMENSIONAL_MISMATCH",
          `${fn}() combina grandezas de dimensões incompatíveis (${formatDimExpr(acc)} e ${formatDimExpr(argDim)}).`,
          formatAst(node),
          formatDimExpr(acc),
          formatDimExpr(argDim),
        );
      }
      acc = result.dim;
    }
    return acc ?? dimensionlessExpr();
  }

  if (fn === "student_t_inverse_2t") {
    for (const arg of node.arguments) {
      const argDim = infer(ctx, arg);
      if (!unify(argDim, dimensionlessExpr()).ok) {
        addDiagnostic(
          ctx,
          "DIMENSIONAL_TRANSCENDENTAL_ARGUMENT",
          `Os argumentos de student_t_inverse_2t() devem ser adimensionais, mas um tem dimensão ${formatDimExpr(argDim)}.`,
          formatAst(node),
          formatDimExpr(argDim),
        );
      }
    }
    return dimensionlessExpr();
  }

  if (fn === "if_zero") {
    if (node.arguments[0]) infer(ctx, node.arguments[0]);
    const thenNode = node.arguments[1];
    const elseNode = node.arguments[2];
    const thenDim = thenNode ? infer(ctx, thenNode) : dimensionlessExpr();
    const elseDim = elseNode ? infer(ctx, elseNode) : dimensionlessExpr();
    const result = unify(thenDim, elseDim);
    if (!result.ok) {
      addDiagnostic(
        ctx,
        "DIMENSIONAL_MISMATCH",
        `Os ramos de if_zero() têm dimensões incompatíveis (${formatDimExpr(thenDim)} e ${formatDimExpr(elseDim)}).`,
        formatAst(node),
        formatDimExpr(thenDim),
        formatDimExpr(elseDim),
      );
    }
    return result.dim;
  }

  for (const arg of node.arguments) infer(ctx, arg);
  return fresh(ctx);
}

function infer(ctx: InferenceContext, node: SyntaxNode): DimExpr {
  switch (node.kind) {
    case "literal":
      return fresh(ctx);
    case "variable":
      return resolveSymbol(ctx, node.name);
    case "negate":
      return infer(ctx, node.operand);
    case "binary":
      return inferBinary(ctx, node);
    case "call":
      return inferCall(ctx, node);
  }
}

function unitDimExpr(unit: string | null | undefined): DimExpr | null {
  if (typeof unit !== "string" || unit.trim() === "") return null;
  const parsed = parseUnitExpression(unit);
  return parsed.ok ? concreteExpr(parsed.dimension) : null;
}

function dimensionalText(expression: string): string | null {
  const parsed = parseAggregates(expression, () => true);
  if (!parsed.ok) return null;
  return replaceAggregates(expression, parsed.calls, (call) => {
    const items = call.items.map((item) =>
      item.kind === "name" ? item.name : `(${item.value})`,
    );
    return items.length === 1
      ? `(${items[0] ?? "0"})`
      : `min(${items.join(",")})`;
  });
}

function parseTrees(
  formulas: readonly DimensionalFormulaInput[],
  engine: MethodEngine,
): (SyntaxNode | null)[] {
  const texts = formulas.map((formula) => dimensionalText(formula.expression));
  const requests = texts.flatMap((text) =>
    text === null
      ? []
      : [{ op: "formula.check" as const, input: { formula: text } }],
  );
  const outcomes = requests.length === 0 ? [] : engine.batch(requests);
  let next = 0;
  return texts.map((text) => {
    if (text === null) return null;
    const outcome = outcomes[next];
    next += 1;
    return outcome?.ok ? outcome.result.tree : null;
  });
}

export function checkMethodDimensions(
  input: CheckMethodDimensionsInput,
  engine: MethodEngine,
): DimensionalDiagnostic[] {
  const diagnostics: DimensionalDiagnostic[] = [];
  const symbols = new Map<string, DimExpr>();
  let nextWildcard = 0;

  const declare = (entry: DimensionalFieldInput): void => {
    const concrete = unitDimExpr(entry.unit);
    const existing = symbols.get(entry.symbol);
    if (concrete) {
      symbols.set(entry.symbol, concrete);
    } else if (!existing) {
      nextWildcard += 1;
      symbols.set(entry.symbol, wildcardExpr(nextWildcard - 1));
    }
  };

  for (const field of input.fields) declare(field);
  for (const quantity of input.quantities ?? []) declare(quantity);

  const trees = parseTrees(input.formulas, engine);
  input.formulas.forEach((formula, index) => {
    const ast = trees[index];
    if (!ast) return;

    const ctx: InferenceContext = {
      symbols,
      diagnostics,
      formulaId: formula.id,
      nextWildcard,
    };
    const inferred = infer(ctx, ast);
    nextWildcard = ctx.nextWildcard;

    const declaredResult = unitDimExpr(formula.resultUnit);
    if (declaredResult) {
      const result = unify(inferred, declaredResult);
      if (!result.ok) {
        diagnostics.push({
          code: "DIMENSIONAL_RESULT_UNIT",
          formulaId: formula.id,
          message: `A dimensão calculada (${formatDimExpr(inferred)}) não corresponde à unidade declarada do resultado (${formatDimExpr(declaredResult)}).`,
          detail: {
            fragment: formula.expression,
            left: formatDimExpr(inferred),
            right: formatDimExpr(declaredResult),
          },
        });
      }
    }

    const symbolDim = symbolDimensionForResult(declaredResult, inferred, () => {
      nextWildcard += 1;
      return wildcardExpr(nextWildcard - 1);
    });
    symbols.set(formula.id, symbolDim);
    if (formula.resultSymbol) symbols.set(formula.resultSymbol, symbolDim);
  });

  return diagnostics;
}

function symbolDimensionForResult(
  declaredResult: DimExpr | null,
  inferred: DimExpr,
  freshWildcard: () => DimExpr,
): DimExpr {
  if (declaredResult) return declaredResult;
  if (isFullyConcrete(inferred)) return inferred;
  return freshWildcard();
}

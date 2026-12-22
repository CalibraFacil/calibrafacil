import {
  canonicalDecimalText,
  type DecimalText,
} from "@calibra-facil/math-engine";
import {
  canonicalDecimalText as writtenCanonical,
  negateDecimal,
  parseDecimal,
} from "@calibra-facil/shared/decimal";

type Token =
  | { kind: "identifier"; text: string; start: number; end: number }
  | { kind: "number"; text: string; start: number; end: number }
  | { kind: "punctuation"; text: string; start: number; end: number }
  | { kind: "other"; text: string; start: number; end: number };

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/y;
const NUMBER = /(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y;
const PUNCTUATION = new Set(["(", ")", "[", "]", ",", "+", "-", "*", "/", "^"]);

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === " " || char === "\t" || char === "\n" || char === "\r") {
      index += 1;
      continue;
    }
    IDENTIFIER.lastIndex = index;
    const identifier = IDENTIFIER.exec(text);
    if (identifier) {
      const end = index + identifier[0].length;
      tokens.push({
        kind: "identifier",
        text: identifier[0],
        start: index,
        end,
      });
      index = end;
      continue;
    }
    NUMBER.lastIndex = index;
    const number = NUMBER.exec(text);
    if (number) {
      const end = index + number[0].length;
      tokens.push({ kind: "number", text: number[0], start: index, end });
      index = end;
      continue;
    }
    const kind = PUNCTUATION.has(char) ? "punctuation" : "other";
    tokens.push({ kind, text: char, start: index, end: index + 1 });
    index += 1;
  }
  return tokens;
}

const FORMULA_LITERAL = /^[0-9]*(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

export function formulaLiteralDecimal(
  written: string,
  negative: boolean,
): DecimalText | undefined {
  if (!FORMULA_LITERAL.test(written)) return undefined;
  const exact = parseDecimal(written);
  if (exact === null) return undefined;
  return canonicalDecimalText(
    writtenCanonical(negative ? negateDecimal(exact) : exact),
  );
}

export type AggregateFunction =
  | "mean"
  | "std"
  | "min"
  | "max"
  | "first"
  | "count";

export type AggregateItem =
  | { kind: "name"; name: string }
  | { kind: "literal"; value: DecimalText };

export type AggregateCall = {
  fn: AggregateFunction;
  ddof: number;
  list: boolean;
  items: AggregateItem[];
  start: number;
  end: number;
};

export type AggregateParse =
  | { ok: true; calls: AggregateCall[] }
  | { ok: false; problem: string };

function isAggregateFunction(text: string): text is AggregateFunction {
  return (
    text === "mean" ||
    text === "std" ||
    text === "min" ||
    text === "max" ||
    text === "first" ||
    text === "count"
  );
}

function closingIndex(tokens: readonly Token[], open: number): number {
  let depth = 0;
  for (let index = open; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind !== "punctuation") continue;
    if (token.text === "(" || token.text === "[") depth += 1;
    if (token.text === ")" || token.text === "]") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function splitArguments(tokens: readonly Token[]): Token[][] {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === "punctuation") {
      if (token.text === "(" || token.text === "[") depth += 1;
      if (token.text === ")" || token.text === "]") depth -= 1;
      if (token.text === "," && depth === 0) {
        parts.push([]);
        continue;
      }
    }
    parts[parts.length - 1]?.push(token);
  }
  return parts;
}

function listItem(tokens: readonly Token[]): AggregateItem | undefined {
  const [first, second, third] = tokens;
  if (first?.kind === "identifier" && second === undefined) {
    return { kind: "name", name: first.text };
  }
  if (first?.kind === "number" && second === undefined) {
    const value = formulaLiteralDecimal(first.text, false);
    return value === undefined ? undefined : { kind: "literal", value };
  }
  if (
    first?.kind === "punctuation" &&
    first.text === "-" &&
    second?.kind === "number" &&
    third === undefined
  ) {
    const value = formulaLiteralDecimal(second.text, true);
    return value === undefined ? undefined : { kind: "literal", value };
  }
  return undefined;
}

function operandItems(
  tokens: readonly Token[],
): { list: boolean; items: AggregateItem[] } | undefined {
  const [first] = tokens;
  const last = tokens[tokens.length - 1];
  if (
    first?.kind === "punctuation" &&
    first.text === "[" &&
    last?.kind === "punctuation" &&
    last.text === "]" &&
    tokens.length >= 3
  ) {
    const items: AggregateItem[] = [];
    for (const part of splitArguments(tokens.slice(1, -1))) {
      const item = listItem(part);
      if (item === undefined) return undefined;
      items.push(item);
    }
    return { list: true, items };
  }
  if (first?.kind === "identifier" && tokens.length === 1) {
    return { list: false, items: [{ kind: "name", name: first.text }] };
  }
  return undefined;
}

export function parseAggregates(
  text: string,
  isSeriesName: (name: string) => boolean,
): AggregateParse {
  const tokens = tokenize(text);
  const calls: AggregateCall[] = [];
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    const next = tokens[index + 1];
    if (
      token?.kind !== "identifier" ||
      !isAggregateFunction(token.text) ||
      next?.kind !== "punctuation" ||
      next.text !== "("
    ) {
      index += 1;
      continue;
    }
    const fn = token.text;
    const close = closingIndex(tokens, index + 1);
    if (close < 0) return { ok: false, problem: `${fn}( is not closed` };
    const closeToken = tokens[close];
    if (closeToken?.text !== ")") {
      return {
        ok: false,
        problem: `${fn}( is closed by ${closeToken?.text ?? ""}`,
      };
    }
    const args = splitArguments(tokens.slice(index + 2, close));
    const operand = args[0] ? operandItems(args[0]) : undefined;
    if (fn === "min" || fn === "max") {
      const firstItem = operand?.items[0];
      const aggregate =
        args.length === 1 &&
        operand !== undefined &&
        (operand.list ||
          (firstItem?.kind === "name" && isSeriesName(firstItem.name)));
      if (!aggregate || operand === undefined) {
        index += 2;
        continue;
      }
      calls.push({
        fn,
        ddof: 0,
        list: operand.list,
        items: operand.items,
        start: token.start,
        end: closeToken.end,
      });
      index = close + 1;
      continue;
    }
    if (operand === undefined) {
      return {
        ok: false,
        problem: `${fn}() takes a name or a list such as [a, b, c]`,
      };
    }
    let ddof = 1;
    if (fn === "std" && args.length === 2) {
      const [ddofToken, extra] = args[1] ?? [];
      if (
        ddofToken?.kind !== "number" ||
        extra !== undefined ||
        !/^[0-9]+$/.test(ddofToken.text)
      ) {
        return {
          ok: false,
          problem:
            "std() takes a whole number of degrees removed as its second argument",
        };
      }
      ddof = Number(ddofToken.text);
    } else if (args.length !== 1) {
      return {
        ok: false,
        problem: `${fn}() takes ${fn === "std" ? "one or two arguments" : "one argument"}`,
      };
    }
    calls.push({
      fn,
      ddof: fn === "std" ? ddof : 0,
      list: operand.list,
      items: operand.items,
      start: token.start,
      end: closeToken.end,
    });
    index = close + 1;
  }
  return { ok: true, calls };
}

export function replaceAggregates(
  text: string,
  calls: readonly AggregateCall[],
  replacement: (call: AggregateCall, index: number) => string,
): string {
  let result = "";
  let cursor = 0;
  calls.forEach((call, index) => {
    result += text.slice(cursor, call.start) + replacement(call, index);
    cursor = call.end;
  });
  return result + text.slice(cursor);
}

function itemText(item: AggregateItem): string {
  return item.kind === "name" ? item.name : item.value;
}

export function canonicalAggregateText(call: AggregateCall): string {
  const operand = call.list
    ? `[${call.items.map(itemText).join(",")}]`
    : call.items.map(itemText).join(",");
  return call.fn === "std"
    ? `std(${operand},${call.ddof})`
    : `${call.fn}(${operand})`;
}

function term(text: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(text) || /^[0-9.E+]+$/.test(text)
    ? text
    : `(${text})`;
}

export function sumText(terms: readonly string[]): string {
  return terms.map(term).join("+");
}

export function meanText(terms: readonly string[]): string {
  return `(${sumText(terms)})/${terms.length}`;
}

export function squaredDeviationsText(
  terms: readonly string[],
  mean: string,
): string {
  return terms.map((item) => `(${term(item)}-${term(mean)})^2`).join("+");
}

export function standardDeviationText(
  squaredDeviations: string,
  count: number,
  ddof: number,
): string {
  return `sqrt((${squaredDeviations})/${Math.max(count - ddof, 0)})`;
}

export function reductionText(
  fn: AggregateFunction,
  ddof: number,
  terms: readonly string[],
): string | undefined {
  if (terms.length === 0) return undefined;
  if (fn === "first") return terms[0];
  if (fn === "count") return String(terms.length);
  if (fn === "min" || fn === "max") return `${fn}(${terms.join(",")})`;
  const mean = meanText(terms);
  if (fn === "mean") return mean;
  return standardDeviationText(
    squaredDeviationsText(terms, mean),
    terms.length,
    ddof,
  );
}

export function renameIdentifiers(
  normalForm: string,
  rename: (name: string) => string,
): string {
  const tokens = tokenize(normalForm);
  let result = "";
  let cursor = 0;
  tokens.forEach((token, index) => {
    if (token.kind !== "identifier") return;
    const next = tokens[index + 1];
    if (next?.kind === "punctuation" && next.text === "(") return;
    result += normalForm.slice(cursor, token.start) + rename(token.text);
    cursor = token.end;
  });
  return result + normalForm.slice(cursor);
}

export function callArgumentTexts(expression: string, fn: string): string[][] {
  const tokens = tokenize(expression);
  const calls: string[][] = [];
  tokens.forEach((token, index) => {
    if (token.kind !== "identifier" || token.text !== fn) return;
    const open = tokens[index + 1];
    if (open?.kind !== "punctuation" || open.text !== "(") return;
    let depth = 1;
    let cursor = index + 2;
    const inner: Token[] = [];
    while (cursor < tokens.length && depth > 0) {
      const current = tokens[cursor];
      if (current?.kind === "punctuation") {
        if (current.text === "(" || current.text === "[") depth += 1;
        if (current.text === ")" || current.text === "]") depth -= 1;
      }
      if (depth > 0 && current) inner.push(current);
      cursor += 1;
    }
    calls.push(
      splitArguments(inner).map((part) =>
        part.map((item) => item.text).join(" "),
      ),
    );
  });
  return calls;
}

export function mentionsIdentifier(expression: string, name: string): boolean {
  return tokenize(expression).some(
    (token, index, tokens) =>
      token.kind === "identifier" &&
      token.text === name &&
      !(
        tokens[index + 1]?.kind === "punctuation" &&
        tokens[index + 1]?.text === "("
      ),
  );
}

export function bindIdentifiers(
  expression: string,
  bindings: ReadonlyMap<string, string>,
): string {
  if (bindings.size === 0) return expression;
  return renameIdentifiers(expression, (name) => {
    const bound = bindings.get(name);
    return bound === undefined ? name : `(${bound})`;
  });
}

function withoutOuterParentheses(tokens: readonly Token[]): readonly Token[] {
  let current = tokens;
  while (
    current.length >= 2 &&
    current[0]?.text === "(" &&
    current[current.length - 1]?.text === ")"
  ) {
    let depth = 0;
    let closesAtEnd = true;
    for (let index = 0; index < current.length; index += 1) {
      const text = current[index]?.text;
      if (text === "(") depth += 1;
      if (text === ")") depth -= 1;
      if (depth === 0 && index < current.length - 1) {
        closesAtEnd = false;
        break;
      }
    }
    if (!closesAtEnd) return current;
    current = current.slice(1, -1);
  }
  return current;
}

export function isNumberLiteralText(text: string): boolean {
  const tokens = withoutOuterParentheses(tokenize(text));
  const [first, second] = tokens;
  if (tokens.length === 1) return first?.kind === "number";
  return (
    tokens.length === 2 &&
    first?.kind === "punctuation" &&
    (first.text === "-" || first.text === "+") &&
    second?.kind === "number"
  );
}

export function isProductOfIdentifiers(
  expression: string,
  left: string,
  right: string,
): boolean {
  const tokens = withoutOuterParentheses(tokenize(expression));
  if (tokens.length !== 3) return false;
  const [a, times, b] = tokens;
  if (times?.text !== "*") return false;
  if (a?.kind !== "identifier" || b?.kind !== "identifier") return false;
  return (
    (a.text === left && b.text === right) ||
    (a.text === right && b.text === left)
  );
}

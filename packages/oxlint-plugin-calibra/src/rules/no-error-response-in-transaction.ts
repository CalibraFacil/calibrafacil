import {
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const API_SRC_PATTERN = /(^|\/)apps\/api\/src\//;

const TRANSACTION_FUNCTIONS = new Set([
  "orgTransactionWithExecutor",
  "withOrg",
]);

const MESSAGE =
  "Do not return an error response from inside a transaction callback: the return commits every write made before it. Throw a DomainError (apps/api/src/lib/domain-errors.ts) so the transaction rolls back.";

function isErrorResponseCall(call: UnknownRecord): boolean {
  const callee = toRecord(call.callee);
  if (callee?.type !== "MemberExpression" || callee.computed === true) {
    return false;
  }
  const name = toRecord(callee.property)?.name;
  if (name !== "json" && name !== "body") return false;
  const args = call.arguments;
  if (!Array.isArray(args) || args.length < 2) return false;
  const status = toRecord(args[1]);
  return (
    status?.type === "Literal" &&
    typeof status.value === "number" &&
    status.value >= 400
  );
}

function isTransactionCall(call: UnknownRecord): boolean {
  const callee = toRecord(call.callee);
  if (callee?.type === "Identifier") {
    return (
      typeof callee.name === "string" && TRANSACTION_FUNCTIONS.has(callee.name)
    );
  }
  return (
    callee?.type === "MemberExpression" &&
    callee.computed !== true &&
    toRecord(callee.property)?.name === "transaction"
  );
}

function isFunction(node: UnknownRecord): boolean {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionExpression"
  );
}

function insideTransactionCallback(node: UnknownRecord): boolean {
  let current: UnknownRecord | null = node;
  while (current) {
    const parent = toRecord(current.parent);
    if (
      parent &&
      isFunction(current) &&
      parent.type === "CallExpression" &&
      Array.isArray(parent.arguments) &&
      parent.arguments.includes(current) &&
      isTransactionCall(parent)
    ) {
      return true;
    }
    current = parent;
  }
  return false;
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow returning an error response from inside a transaction callback (it commits partial writes); throw a DomainError.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!API_SRC_PATTERN.test(filename) || isTestFile(filename)) return {};

    return {
      CallExpression(node: unknown) {
        const call = toRecord(node);
        if (!call || !isErrorResponseCall(call)) return;
        if (!insideTransactionCallback(call)) return;
        context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default rule;

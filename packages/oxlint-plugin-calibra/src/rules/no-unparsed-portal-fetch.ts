import {
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const PORTAL_SRC_PATTERN = /(^|\/)apps\/portal\/src\//;
const HELPER_PATTERN = /(^|\/)apps\/portal\/src\/lib\/api-fetch\.ts$/;

const MESSAGE =
  "Do not call fetch() or read .json() directly in the portal. Use fetchPortalJson(path, schema, { errorMessage }) from @/lib/api-fetch (or fetchPortalResponse + readPortalJson / readPortalJsonResult when the HTTP status decides what to render) with a schema from @calibra-facil/contracts, so the response is validated.";

function isFetchCall(callee: UnknownRecord | null): boolean {
  if (!callee) return false;
  if (callee.type === "Identifier") return callee.name === "fetch";
  if (callee.type !== "MemberExpression" || callee.computed === true) {
    return false;
  }
  const object = toRecord(callee.object);
  const property = toRecord(callee.property);
  return (
    object?.type === "Identifier" &&
    (object.name === "globalThis" || object.name === "window") &&
    property?.name === "fetch"
  );
}

function isBodyJsonCall(callee: UnknownRecord | null, args: unknown): boolean {
  if (callee?.type !== "MemberExpression" || callee.computed === true) {
    return false;
  }
  if (Array.isArray(args) && args.length > 0) return false;
  return toRecord(callee.property)?.name === "json";
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow raw fetch() / .json() in apps/portal/src outside lib/api-fetch.ts; parse responses with a contract schema.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (
      !PORTAL_SRC_PATTERN.test(filename) ||
      HELPER_PATTERN.test(filename) ||
      isTestFile(filename)
    ) {
      return {};
    }

    return {
      CallExpression(node: unknown) {
        const call = toRecord(node);
        const callee = toRecord(call?.callee);
        if (!isFetchCall(callee) && !isBodyJsonCall(callee, call?.arguments)) {
          return;
        }
        context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default rule;

import {
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const ALLOWED_PATTERN =
  /(^|\/)packages\/shared\/src\/(format|calendar-date)\.ts$/;

const BANNED_METHODS = new Set([
  "toLocaleDateString",
  "toLocaleTimeString",
  "toLocaleString",
]);

const BANNED_INTL = new Set(["DateTimeFormat", "NumberFormat"]);

const HINT =
  "Use the shared formatting layer instead: formatInstant / formatCalendarDate / formatMoneyBRL / formatNumber / formatPercent from @calibra-facil/shared/format.";

function propertyNameOf(member: UnknownRecord): string | null {
  const property = toRecord(member.property);
  if (!property) return null;
  if (member.computed !== true) {
    return typeof property.name === "string" ? property.name : null;
  }
  return typeof property.value === "string" ? property.value : null;
}

function isMemberExpression(node: UnknownRecord | null): node is UnknownRecord {
  return node?.type === "MemberExpression";
}

function bannedLocaleMethod(callee: UnknownRecord | null): string | null {
  if (!isMemberExpression(callee)) return null;
  const name = propertyNameOf(callee);
  return name !== null && BANNED_METHODS.has(name) ? name : null;
}

function bannedIntlConstructor(callee: UnknownRecord | null): string | null {
  if (!isMemberExpression(callee)) return null;
  const name = propertyNameOf(callee);
  if (name === null || !BANNED_INTL.has(name)) return null;
  const object = toRecord(callee.object);
  if (object?.type === "Identifier" && object.name === "Intl") return name;
  if (isMemberExpression(object) && propertyNameOf(object) === "Intl") {
    return name;
  }
  return null;
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ban raw toLocale*String and Intl.DateTimeFormat/NumberFormat outside the shared format module.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (ALLOWED_PATTERN.test(filename) || isTestFile(filename)) return {};

    const report = (node: unknown, what: string) => {
      context.report({ node, message: `${what} is banned. ${HINT}` });
    };

    return {
      CallExpression(node: unknown) {
        const callee = toRecord(toRecord(node)?.callee);
        const method = bannedLocaleMethod(callee);
        if (method !== null) return report(node, `\`.${method}()\``);
        const intl = bannedIntlConstructor(callee);
        if (intl !== null) report(node, `\`Intl.${intl}(...)\``);
      },
      NewExpression(node: unknown) {
        const intl = bannedIntlConstructor(toRecord(toRecord(node)?.callee));
        if (intl !== null) report(node, `\`new Intl.${intl}(...)\``);
      },
    };
  },
};

export default rule;

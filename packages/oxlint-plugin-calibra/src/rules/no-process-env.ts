import {
  createRatchet,
  staleBaselineVisitor,
  isTestFile,
  normalizedFilename,
  type Baseline,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const ALLOWED_PATTERN =
  /(^|\/)(packages\/config\/|scripts\/|(test|tests|e2e|e2e-stack)\/|vitest\.[^/]*$|playwright[^/]*$)/;

export const LEGACY_BASELINE: Baseline = new Map<string, number>([
  ["apps/api/src/cli/create-lab.ts", 1],
  ["apps/api/src/cli/init.ts", 2],
  ["apps/api/src/cli/seed-demo/api.ts", 3],
  ["apps/api/src/cli/seed-demo.ts", 3],
  ["apps/docs/lib/site.ts", 2],
  ["packages/auth/src/auth-env.ts", 1],
  ["packages/auth/src/auth.ts", 1],
  ["packages/shared/src/storage-endpoint.ts", 1],
]);

const MESSAGE =
  "Do not read the environment directly. Add the variable to the schema in packages/config and read it through loadApiConfig()/loadWorkerConfig() or a concern reader (readDatabaseConfig(), readJobsConfig(), ...).";

function nameOf(node: unknown): string | null {
  const record = toRecord(node);
  if (!record) return null;
  if (record.type === "Identifier" && typeof record.name === "string") {
    return record.name;
  }
  if (record.type === "Literal" && typeof record.value === "string") {
    return record.value;
  }
  return null;
}

function isEnvAccess(node: unknown): boolean {
  const member = toRecord(node);
  if (!member || member.type !== "MemberExpression") return false;
  const object = toRecord(member.object);
  if (object?.type !== "Identifier") return false;
  const owner = object.name;
  if (owner !== "process" && owner !== "Bun") return false;
  const key =
    member.computed === true
      ? nameOf(member.property) !== null &&
        toRecord(member.property)?.type === "Literal"
        ? nameOf(member.property)
        : null
      : nameOf(member.property);
  return key === "env";
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow reading process.env / Bun.env outside packages/config; read the typed configuration instead.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (ALLOWED_PATTERN.test(filename) || isTestFile(filename)) return {};

    const ratchet = createRatchet(LEGACY_BASELINE, filename);
    return {
      "Program:exit": staleBaselineVisitor(
        context,
        ratchet,
        "no-process-env LEGACY_BASELINE",
      ),
      MemberExpression(node: unknown) {
        if (!isEnvAccess(node)) return;
        if (!ratchet.exceeds()) return;
        context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default rule;

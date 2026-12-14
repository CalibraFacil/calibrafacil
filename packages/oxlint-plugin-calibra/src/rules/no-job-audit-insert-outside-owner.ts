import {
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const OWNER_PATTERN = /(^|\/)packages\/db\/src\/job-events\.ts$/;

const TEST_DIRECTORY_PATTERN = /(^|\/)apps\/[^/]+\/test\//;

const RAW_INSERT_PATTERN =
  /insert\s+into\s+(?:"?public"?\.)?"?job_audit_log\b/i;

const MESSAGE =
  "job_audit_log rows are written only by appendJobEvent (packages/db/src/job-events.ts), so every action keeps its typed `changes` shape, its organizationId and its actor. Add or reuse a member of the JobEvent union and call appendJobEvent(tx, event) inside the transaction of the state change.";

function isJobAuditLogTable(node: unknown): boolean {
  const record = toRecord(node);
  if (record?.type === "Identifier") return record.name === "jobAuditLog";
  if (record?.type === "MemberExpression" && record.computed !== true) {
    return toRecord(record.property)?.name === "jobAuditLog";
  }
  return false;
}

function isJobAuditLogInsert(node: unknown): boolean {
  const call = toRecord(node);
  const callee = toRecord(call?.callee);
  if (callee?.type !== "MemberExpression" || callee.computed === true) {
    return false;
  }
  if (toRecord(callee.property)?.name !== "insert") return false;
  const args = call?.arguments;
  return Array.isArray(args) && isJobAuditLogTable(args[0]);
}

function templateText(node: unknown): string {
  const quasis = toRecord(node)?.quasis;
  if (!Array.isArray(quasis)) return "";
  return quasis
    .map((quasi) => {
      const value = toRecord(toRecord(quasi)?.value);
      const text = value?.cooked ?? value?.raw;
      return typeof text === "string" ? text : "";
    })
    .join(" ");
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Restrict inserts into job_audit_log to appendJobEvent (packages/db/src/job-events.ts).",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (
      OWNER_PATTERN.test(filename) ||
      isTestFile(filename) ||
      TEST_DIRECTORY_PATTERN.test(filename)
    ) {
      return {};
    }

    return {
      CallExpression(node: unknown) {
        if (!isJobAuditLogInsert(node)) return;
        context.report({ node, message: MESSAGE });
      },
      TemplateLiteral(node: unknown) {
        if (!RAW_INSERT_PATTERN.test(templateText(node))) return;
        context.report({ node, message: MESSAGE });
      },
      Literal(node: unknown) {
        const value = toRecord(node)?.value;
        if (typeof value !== "string" || !RAW_INSERT_PATTERN.test(value)) {
          return;
        }
        context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default rule;

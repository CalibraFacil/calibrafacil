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

const OWNER_PATTERN =
  /(^|\/)(apps\/api\/src\/domains\/jobs\/commands\/|packages\/db\/src\/queue-render-recovery\.ts$)/;

const TEST_DIRECTORY_PATTERN = /(^|\/)apps\/[^/]+\/test\//;

export const LEGACY_BASELINE: Baseline = new Map<string, number>([
  ["apps/api/src/cli/seed-demo/jobs.ts", 1],
  ["apps/api/src/cli/seed-demo/timeline.ts", 1],
]);

const MESSAGE =
  "calibration_job is written only from apps/api/src/domains/jobs/commands/ (or packages/db/src/queue-render-recovery.ts), so the transition table, the compare-and-set and the audit row stay together. Move this write into a jobs command and take its allowed statuses from packages/schemas/src/job-transitions.ts.";

function isCalibrationJobTable(node: unknown): boolean {
  const record = toRecord(node);
  if (record?.type === "Identifier") return record.name === "calibrationJob";
  if (record?.type === "MemberExpression" && record.computed !== true) {
    return toRecord(record.property)?.name === "calibrationJob";
  }
  return false;
}

function isCalibrationJobUpdate(node: unknown): boolean {
  const call = toRecord(node);
  const callee = toRecord(call?.callee);
  if (callee?.type !== "MemberExpression" || callee.computed === true) {
    return false;
  }
  if (toRecord(callee.property)?.name !== "update") return false;
  const args = call?.arguments;
  return Array.isArray(args) && isCalibrationJobTable(args[0]);
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Restrict Drizzle .update(calibrationJob) to the jobs module and the render-recovery owner.",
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

    const ratchet = createRatchet(LEGACY_BASELINE, filename);
    return {
      "Program:exit": staleBaselineVisitor(
        context,
        ratchet,
        "no-calibration-job-update-outside-owner LEGACY_BASELINE",
      ),
      CallExpression(node: unknown) {
        if (!isCalibrationJobUpdate(node)) return;
        if (!ratchet.exceeds()) return;
        context.report({ node, message: MESSAGE });
      },
    };
  },
};

export default rule;

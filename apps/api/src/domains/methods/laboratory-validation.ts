import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { calibrationMethod, methodAuditLog } from "@calibra-facil/db/schema";
import { isRecord } from "@calibra-facil/shared/record";
import { and, eq, inArray } from "drizzle-orm";

export const LABORATORY_VALIDATION_ACTION = "laboratory_validation";

export async function laboratoryValidatedMethodIds(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  methodIds: readonly number[],
): Promise<Set<number>> {
  if (methodIds.length === 0) return new Set();
  const methods = await executor
    .select({
      id: calibrationMethod.id,
      methodFingerprint: calibrationMethod.methodFingerprint,
    })
    .from(calibrationMethod)
    .where(
      and(
        eq(calibrationMethod.organizationId, organizationId),
        inArray(calibrationMethod.id, [...methodIds]),
      ),
    );
  const events = await executor
    .select({
      methodId: methodAuditLog.methodId,
      changes: methodAuditLog.changes,
    })
    .from(methodAuditLog)
    .where(
      and(
        eq(methodAuditLog.organizationId, organizationId),
        eq(methodAuditLog.action, LABORATORY_VALIDATION_ACTION),
        inArray(methodAuditLog.methodId, [...methodIds]),
      ),
    );
  const validated = new Set<number>();
  for (const method of methods) {
    if (method.methodFingerprint === null) continue;
    const recorded = events.some(
      (event) =>
        event.methodId === method.id &&
        isRecord(event.changes) &&
        event.changes.methodFingerprint === method.methodFingerprint &&
        typeof event.changes.resolvedComparisons === "number" &&
        event.changes.resolvedComparisons > 0,
    );
    if (recorded) validated.add(method.id);
  }
  return validated;
}

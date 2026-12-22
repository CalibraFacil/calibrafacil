import { db } from "@calibra-facil/db";
import { calibrationMethod, methodAuditLog } from "@calibra-facil/db/schema";
import { withStatusRepair } from "./state-fixtures";

export async function recordLaboratoryValidation(params: {
  organizationId: string;
  methodId: number;
  methodFingerprint: string;
  performedBy: string;
}): Promise<void> {
  await db.insert(methodAuditLog).values({
    organizationId: params.organizationId,
    methodId: params.methodId,
    action: "laboratory_validation",
    changes: {
      methodFingerprint: params.methodFingerprint,
      resolvedComparisons: 1,
    },
    performedBy: params.performedBy,
  });
}

export async function seedPublishedMethodVersion(params: {
  organizationId: string;
  createdBy: string;
  name?: string;
  parentId?: number | null;
  version?: number;
  validated?: boolean;
}): Promise<{ id: number; methodFingerprint: string }> {
  const methodFingerprint = `method:${params.organizationId}-${params.name ?? "massa"}-${params.version ?? 1}`;
  const [method] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: params.organizationId,
        name: params.name ?? "Massa - Balanças",
        version: params.version ?? 1,
        status: "PUBLISHED",
        parentId: params.parentId ?? null,
        dataFields: [],
        methodFingerprint,
        createdBy: params.createdBy,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!method) throw new Error("the method version was not inserted");
  if (params.validated !== false) {
    await recordLaboratoryValidation({
      organizationId: params.organizationId,
      methodId: method.id,
      methodFingerprint,
      performedBy: params.createdBy,
    });
  }
  return { id: method.id, methodFingerprint };
}

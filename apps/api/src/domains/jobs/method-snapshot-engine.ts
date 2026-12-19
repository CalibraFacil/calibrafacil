import { and, eq } from "drizzle-orm";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  calibrationMethod,
  type MethodSnapshot,
} from "@calibra-facil/db/schema";
import {
  parseCompiledMethod,
  reconcileCompiledMethodEngine,
  type MethodEngine,
} from "@calibra-facil/method-definition";

export async function reconcileMethodSnapshotEngine(params: {
  methodSnapshot: MethodSnapshot;
  organizationId: string;
  engine: MethodEngine;
  executor: Pick<OrgExecutor, "select">;
}): Promise<{ methodSnapshot: MethodSnapshot; adopted: boolean }> {
  const { methodSnapshot, organizationId, engine } = params;
  const snapshotCompiled = parseCompiledMethod(methodSnapshot.compiledMethod);
  if (!snapshotCompiled) {
    return { methodSnapshot, adopted: false };
  }

  const [current] = await params.executor
    .select({
      compiledMethod: calibrationMethod.compiledMethod,
      methodFingerprint: calibrationMethod.methodFingerprint,
      methodEngine: calibrationMethod.methodEngine,
      publicationEvidence: calibrationMethod.publicationEvidence,
    })
    .from(calibrationMethod)
    .where(
      and(
        eq(calibrationMethod.id, methodSnapshot.methodId),
        eq(calibrationMethod.organizationId, organizationId),
        eq(calibrationMethod.version, methodSnapshot.methodVersion),
      ),
    )
    .limit(1);

  const currentCompiled = current?.compiledMethod;
  const reconciled = reconcileCompiledMethodEngine({
    snapshot: snapshotCompiled,
    current: parseCompiledMethod(currentCompiled),
    engine,
  });
  if (!reconciled.adopted) return { methodSnapshot, adopted: false };

  const adopted = reconciled.compiledMethod;
  return {
    adopted: true,
    methodSnapshot: {
      ...methodSnapshot,
      compiledMethod: adopted,
      methodFingerprint: adopted.methodFingerprint,
      engineVersion: adopted.engine.engineVersion,
      engineContractVersion: adopted.engine.contractVersion,
      engineModuleSha256: adopted.engine.moduleSha256,
      normalizedMethodJson: adopted.normalizedMethodJson,
      ...(current?.publicationEvidence === undefined
        ? {}
        : { publicationEvidence: current.publicationEvidence }),
    },
  };
}

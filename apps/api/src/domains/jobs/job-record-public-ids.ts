import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { calibrationMethod, referenceStandard } from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";

type SnapshotReferences = {
  methodSnapshot: { methodId: number } | null;
  standardsSnapshot: ReadonlyArray<{ id: number }> | null;
};

export async function loadJobRecordPublicIds(
  o: Pick<OrgExecutor, "select">,
  organizationId: string,
  job: SnapshotReferences,
): Promise<{
  methodPublicId: string | null;
  standardPublicIds: Record<string, string>;
}> {
  const methodId = job.methodSnapshot?.methodId;
  const standardIds = [
    ...new Set((job.standardsSnapshot ?? []).map((standard) => standard.id)),
  ];
  const [methods, standards] = await Promise.all([
    typeof methodId === "number"
      ? o
          .select({ publicId: calibrationMethod.publicId })
          .from(calibrationMethod)
          .where(
            and(
              eq(calibrationMethod.id, methodId),
              eq(calibrationMethod.organizationId, organizationId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    standardIds.length > 0
      ? o
          .select({
            id: referenceStandard.id,
            publicId: referenceStandard.publicId,
          })
          .from(referenceStandard)
          .where(
            and(
              inArray(referenceStandard.id, standardIds),
              eq(referenceStandard.organizationId, organizationId),
            ),
          )
      : Promise.resolve([]),
  ]);
  return {
    methodPublicId: methods[0]?.publicId ?? null,
    standardPublicIds: Object.fromEntries(
      standards.map((standard) => [String(standard.id), standard.publicId]),
    ),
  };
}

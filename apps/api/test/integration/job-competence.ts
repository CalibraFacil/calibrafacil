import { db } from "@calibra-facil/db";
import {
  asset,
  calibrationJob,
  personnelCompetence,
  service,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { withStatusRepair } from "./state-fixtures";

export async function requireCompetenceForJob(params: {
  jobId: number;
  organizationId: string;
  competentUserId: string;
  createdBy: string;
}): Promise<void> {
  const [job] = await db
    .select({
      serviceId: calibrationJob.serviceId,
      assetId: calibrationJob.assetId,
    })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, params.jobId));
  if (!job) throw new Error(`requireCompetenceForJob: job ${params.jobId}`);

  const [row] = await db
    .select({ assetTypeId: asset.assetTypeId })
    .from(asset)
    .where(eq(asset.id, job.assetId));
  if (!row) throw new Error("requireCompetenceForJob: asset not found");

  await db
    .update(service)
    .set({ assetTypeId: row.assetTypeId })
    .where(eq(service.id, job.serviceId));
  await withStatusRepair((tx) =>
    tx.insert(personnelCompetence).values({
      organizationId: params.organizationId,
      userId: params.competentUserId,
      assetTypeId: row.assetTypeId,
      scopeDescription: "Competência de teste",
      status: "ACTIVE",
      requestedBy: params.createdBy,
      createdBy: params.createdBy,
    }),
  );
}

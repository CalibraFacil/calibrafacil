import { db } from "@calibra-facil/db";
import { assetOotEvent } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import {
  recordAssetOotEvent,
  type AssetOotEventInput,
} from "../../src/domains/jobs/oot/asset-oot-events";
import { orgDb } from "../../src/lib/org-db";

export async function seedAssetOotEvent(
  params: AssetOotEventInput,
): Promise<{ eventId: number; created: boolean }> {
  const written = await orgDb(params.labOrganizationId).transaction((o) =>
    recordAssetOotEvent(o, params),
  );
  if (written) return { eventId: written.eventId, created: true };

  const [existing] = await db
    .select({ id: assetOotEvent.id })
    .from(assetOotEvent)
    .where(eq(assetOotEvent.jobId, params.jobId));
  if (!existing) throw new Error("out-of-tolerance event vanished");
  return { eventId: existing.id, created: false };
}

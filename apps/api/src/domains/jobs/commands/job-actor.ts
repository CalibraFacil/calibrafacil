import type { OrgExecutor } from "@calibra-facil/db/for-org";
import type { JobActorAuditFields } from "@calibra-facil/db/job-events";
import { calibrationJob } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import type { OrgActor } from "../../../lib/org-context";
import {
  buildUnitScopeCondition,
  type ResolvedUnitScope,
} from "../../../lib/units";

export type JobRow = typeof calibrationJob.$inferSelect;

export type UnitScope = Pick<
  ResolvedUnitScope,
  "selectedUnitScope" | "activeUnitId" | "accessibleUnitIds"
>;

export type JobActor =
  | { kind: "user"; userId: string; ipAddress?: string | null }
  | {
      kind: "api_key";
      userId: string;
      apiKey: { id: string; name: string; keyPrefix: string };
      ipAddress?: string | null;
    }
  | {
      kind: "desktop_session";
      userId: string;
      ipAddress?: string | null;
      deviceClockSkewMs?: number;
    };

export type JobLifecycleActor = Exclude<JobActor, { kind: "desktop_session" }>;

export function userJobActor(actor: OrgActor): JobLifecycleActor {
  return { kind: "user", userId: actor.userId, ipAddress: actor.ipAddress };
}

export function jobActorAuditFields(actor: JobActor): JobActorAuditFields {
  switch (actor.kind) {
    case "user":
      return {};
    case "desktop_session":
      return {
        source: "desktop_sync",
        ...(actor.deviceClockSkewMs === undefined
          ? {}
          : { deviceClockSkewMs: actor.deviceClockSkewMs }),
      };
    case "api_key":
      return {
        source: "public_api",
        channel: "api_key",
        apiKeyId: actor.apiKey.id,
        apiKeyName: actor.apiKey.name,
        apiKeyPrefix: actor.apiKey.keyPrefix,
      };
  }
}

export function loadScopedJob(
  params: {
    jobId: number;
    organizationId: string;
    unitScope: UnitScope | null;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<JobRow | undefined> {
  const read = async (reader: Pick<OrgExecutor, "select">) => {
    const [job] = await reader
      .select()
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.id, params.jobId),
          eq(calibrationJob.organizationId, params.organizationId),
          params.unitScope
            ? buildUnitScopeCondition(calibrationJob.unitId, params.unitScope)
            : undefined,
        ),
      )
      .limit(1);
    return job;
  };
  return executor
    ? read(executor)
    : orgDb(params.organizationId).transaction(read);
}

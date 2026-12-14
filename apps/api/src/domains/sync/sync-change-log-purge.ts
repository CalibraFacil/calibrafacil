import { withOrg, SYSTEM_ACTOR } from "../../lib/org-context";
import { sql } from "drizzle-orm";
import { systemDb } from "@calibra-facil/db";
import { readSyncConfig } from "@calibra-facil/config";
import { executeRows } from "../../lib/db";
import { z } from "zod";
import { reportServerError } from "../../lib/observability";

export type SyncChangeLogPurgeResult = {
  purged: number;
  organizations: number;
};

export async function purgeSyncChangeLog(
  options: { retentionDays?: number } = {},
): Promise<SyncChangeLogPurgeResult> {
  const retentionDays =
    options.retentionDays ?? readSyncConfig().changeLogRetentionDays;
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error(`invalid change log retention: ${retentionDays} days`);
  }

  const owed = executeRows(
    await systemDb.execute(sql`
      SELECT DISTINCT organization_id
      FROM sync_change_log
      WHERE changed_at < localtimestamp - make_interval(days => ${retentionDays})
      ORDER BY organization_id
    `),
    z.object({ organization_id: z.string() }),
  );

  let purged = 0;
  let organizations = 0;
  const failed: string[] = [];
  for (const { organization_id: organizationId } of owed) {
    try {
      const outcome = await purgeOrganization(organizationId, retentionDays);
      purged += outcome.purged;
      organizations += outcome.organizations;
    } catch (error) {
      failed.push(organizationId);
      reportServerError(error, {
        surface: "sync-change-log-purge",
        tags: { organizationId },
      });
    }
  }
  if (failed.length > 0) {
    throw new Error(
      `sync change log purge failed for ${failed.length} laboratory(ies): ${failed.join(", ")}`,
    );
  }
  return { purged, organizations };
}

function purgeOrganization(organizationId: string, retentionDays: number) {
  return withOrg(organizationId, SYSTEM_ACTOR, async ({ tx }) => {
    const result = await tx.execute(sql`
      WITH purged AS (
        DELETE FROM sync_change_log
        WHERE organization_id = ${organizationId}
          AND changed_at < localtimestamp - make_interval(days => ${retentionDays})
        RETURNING organization_id, xid, seq
      ),
      horizon AS (
        SELECT DISTINCT ON (organization_id) organization_id, xid, seq
        FROM purged
        ORDER BY organization_id, xid DESC, seq DESC
      ),
      recorded AS (
        INSERT INTO sync_change_log_purge
          (organization_id, purged_through_xid, purged_through_seq, purged_at)
        SELECT organization_id, xid, seq, now() FROM horizon
        ON CONFLICT (organization_id) DO UPDATE SET
          purged_through_xid = EXCLUDED.purged_through_xid,
          purged_through_seq = EXCLUDED.purged_through_seq,
          purged_at = EXCLUDED.purged_at
        WHERE (EXCLUDED.purged_through_xid, EXCLUDED.purged_through_seq)
          > (sync_change_log_purge.purged_through_xid, sync_change_log_purge.purged_through_seq)
        RETURNING 1
      )
      SELECT
        (SELECT count(*) FROM purged)::int AS purged,
        (SELECT count(*) FROM horizon)::int AS organizations
    `);
    const [row] = executeRows(
      result,
      z.object({
        purged: z.coerce.number(),
        organizations: z.coerce.number(),
      }),
    );
    return {
      purged: row?.purged ?? 0,
      organizations: row?.organizations ?? 0,
    };
  });
}

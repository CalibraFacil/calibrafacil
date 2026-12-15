import { db, systemDb } from "@calibra-facil/db";
import {
  setTransactionOrganization,
  type OrgExecutor,
} from "@calibra-facil/db/for-org";
import {
  organization,
  organizationEventLog,
  retentionPolicy,
  retentionSweepRun,
  type RetentionSweepClassSummary,
} from "@calibra-facil/db/schema";
import {
  canSweepAlter,
  effectiveRetentionYears,
  RECORD_CLASS_INFO,
  RETENTION_RECORD_CLASSES,
  retentionDueBefore,
  type RetentionRecordClass,
} from "@calibra-facil/shared/country/privacy";
import { eq, sql, type SQL } from "drizzle-orm";
import { log } from "./log";

type RawTransaction = Pick<
  Parameters<Parameters<OrgExecutor["transaction"]>[0]>[0],
  "execute" | "select" | "insert" | "update" | "delete"
>;

export type RetentionSweepMode = "report" | "apply";

export type RetentionSweepOptions = {
  mode: RetentionSweepMode;
  now: Date;
  triggeredByUserId: string | null;
};

export type ActiveHolds = {
  customers: readonly number[];
  contacts: readonly number[];
  portalUsers: readonly string[];
  serviceOrders: readonly number[];
};

function rowsOf(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  if (typeof result === "object" && result !== null && "rows" in result) {
    const rows = Reflect.get(result, "rows");
    if (Array.isArray(rows)) return rows;
  }
  throw new Error("A raw SQL execute returned a result of an unknown shape");
}

function numberField(row: unknown, field: string): number {
  const value =
    typeof row === "object" && row !== null ? Reflect.get(row, field) : null;
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

function textField(row: unknown, field: string): string | null {
  const value =
    typeof row === "object" && row !== null ? Reflect.get(row, field) : null;
  return typeof value === "string" ? value : null;
}

async function scalar(tx: RawTransaction, query: SQL): Promise<number> {
  const rows = rowsOf(await tx.execute(query));
  return numberField(rows[0], "n");
}

function idList(values: readonly (number | string)[]): SQL {
  if (values.length === 0) return sql`(NULL)`;
  return sql`(${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

function isIn(column: SQL, values: readonly (number | string)[]): SQL {
  return values.length === 0 ? sql`false` : sql`${column} IN ${idList(values)}`;
}

function cutoffSql(cutoff: Date): SQL {
  return sql`${cutoff.toISOString()}::timestamp`;
}

export async function readActiveHolds(
  tx: Pick<RawTransaction, "execute">,
  organizationId: string,
): Promise<ActiveHolds> {
  const rows = rowsOf(
    await tx.execute(
      sql`SELECT subject_kind, subject_id FROM legal_hold WHERE organization_id = ${organizationId} AND status = 'active'`,
    ),
  );
  const holds: {
    customers: number[];
    contacts: number[];
    portalUsers: string[];
    serviceOrders: number[];
  } = { customers: [], contacts: [], portalUsers: [], serviceOrders: [] };
  for (const row of rows) {
    const kind = textField(row, "subject_kind");
    const id = textField(row, "subject_id") ?? "";
    const numeric = Number(id);
    if (kind === "portal_user") holds.portalUsers.push(id);
    else if (!Number.isInteger(numeric)) continue;
    else if (kind === "customer") holds.customers.push(numeric);
    else if (kind === "customer_contact") holds.contacts.push(numeric);
    else if (kind === "service_order") holds.serviceOrders.push(numeric);
  }
  return holds;
}

type ClassWork = {
  due: SQL;
  held: SQL;
  apply?: (
    tx: RawTransaction,
  ) => Promise<{ anonymised: number; deleted: number }>;
};

function classWork(
  recordClass: RetentionRecordClass,
  org: string,
  cutoff: Date,
  holds: ActiveHolds,
): ClassWork {
  const before = cutoffSql(cutoff);
  switch (recordClass) {
    case "calibration_records":
      return {
        due: sql`SELECT count(*)::int AS n FROM calibration_job WHERE organization_id = ${org} AND coalesce(approved_at, created_at) < ${before}`,
        held: sql`SELECT 0 AS n`,
      };
    case "raw_data":
      return {
        due: sql`SELECT count(*)::int AS n FROM certificate_input ci JOIN calibration_job j ON j.id = ci.job_id AND j.organization_id = ${org} WHERE ci.organization_id = ${org} AND coalesce(j.approved_at, j.created_at) < ${before}`,
        held: sql`SELECT 0 AS n`,
      };
    case "billing_documents":
      return {
        due: sql`SELECT count(*)::int AS n FROM billing_document WHERE organization_id = ${org} AND status <> 'DRAFT' AND coalesce(issue_date::timestamp, created_at) < ${before}`,
        held: sql`SELECT 0 AS n`,
      };
    case "audit_trail":
      return {
        due: sql`SELECT count(*)::int AS n FROM organization_event_log WHERE organization_id = ${org} AND created_at < ${before}`,
        held: sql`SELECT 0 AS n`,
      };
    case "quotes": {
      const base = sql`FROM service_order_quote q JOIN service_order so ON so.id = q.service_order_id AND so.organization_id = ${org} WHERE q.organization_id = ${org} AND q.status IN ('approved', 'rejected') AND coalesce(q.approved_at, q.rejected_at, q.updated_at) < ${before} AND (q.manual_approval_by_name IS NOT NULL OR q.manual_approval_evidence_text IS NOT NULL)`;
      const heldWhere = sql`(${isIn(sql`so.customer_id`, holds.customers)} OR ${isIn(sql`so.id`, holds.serviceOrders)})`;
      return {
        due: sql`SELECT count(*)::int AS n ${base}`,
        held: sql`SELECT count(*)::int AS n ${base} AND ${heldWhere}`,
        apply: async (tx) => {
          const rows = rowsOf(
            await tx.execute(
              sql`UPDATE service_order_quote SET manual_approval_by_name = NULL, manual_approval_evidence_text = NULL WHERE organization_id = ${org} AND id IN (SELECT q.id ${base} AND NOT ${heldWhere}) RETURNING id`,
            ),
          );
          return { anonymised: rows.length, deleted: 0 };
        },
      };
    }
    case "service_orders": {
      const base = sql`FROM service_order so WHERE so.organization_id = ${org} AND so.status IN ('closed', 'canceled') AND coalesce(so.closed_at, so.canceled_at) < ${before} AND so.client_contact_snapshot IS NOT NULL`;
      const heldWhere = sql`(${isIn(sql`so.customer_id`, holds.customers)} OR ${isIn(sql`so.id`, holds.serviceOrders)})`;
      return {
        due: sql`SELECT count(*)::int AS n ${base}`,
        held: sql`SELECT count(*)::int AS n ${base} AND ${heldWhere}`,
        apply: async (tx) => {
          const rows = rowsOf(
            await tx.execute(
              sql`UPDATE service_order SET client_contact_snapshot = NULL WHERE organization_id = ${org} AND id IN (SELECT so.id ${base} AND NOT ${heldWhere}) RETURNING id`,
            ),
          );
          return { anonymised: rows.length, deleted: 0 };
        },
      };
    }
    case "customer_contacts": {
      const base = sql`FROM customer_contact cc WHERE cc.organization_id = ${org} AND cc.anonymised_at IS NULL AND greatest(cc.last_activity_at, coalesce((SELECT max(so.opened_at) FROM service_order so WHERE so.organization_id = ${org} AND so.customer_id = cc.customer_id), cc.last_activity_at)) < ${before}`;
      const heldWhere = sql`(${isIn(sql`cc.customer_id`, holds.customers)} OR ${isIn(sql`cc.id`, holds.contacts)})`;
      return {
        due: sql`SELECT count(*)::int AS n ${base}`,
        held: sql`SELECT count(*)::int AS n ${base} AND ${heldWhere}`,
        apply: async (tx) => {
          const rows = rowsOf(
            await tx.execute(sql`SELECT cc.id ${base} AND NOT ${heldWhere}`),
          );
          const ids = rows.map((row) => numberField(row, "id"));
          const anonymised = await anonymiseCustomerContacts(tx, org, ids);
          return { anonymised, deleted: 0 };
        },
      };
    }
    case "portal_accounts": {
      const lastActivity = sql`greatest(a.invited_at, coalesce(a.accepted_at, a.invited_at), coalesce(a.revoked_at, a.invited_at), coalesce((SELECT max(ps.updated_at) FROM portal_session ps WHERE ps.active_access_id = a.id), a.invited_at))`;
      const base = sql`FROM customer_portal_access a WHERE a.lab_organization_id = ${org} AND ${lastActivity} < ${before}`;
      const heldWhere = sql`(${isIn(sql`a.customer_id`, holds.customers)} OR ${isIn(sql`a.portal_user_id`, holds.portalUsers)})`;
      const invitations = sql`FROM portal_invitation i WHERE i.lab_organization_id = ${org} AND i.status <> 'pending' AND i.created_at < ${before}`;
      const invitationsHeld = isIn(sql`i.customer_id`, holds.customers);
      return {
        due: sql`SELECT ((SELECT count(*) ${base}) + (SELECT count(*) ${invitations}))::int AS n`,
        held: sql`SELECT ((SELECT count(*) ${base} AND ${heldWhere}) + (SELECT count(*) ${invitations} AND ${invitationsHeld}))::int AS n`,
        apply: async (tx) => {
          const accesses = rowsOf(
            await tx.execute(
              sql`DELETE FROM customer_portal_access WHERE lab_organization_id = ${org} AND id IN (SELECT a.id ${base} AND NOT ${heldWhere}) RETURNING id`,
            ),
          );
          const invites = rowsOf(
            await tx.execute(
              sql`DELETE FROM portal_invitation WHERE lab_organization_id = ${org} AND id IN (SELECT i.id ${invitations} AND NOT ${invitationsHeld}) RETURNING id`,
            ),
          );
          return { anonymised: 0, deleted: accesses.length + invites.length };
        },
      };
    }
    case "communications": {
      const notifications = sql`FROM notification n WHERE n.organization_id = ${org} AND n.created_at < ${before}`;
      const emails = sql`FROM service_order_email_log l WHERE l.organization_id = ${org} AND l.sent_at < ${before}`;
      return {
        due: sql`SELECT ((SELECT count(*) ${notifications}) + (SELECT count(*) ${emails}))::int AS n`,
        held: sql`SELECT 0 AS n`,
        apply: async (tx) => {
          const removedNotifications = rowsOf(
            await tx.execute(
              sql`DELETE FROM notification WHERE organization_id = ${org} AND created_at < ${before} RETURNING id`,
            ),
          );
          const removedEmails = rowsOf(
            await tx.execute(
              sql`DELETE FROM service_order_email_log WHERE organization_id = ${org} AND sent_at < ${before} RETURNING id`,
            ),
          );
          return {
            anonymised: 0,
            deleted: removedNotifications.length + removedEmails.length,
          };
        },
      };
    }
  }
}

export async function anonymiseCustomerContacts(
  tx: Pick<RawTransaction, "execute">,
  organizationId: string,
  contactIds: readonly number[],
): Promise<number> {
  if (contactIds.length === 0) return 0;
  const contacts = rowsOf(
    await tx.execute(
      sql`UPDATE customer_contact SET name = NULL, email = NULL, phone = NULL, job_title = NULL, is_primary = false, marketing_status = NULL, marketing_basis = NULL, marketing_recorded_at = NULL, anonymised_at = now(), updated_at = now() WHERE organization_id = ${organizationId} AND anonymised_at IS NULL AND id IN ${idList(contactIds)} RETURNING id`,
    ),
  );
  await tx.execute(
    sql`UPDATE customer_contact_consent SET source_detail = NULL WHERE organization_id = ${organizationId} AND contact_id IN ${idList(contactIds)} AND source_detail IS NOT NULL`,
  );
  await tx.execute(
    sql`UPDATE service_order SET client_contact_snapshot = NULL WHERE organization_id = ${organizationId} AND client_contact_id IN ${idList(contactIds)} AND client_contact_snapshot IS NOT NULL`,
  );
  return contacts.length;
}

export async function sweepOrganizationInTransaction(
  tx: RawTransaction,
  organizationId: string,
  options: RetentionSweepOptions,
): Promise<{
  startedAt: Date;
  finishedAt: Date;
  classes: RetentionSweepClassSummary[];
}> {
  const startedAt = new Date();
  const [org] = await tx
    .select({ country: organization.country })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const policies = await tx
    .select({
      recordClass: retentionPolicy.recordClass,
      years: retentionPolicy.years,
      sweepEnabled: retentionPolicy.sweepEnabled,
    })
    .from(retentionPolicy)
    .where(eq(retentionPolicy.organizationId, organizationId));
  const holds = await readActiveHolds(tx, organizationId);
  const classes: RetentionSweepClassSummary[] = [];
  for (const recordClass of RETENTION_RECORD_CLASSES) {
    const policy = policies.find((row) => row.recordClass === recordClass);
    const years = effectiveRetentionYears(
      org?.country ?? null,
      recordClass,
      policy?.years ?? null,
    );
    const info = RECORD_CLASS_INFO[recordClass];
    const dueBefore = retentionDueBefore(options.now, years, info.clock);
    const work = classWork(recordClass, organizationId, dueBefore, holds);
    // oxlint-disable-next-line eslint/no-await-in-loop
    const due = await scalar(tx, work.due);
    // oxlint-disable-next-line eslint/no-await-in-loop
    const held = await scalar(tx, work.held);
    const applies =
      options.mode === "apply" &&
      policy?.sweepEnabled === true &&
      canSweepAlter(recordClass) &&
      work.apply !== undefined &&
      due > held;
    const result =
      applies && work.apply
        ? // oxlint-disable-next-line eslint/no-await-in-loop
          await work.apply(tx)
        : { anonymised: 0, deleted: 0 };
    classes.push({
      recordClass,
      years,
      dueBefore: dueBefore.toISOString(),
      due,
      held,
      anonymised: result.anonymised,
      deleted: result.deleted,
      action: info.sweepAction,
      applied: applies,
    });
  }
  const finishedAt = new Date();
  await tx.insert(retentionSweepRun).values({
    organizationId,
    mode: options.mode,
    startedAt,
    finishedAt,
    summary: { classes },
    triggeredByUserId: options.triggeredByUserId,
  });
  await tx.insert(organizationEventLog).values({
    organizationId,
    actorUserId: options.triggeredByUserId,
    action: options.mode === "apply" ? "retention.sweep" : "retention.report",
    entityType: "retention_sweep_run",
    details: {
      mode: options.mode,
      classes: classes.map((entry) => ({
        recordClass: entry.recordClass,
        due: entry.due,
        held: entry.held,
        anonymised: entry.anonymised,
        deleted: entry.deleted,
      })),
    },
  });
  return { startedAt, finishedAt, classes };
}

export type RetentionSweepConnections = {
  application: OrgExecutor;
  system: Pick<OrgExecutor, "select">;
};

export async function processRetentionSweep(
  connections: RetentionSweepConnections = {
    application: db,
    system: systemDb,
  },
  now: Date = new Date(),
): Promise<{ organizations: number; failures: number }> {
  const labs = await connections.system
    .select({ id: organization.id })
    .from(organization)
    .where(
      sql`${organization.type} = 'LAB' AND ${organization.deletedAt} IS NULL`,
    )
    .orderBy(organization.id);
  let failures = 0;
  for (const lab of labs) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await connections.application.transaction(async (tx) => {
        await setTransactionOrganization(tx, lab.id);
        await sweepOrganizationInTransaction(tx, lab.id, {
          mode: "apply",
          now,
          triggeredByUserId: null,
        });
      });
    } catch (error) {
      failures += 1;
      log.error("retention sweep failed", {
        organizationId: lab.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { organizations: labs.length, failures };
}

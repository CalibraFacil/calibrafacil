import { readFileSync } from "node:fs";
import { systemDb as ownerDb } from "@calibra-facil/db";
import { withoutDroppedTenantTables } from "@calibra-facil/db/rls-sql";
import { sql } from "drizzle-orm";
import { z } from "zod";

const journalEntrySchema = z.object({ tag: z.string(), when: z.number() });
const journalSchema = z.object({ entries: z.array(journalEntrySchema) });
type JournalEntry = z.infer<typeof journalEntrySchema>;

const countsSchema = z.object({
  people: z.coerce.number(),
  memberships: z.coerce.number(),
  invitations: z.coerce.number(),
  notifications: z.coerce.number(),
});

const afterSchema = z.object({
  portal_users: z.coerce.number(),
  mirror_actors: z.coerce.number(),
  accesses: z.coerce.number(),
  invitations: z.coerce.number(),
  notifications_left: z.coerce.number(),
  shared_people: z.coerce.number(),
});

const MIGRATIONS = new URL(
  "../../../../../packages/db/drizzle/",
  import.meta.url,
);

function readJournal(): JournalEntry[] {
  return journalSchema.parse(
    JSON.parse(readFileSync(new URL("meta/_journal.json", MIGRATIONS), "utf8")),
  ).entries;
}

function statementsOf(entry: JournalEntry): string[] {
  return withoutDroppedTenantTables(
    readFileSync(new URL(`${entry.tag}.sql`, MIGRATIONS), "utf8"),
  )
    .split("--> statement-breakpoint")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function portalIdentityEntry(entries: readonly JournalEntry[]): JournalEntry {
  const entry = entries.find((candidate) =>
    candidate.tag.endsWith("_portal_identity"),
  );
  if (!entry)
    throw new Error("The portal identity migration is not in the journal.");
  return entry;
}

export function portalIdentityMigrationStatements(): string[] {
  return statementsOf(portalIdentityEntry(readJournal()));
}

export function migrationsToDryRun(
  entries: readonly JournalEntry[],
  lastAppliedWhen: number | null,
): JournalEntry[] {
  const target = portalIdentityEntry(entries);
  if (lastAppliedWhen === null) return [target];
  if (target.when <= lastAppliedWhen) return [];
  return entries.filter(
    (entry) => entry.when > lastAppliedWhen && entry.when <= target.when,
  );
}

async function lastAppliedMigrationWhen(): Promise<number | null> {
  const [presence] = rowsOf(
    await ownerDb.execute(
      sql.raw(
        `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS "present"`,
      ),
    ),
  );
  if (!z.object({ present: z.literal(true) }).safeParse(presence).success) {
    return null;
  }
  const [latest] = rowsOf(
    await ownerDb.execute(
      sql.raw(
        `SELECT max("created_at") AS "when" FROM "drizzle"."__drizzle_migrations"`,
      ),
    ),
  );
  const parsed = z
    .object({ when: z.coerce.number().nullable() })
    .safeParse(latest);
  return parsed.success ? parsed.data.when : null;
}

function rowsOf(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  if (result && typeof result === "object" && "rows" in result) {
    const { rows } = result;
    return Array.isArray(rows) ? rows : [];
  }
  return [];
}

export type PortalIdentityReport = {
  migrations: string[];
  before: z.infer<typeof countsSchema>;
  after: z.infer<typeof afterSchema>;
  error: string | null;
};

class DryRunRollback extends Error {
  constructor(readonly report: PortalIdentityReport) {
    super("dry run");
  }
}

export async function portalIdentityDryRun(): Promise<PortalIdentityReport> {
  const migrations = migrationsToDryRun(
    readJournal(),
    await lastAppliedMigrationWhen(),
  );
  if (migrations.length === 0) {
    return {
      migrations: [],
      before: { people: 0, memberships: 0, invitations: 0, notifications: 0 },
      after: {
        portal_users: 0,
        mirror_actors: 0,
        accesses: 0,
        invitations: 0,
        notifications_left: 0,
        shared_people: 0,
      },
      error: "The portal identity migration is already applied.",
    };
  }
  const statements = migrations.flatMap(statementsOf);
  const tags = migrations.map((entry) => entry.tag);
  try {
    await ownerDb.transaction(async (tx) => {
      let before: PortalIdentityReport["before"] = {
        people: 0,
        memberships: 0,
        invitations: 0,
        notifications: 0,
      };
      let error: string | null = null;
      for (const statement of statements) {
        try {
          await tx.execute(sql.raw(statement));
        } catch (cause) {
          error = cause instanceof Error ? cause.message : String(cause);
          break;
        }
        if (
          statement.includes('CREATE TEMPORARY TABLE "portal_identity_before"')
        ) {
          before = countsSchema.parse(
            rowsOf(
              await tx.execute(
                sql.raw('SELECT * FROM "portal_identity_before"'),
              ),
            )[0],
          );
        }
      }
      const after = error
        ? afterSchema.parse({
            portal_users: 0,
            mirror_actors: 0,
            accesses: 0,
            invitations: 0,
            notifications_left: before.notifications,
            shared_people: 0,
          })
        : afterSchema.parse(
            rowsOf(
              await tx.execute(
                sql.raw(`SELECT
                  (SELECT count(*) FROM "portal_user") AS portal_users,
                  (SELECT count(*) FROM "user" WHERE "email" LIKE '%@portal-actor.invalid') AS mirror_actors,
                  (SELECT count(*) FROM "customer_portal_access") AS accesses,
                  (SELECT count(*) FROM "portal_invitation" WHERE "status" = 'pending') AS invitations,
                  (SELECT count(*) FROM "notification" n JOIN "organization" o ON o."id" = n."organization_id"
                     WHERE o."type" = 'CLIENT') AS notifications_left,
                  (SELECT count(*) FROM "portal_identity_person" WHERE "portal_user_id" <> "user_id") AS shared_people`),
              ),
            )[0],
          );
      throw new DryRunRollback({ migrations: tags, before, after, error });
    });
  } catch (outcome) {
    if (outcome instanceof DryRunRollback) return outcome.report;
    throw outcome;
  }
  throw new Error("The dry run did not roll back.");
}

import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  index,
  uniqueIndex,
  serial,
  jsonb,
  integer,
  bigint,
  bigserial,
  customType,
  check,
} from "drizzle-orm/pg-core";
import { organization } from "./identity";

export const syncAppliedEvent = pgTable(
  "sync_applied_event",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    claimedAt: timestamp("claimed_at").defaultNow().notNull(),
    appliedAt: timestamp("applied_at"),
    result: jsonb("result").$type<Record<string, unknown>>(),
    aggregateVersion: integer("aggregate_version"),
  },
  (table) => [
    uniqueIndex("sync_applied_event_org_event_uidx").on(
      table.organizationId,
      table.eventId,
    ),
    index("sync_applied_event_aggregate_idx").on(
      table.organizationId,
      table.entityType,
      table.entityId,
    ),
  ],
);

const xid8 = customType<{ data: string; driverData: string }>({
  dataType() {
    return "xid8";
  },
});

export const syncChangeLog = pgTable(
  "sync_change_log",
  {
    seq: bigserial("seq", { mode: "bigint" }).primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    op: text("op").$type<"upsert" | "delete">().notNull(),
    unitId: integer("unit_id"),
    xid: xid8("xid")
      .notNull()
      .default(sql`pg_current_xact_id()`),
    changedAt: timestamp("changed_at").defaultNow().notNull(),
  },
  (table) => [
    index("sync_change_log_org_xid_seq_idx").on(
      table.organizationId,
      table.xid,
      table.seq,
    ),
    index("sync_change_log_changed_at_idx").on(table.changedAt),
    check("sync_change_log_op_check", sql`${table.op} in ('upsert', 'delete')`),
  ],
);

export const syncChangeLogPurge = pgTable("sync_change_log_purge", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  purgedThroughXid: xid8("purged_through_xid").notNull(),
  purgedThroughSeq: bigint("purged_through_seq", {
    mode: "bigint",
  }).notNull(),
  purgedAt: timestamp("purged_at").defaultNow().notNull(),
});

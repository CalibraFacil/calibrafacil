import type { RecordCommentType } from "@calibra-facil/shared/record-comments";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { organization, user } from "./identity";

export const recordComment = pgTable(
  "record_comment",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    recordType: text("record_type").$type<RecordCommentType>().notNull(),
    recordId: integer("record_id").notNull(),
    body: text("body").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
  },
  (table) => [
    index("record_comment_org_record_idx").on(
      table.organizationId,
      table.recordType,
      table.recordId,
      table.createdAt,
    ),
    check(
      "record_comment_record_type_check",
      sql`${table.recordType} in ('calibration_job', 'service_order', 'asset', 'reference_standard', 'non_conformance', 'corrective_action')`,
    ),
    check(
      "record_comment_body_check",
      sql`length(btrim(${table.body})) between 1 and 4000`,
    ),
  ],
);

import {
  pgTable,
  text,
  timestamp,
  foreignKey,
  index,
  serial,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organization, user } from "./identity";
import { asset } from "./assets";

export const assetModelApproval = pgTable(
  "asset_model_approval",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => asset.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    number: text("number").notNull(),
    issuer: text("issuer"),
    url: text("url"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("asset_model_approval_org_idx").on(table.organizationId),
    uniqueIndex("asset_model_approval_asset_kind_number_uidx").on(
      table.assetId,
      table.kind,
      table.number,
    ),
    foreignKey({
      columns: [table.assetId, table.organizationId],
      foreignColumns: [asset.id, asset.labOrganizationId],
      name: "asset_model_approval_asset_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

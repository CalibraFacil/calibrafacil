import { sql } from "drizzle-orm";
import type {
  ActCategory,
  ApprovalRole,
  ApprovalStatus,
  ModelPart,
  ModelPlate,
  ModelReview,
  ModelSource,
  PamList,
  SyncOutcome,
} from "@calibra-facil/instrument-catalog";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./identity";

const emptyTextArray = sql`'{}'::text[]`;

export const instrumentManufacturer = pgTable("instrument_manufacturer", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  aliases: text("aliases").array().notNull().default(emptyTextArray),
  country: text("country"),
  cnpj: text("cnpj"),
  searchText: text("search_text").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const instrumentBrand = pgTable(
  "instrument_brand",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    aliases: text("aliases").array().notNull().default(emptyTextArray),
    manufacturerId: text("manufacturer_id").references(
      () => instrumentManufacturer.id,
      { onDelete: "restrict" },
    ),
    assetTypeSlugs: text("asset_type_slugs")
      .array()
      .notNull()
      .default(emptyTextArray),
    verified: boolean("verified").default(false).notNull(),
    source: text("source").notNull().default(""),
    searchText: text("search_text").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("instrument_brand_asset_types_idx").using(
      "gin",
      table.assetTypeSlugs,
    ),
  ],
);

export const instrumentModel = pgTable(
  "instrument_model",
  {
    id: text("id").primaryKey(),
    brandId: text("brand_id")
      .notNull()
      .references(() => instrumentBrand.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    family: boolean("family").default(false).notNull(),
    namePattern: text("name_pattern"),
    aliases: text("aliases").array().notNull().default(emptyTextArray),
    assetTypeSlugs: text("asset_type_slugs").array().notNull(),
    part: text("part").$type<ModelPart>().default("instrument").notNull(),
    defaultSpecs: jsonb("default_specs").$type<ModelPlate>(),
    active: boolean("active").default(true).notNull(),
    review: text("review").$type<ModelReview>().default("accepted").notNull(),
    verified: boolean("verified").default(false).notNull(),
    source: text("source").$type<ModelSource>().notNull(),
    sourceNote: text("source_note").notNull().default(""),
    searchText: text("search_text").notNull().default(""),
    reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("instrument_model_brand_idx").on(table.brandId),
    index("instrument_model_asset_types_idx").using(
      "gin",
      table.assetTypeSlugs,
    ),
    index("instrument_model_pending_idx")
      .on(table.review)
      .where(sql`${table.review} = 'pending'`),
    check(
      "instrument_model_part_check",
      sql`${table.part} in ('instrument', 'indicator', 'load_cell')`,
    ),
    check(
      "instrument_model_review_check",
      sql`${table.review} in ('accepted', 'pending', 'rejected')`,
    ),
    check(
      "instrument_model_source_check",
      sql`${table.source} in ('inmetro', 'inmetro_sync', 'manual')`,
    ),
    check(
      "instrument_model_pattern_check",
      sql`${table.namePattern} is null or ${table.family}`,
    ),
  ],
);

export type InmetroSealingPlanPoint = { code: string | null; label: string };

export type InmetroSealingPlan = {
  annexLabel: string;
  title: string;
  pdfPage: number | null;
  modelNames: string[];
  points: InmetroSealingPlanPoint[];
};

export const inmetroTypeApproval = pgTable(
  "inmetro_type_approval",
  {
    id: text("id").primaryKey(),
    seqAto: integer("seq_ato").notNull(),
    number: integer("number").notNull(),
    year: integer("year").notNull(),
    issuedOn: date("issued_on").notNull(),
    status: text("status").$type<ApprovalStatus>().notNull(),
    category: text("category").$type<ActCategory>().notNull(),
    ementa: text("ementa").notNull(),
    list: text("list").$type<PamList>().notNull(),
    pdfUrl: text("pdf_url"),
    parentId: text("parent_id").references(
      (): AnyPgColumn => inmetroTypeApproval.id,
      { onDelete: "restrict" },
    ),
    requerente: text("requerente"),
    requerenteCnpj: text("requerente_cnpj"),
    fabricante: text("fabricante"),
    country: text("country"),
    sealingPlans: jsonb("sealing_plans")
      .$type<InmetroSealingPlan[]>()
      .default([])
      .notNull(),
    parseConfidence: numeric("parse_confidence", {
      precision: 2,
      scale: 1,
      mode: "number",
    })
      .default(0)
      .notNull(),
    retrievedAt: timestamp("retrieved_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("inmetro_type_approval_seq_ato_uidx").on(table.seqAto),
    index("inmetro_type_approval_number_idx").on(table.number, table.year),
    check(
      "inmetro_type_approval_status_check",
      sql`${table.status} in ('em_vigor', 'revisto', 'expirado', 'revogado')`,
    ),
  ],
);

export const instrumentModelApproval = pgTable(
  "instrument_model_approval",
  {
    modelId: text("model_id")
      .notNull()
      .references(() => instrumentModel.id, { onDelete: "restrict" }),
    approvalId: text("approval_id")
      .notNull()
      .references(() => inmetroTypeApproval.id, { onDelete: "restrict" }),
    role: text("role").$type<ApprovalRole>().notNull(),
  },
  (table) => [
    primaryKey({
      name: "instrument_model_approval_pk",
      columns: [table.modelId, table.approvalId],
    }),
    index("instrument_model_approval_approval_idx").on(table.approvalId),
  ],
);

export type InmetroSyncBackfill = Partial<Record<string, number>>;

export const inmetroCatalogSyncRun = pgTable("inmetro_catalog_sync_run", {
  id: serial("id").primaryKey(),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  finishedAt: timestamp("finished_at"),
  outcome: text("outcome").$type<SyncOutcome>(),
  actsNew: integer("acts_new").default(0).notNull(),
  modelsNew: integer("models_new").default(0).notNull(),
  pagesRead: integer("pages_read").default(0).notNull(),
  pdfsRead: integer("pdfs_read").default(0).notNull(),
  backfill: jsonb("backfill").$type<InmetroSyncBackfill>(),
  note: text("note").notNull().default(""),
});

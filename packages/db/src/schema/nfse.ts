// Tables of the "nfse" area (the laboratory's own NFS-e). Part of the schema
// entry packages/db/src/schema.ts.
import {
  pgTable,
  text,
  timestamp,
  foreignKey,
  index,
  unique,
  uniqueIndex,
  serial,
  integer,
} from "drizzle-orm/pg-core";
import type {
  NfseEnvironment,
  NfseIssRetention,
  NfseSimplesOption,
  NfseSimplesTaxRegime,
  NfseSpecialTaxRegime,
} from "@calibra-facil/schemas";
import {
  organization,
  organizationSigningCertificate,
  organizationUnit,
  user,
} from "./identity";
import { service } from "./catalog";

// =============================================================================
// NFS-e FISCAL PROFILE - what a unit declares on every DPS it issues
// =============================================================================

/**
 * The fiscal identity of a unit for the NFS-e, one row per unit (a unit that
 * declares a CNPJ is its own establishment; otherwise the organization's CNPJ
 * is the emitter). Every value is the laboratory's accountant's: nothing here
 * has a default that stands for a fiscal decision, except the environment,
 * which starts in produção restrita (the national test environment).
 *
 * `next_dps_number` is the DPS counter of (unit, series): the issue command
 * takes a number from it in the transaction that creates the NFS-e record, so
 * a retry reuses the record's number instead of taking another.
 */
export const nfseFiscalProfile = pgTable(
  "nfse_fiscal_profile",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    /** Inscrição municipal (`IM`). */
    municipalRegistration: text("municipal_registration"),
    /** IBGE code of the emitter's municipality (`cLocEmi`), 7 digits. */
    municipalityCode: text("municipality_code").notNull(),
    simplesOption: text("simples_option").$type<NfseSimplesOption>().notNull(),
    /** Only for an ME/EPP (`regApTribSN`). */
    simplesTaxRegime: text("simples_tax_regime").$type<NfseSimplesTaxRegime>(),
    specialTaxRegime: text("special_tax_regime")
      .$type<NfseSpecialTaxRegime>()
      .default("none")
      .notNull(),
    /** The wallet certificate that signs the DPS and opens the mTLS connection. */
    signingCertificateId: integer("signing_certificate_id").references(
      () => organizationSigningCertificate.id,
      { onDelete: "set null" },
    ),
    environment: text("environment")
      .$type<NfseEnvironment>()
      .default("restricted_production")
      .notNull(),
    /** Who moved the unit to production, and when (null while it never was). */
    productionEnabledAt: timestamp("production_enabled_at"),
    productionEnabledBy: text("production_enabled_by").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    /** 1 to 49999: the range of a DPS issued by an application. */
    dpsSeries: integer("dps_series").default(1).notNull(),
    nextDpsNumber: integer("next_dps_number").default(1).notNull(),
    /** Approximate tax share in basis points; null declares none. */
    approximateTaxBps: integer("approximate_tax_bps"),
    /** The service whose codes apply to billing lines without a catalog service. */
    fallbackServiceId: integer("fallback_service_id").references(
      () => service.id,
      { onDelete: "set null" },
    ),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("nfse_fiscal_profile_unit_uidx").on(table.unitId),
    index("nfse_fiscal_profile_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "nfse_fiscal_profile_unit_id_tenant_fk",
    }).onDelete("cascade"),
    // Target of the composite (id, organization) foreign keys of tenant children.
    unique("nfse_fiscal_profile_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
  ],
);

// =============================================================================
// SERVICE FISCAL CODE - the accountant's codes of one catalog service
// =============================================================================

/**
 * The fiscal codes a service is invoiced under, one row per service. A service
 * without a row cannot be invoiced: the software never fills these.
 */
export const serviceFiscalCode = pgTable(
  "service_fiscal_code",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    serviceId: integer("service_id")
      .notNull()
      .references(() => service.id, { onDelete: "cascade" }),
    /** `cTribNac`: 6 digits, item + subitem + national breakdown of LC 116. */
    nationalTaxCode: text("national_tax_code").notNull(),
    /** `cTribMun`: 3 digits, when the municipality asks for it. */
    municipalTaxCode: text("municipal_tax_code"),
    /** `cNBS`: 9 digits. */
    nbsCode: text("nbs_code"),
    /** ISS rate in basis points (500 = 5%); null when the regime shows none. */
    issRateBps: integer("iss_rate_bps"),
    issRetention: text("iss_retention").$type<NfseIssRetention>().notNull(),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("service_fiscal_code_service_uidx").on(table.serviceId),
    index("service_fiscal_code_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.serviceId, table.organizationId],
      foreignColumns: [service.id, service.organizationId],
      name: "service_fiscal_code_service_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

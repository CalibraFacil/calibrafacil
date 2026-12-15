import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export const TENANT_COLUMNS = ["organization_id", "lab_organization_id"];

export const TENANT_FK_SUFFIX = "_tenant_fk";

export const GLOBAL_TABLES: Readonly<Record<string, string>> = {
  organization:
    "The tenant root itself: its id is the organization (a CLIENT organization belongs to a portal customer).",
  user: "Identity (Better Auth). A person can belong to several organizations; the membership is `member`.",
  session:
    "Identity (Better Auth). Only a pointer (`active_organization_id`) to the organization chosen at sign-in.",
  portal_user:
    "Identity (Better Auth, portal surface): a customer contact, shared by every laboratory that gives them portal access; the access itself is `customer_portal_access`.",
  portal_session:
    "Identity (Better Auth, portal surface). Only a pointer (`active_access_id`) to the access row chosen, which carries the laboratory.",
  account:
    "Identity (Better Auth): credentials of a user, shared by all their memberships.",
  passkey:
    "Identity (Better Auth): credentials of a user, shared by all their memberships.",
  verification:
    "Identity (Better Auth): one-time tokens (magic links, e-mail verification) keyed by identifier.",
  portal_verification:
    "Identity (Better Auth, portal surface): one-time portal sign-in tokens keyed by identifier.",
  notification_preference:
    "Per-user preference (`user_id`, unique): follows the person across organizations.",
  asset_type:
    "Global catalog of instrument types shared by every laboratory (slug unique platform-wide).",
  legal_metrology_regulation:
    "Global regulatory catalog (Inmetro regimes by category), read-only for laboratories.",
  instrument_manufacturer:
    "Global catalog of instrument manufacturers (Inmetro model approvals and hand-made rows), written only on the owner path.",
  instrument_brand:
    "Global catalog of instrument brands, the same for every laboratory, written only on the owner path.",
  instrument_model:
    "Global catalog of instrument models: laboratories read it and link an asset to a row; the owner path writes it and records a reviewer's decision.",
  inmetro_type_approval:
    "Public Inmetro model-approval acts (Portarias de Aprovação de Modelo), written only on the owner path.",
  instrument_model_approval:
    "Links between global catalog models and public Inmetro acts, written only on the owner path.",
  inmetro_catalog_sync_run:
    "Platform ledger of the weekly reading of Inmetro's model approvals (one row per run).",
  app_queue_job:
    "Platform job queue: an opaque payload and a lease, not tenant data. The jobs it carries re-check their organization.",
  queue_job_receipt:
    "Platform delivery ledger of queue messages (at-least-once dedupe).",
  cron_run: "Platform scheduler ledger (one row per cron run).",
  public_code_redeem_throttle:
    "Abuse throttle keyed by client address and time window, before any organization is known.",
  email_suppression:
    "Deliverability list keyed by recipient address: a bounced or complained address is suppressed for every sender.",
  email_webhook_event:
    "Idempotency ledger of provider webhooks (svix id), before any organization is known.",
  platform_event_log:
    "Platform-level evidence (sign-ups, impersonation, sign-in events): never purged with an organization.",
};

export const CREATED_AFTER_0118: readonly string[] = [
  "accounting_contact_link",
  "asset_model_approval",
  "asset_model_sealing_point",
  "automatic_send_open_order",
  "billing_credit_note",
  "billing_credit_note_item",
  "billing_credit_note_tax_line",
  "billing_document_tax_line",
  "certificate_input",
  "customer_contact",
  "customer_contact_consent",
  "customer_tax_exemption",
  "data_subject_request",
  "einvoice_connection",
  "einvoice_transmission",
  "issued_certificate_status_event",
  "laboratory_accreditation",
  "legal_hold",
  "legal_metrology_authorization",
  "mark",
  "mark_accountability",
  "mark_attachment",
  "mark_entry",
  "mark_event",
  "mark_lot",
  "mark_notice",
  "nfse_document",
  "nfse_document_line",
  "nfse_fiscal_profile",
  "organization_tax_registration",
  "party_identifier",
  "reference_standard_calibration",
  "retention_policy",
  "retention_sweep_run",
  "service_fiscal_code",
];

export const COMPOSITE_KEYS_ADDED_AFTER_0118: Readonly<Record<string, string>> =
  {
    organization_integration_unit_id_tenant_fk: "0161_integration_unit_scope",
    accredited_scope_line_accreditation_tenant_fk:
      "0168_laboratory_accreditation",
  };

export const ORG_ID_UNIQUES_ADDED_AFTER_0118: readonly string[] = [
  "billing_document_item_id_org_uidx",
  "customer_id_lab_org_uidx",
  "supplier_id_org_uidx",
  "payment_receipt_id_org_uidx",
];

export type OrganizationBackfill = {
  table: string;
  column: string;
  parent: string;
  parentOrgColumn: string;
  soft?: true;
};

export const ORGANIZATION_BACKFILL: readonly OrganizationBackfill[] = [
  {
    table: "receivable_installment",
    column: "document_id",
    parent: "billing_document",
    parentOrgColumn: "organization_id",
  },
  {
    table: "payment_receipt",
    column: "installment_id",
    parent: "receivable_installment",
    parentOrgColumn: "organization_id",
  },
  {
    table: "billing_document_item",
    column: "document_id",
    parent: "billing_document",
    parentOrgColumn: "organization_id",
  },
  {
    table: "billing_group_service_order",
    column: "group_id",
    parent: "billing_group",
    parentOrgColumn: "organization_id",
  },
  {
    table: "commercial_agreement_service_term",
    column: "agreement_id",
    parent: "commercial_agreement",
    parentOrgColumn: "organization_id",
  },
  {
    table: "commercial_agreement_unit_scope",
    column: "agreement_id",
    parent: "commercial_agreement",
    parentOrgColumn: "organization_id",
  },
  {
    table: "job_standard",
    column: "job_id",
    parent: "calibration_job",
    parentOrgColumn: "organization_id",
  },
  {
    table: "asset_oot_impact_assessment",
    column: "event_id",
    parent: "asset_oot_event",
    parentOrgColumn: "lab_organization_id",
  },
  {
    table: "calibration_request_item",
    column: "request_id",
    parent: "calibration_request",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_asset_snapshot",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_attachment",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_certificate_link",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_delivery_document",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_email_log",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_evaluation",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_execution",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_execution_item",
    column: "execution_id",
    parent: "service_order_execution",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_intake_document",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_quote",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_quote_item",
    column: "quote_id",
    parent: "service_order_quote",
    parentOrgColumn: "organization_id",
  },
  {
    table: "service_order_tag",
    column: "service_order_id",
    parent: "service_order",
    parentOrgColumn: "organization_id",
  },
  {
    table: "asset_audit_log",
    column: "asset_id",
    parent: "asset",
    parentOrgColumn: "lab_organization_id",
    soft: true,
  },
  {
    table: "asset_oot_audit_log",
    column: "event_id",
    parent: "asset_oot_event",
    parentOrgColumn: "lab_organization_id",
    soft: true,
  },
  {
    table: "authorized_signatory_audit_log",
    column: "signatory_id",
    parent: "authorized_signatory",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "calibration_request_audit_log",
    column: "request_id",
    parent: "calibration_request",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "control_chart_audit_log",
    column: "control_chart_id",
    parent: "control_chart",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "corrective_action_audit_log",
    column: "capa_id",
    parent: "corrective_action",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "customer_audit_log",
    column: "customer_id",
    parent: "customer",
    parentOrgColumn: "lab_organization_id",
    soft: true,
  },
  {
    table: "job_audit_log",
    column: "job_id",
    parent: "calibration_job",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "method_audit_log",
    column: "method_id",
    parent: "calibration_method",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "non_conformance_audit_log",
    column: "nc_id",
    parent: "non_conformance",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "personnel_competence_audit_log",
    column: "competence_id",
    parent: "personnel_competence",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "proficiency_test_audit_log",
    column: "proficiency_test_id",
    parent: "proficiency_test",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "reference_standard_audit_log",
    column: "standard_id",
    parent: "reference_standard",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "service_audit_log",
    column: "service_id",
    parent: "service",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "training_record_audit_log",
    column: "training_record_id",
    parent: "training_record",
    parentOrgColumn: "organization_id",
    soft: true,
  },
  {
    table: "visit_audit_log",
    column: "visit_id",
    parent: "calibration_visit",
    parentOrgColumn: "organization_id",
    soft: true,
  },
];

export type ReferentialAction =
  | "cascade"
  | "restrict"
  | "no action"
  | "set null"
  | "set default";

type TenantColumn = {
  name: string;
  notNull: boolean;
  organizationFk: ReferentialAction | null;
  indexed: boolean;
};

type CompositeTenantKey = {
  name: string;
  table: string;
  column: string;
  parent: string;
  parentOrgColumn: string;
  onDelete: ReferentialAction;
};

export type TableTenancy = {
  name: string;
  columns: readonly string[];
  tenantColumns: readonly TenantColumn[];
  singleForeignKeys: readonly {
    column: string;
    parent: string;
    onDelete: ReferentialAction;
    nullable: boolean;
  }[];
  compositeKeys: readonly CompositeTenantKey[];
  orgIdUniques: readonly { name: string; orgColumn: string }[];
};

function action(value: string | undefined): ReferentialAction {
  switch (value) {
    case "cascade":
    case "restrict":
    case "set null":
    case "set default":
    case "no action":
      return value;
    default:
      return "no action";
  }
}

function readTenancy(): readonly TableTenancy[] {
  const tables: TableTenancy[] = [];
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    const tenantColumns: TenantColumn[] = [];
    for (const column of config.columns) {
      if (!TENANT_COLUMNS.includes(column.name)) continue;
      const fk = config.foreignKeys.find((candidate) => {
        const reference = candidate.reference();
        return (
          reference.columns.length === 1 &&
          reference.columns[0]?.name === column.name &&
          getTableConfig(reference.foreignTable).name === "organization"
        );
      });
      tenantColumns.push({
        name: column.name,
        notNull: column.notNull,
        organizationFk: fk ? action(fk.onDelete) : null,
        indexed: config.indexes.some(
          (index) =>
            index.config.where === undefined &&
            index.config.columns[0] !== undefined &&
            "name" in index.config.columns[0] &&
            index.config.columns[0].name === column.name,
        ),
      });
    }

    const compositeKeys: CompositeTenantKey[] = [];
    const singleForeignKeys: TableTenancy["singleForeignKeys"][number][] = [];
    for (const foreignKey of config.foreignKeys) {
      const reference = foreignKey.reference();
      const columns = reference.columns.map((column) => column.name);
      const parent = getTableConfig(reference.foreignTable).name;
      if (foreignKey.getName().endsWith(TENANT_FK_SUFFIX)) {
        const [column, orgColumn] = columns;
        const [parentId, parentOrgColumn] = reference.foreignColumns.map(
          (parentColumn) => parentColumn.name,
        );
        if (
          columns.length !== 2 ||
          !column ||
          !orgColumn ||
          !TENANT_COLUMNS.includes(orgColumn) ||
          parentId !== "id" ||
          !parentOrgColumn ||
          !TENANT_COLUMNS.includes(parentOrgColumn)
        ) {
          throw new Error(
            `${config.name}: ${foreignKey.getName()} is not a (pointer, organization) -> (id, organization) pair`,
          );
        }
        compositeKeys.push({
          name: foreignKey.getName(),
          table: config.name,
          column,
          parent,
          parentOrgColumn,
          onDelete: action(foreignKey.onDelete),
        });
        continue;
      }
      const [column] = columns;
      if (columns.length === 1 && column) {
        singleForeignKeys.push({
          column,
          parent,
          onDelete: action(foreignKey.onDelete),
          nullable: reference.columns.some((candidate) => !candidate.notNull),
        });
      }
    }

    const orgIdUniques = config.uniqueConstraints.flatMap((unique) => {
      const [first, second] = unique.columns;
      if (
        unique.columns.length === 2 &&
        first &&
        second &&
        first.name === "id" &&
        TENANT_COLUMNS.includes(second.name)
      ) {
        return [{ name: unique.name ?? "", orgColumn: second.name }];
      }
      return [];
    });

    tables.push({
      name: config.name,
      columns: config.columns.map((column) => column.name),
      tenantColumns,
      singleForeignKeys,
      compositeKeys,
      orgIdUniques,
    });
  }
  const pairingParents = new Set(
    tables.flatMap((table) => table.compositeKeys.map((key) => key.parent)),
  );
  return tables
    .map((table) =>
      pairingParents.has(table.name) ? table : { ...table, orgIdUniques: [] },
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

const TABLES = readTenancy();
const BY_NAME = new Map(TABLES.map((table) => [table.name, table]));

export function listTenancy(): readonly TableTenancy[] {
  return TABLES;
}

export function tenancyOf(table: string): TableTenancy | undefined {
  return BY_NAME.get(table);
}

export type Classification = {
  tenant: readonly TableTenancy[];
  global: readonly { table: TableTenancy; reason: string }[];
  unclassified: readonly string[];
  staleGlobal: readonly string[];
  unknownGlobal: readonly string[];
};

export function classifyTables(): Classification {
  const tenant: TableTenancy[] = [];
  const global: { table: TableTenancy; reason: string }[] = [];
  const unclassified: string[] = [];
  const staleGlobal: string[] = [];
  for (const table of TABLES) {
    const reason = GLOBAL_TABLES[table.name];
    const hasOrganization = table.tenantColumns.length > 0;
    if (hasOrganization) {
      tenant.push(table);
      if (reason !== undefined) staleGlobal.push(table.name);
    } else if (reason !== undefined) {
      global.push({ table, reason });
    } else {
      unclassified.push(table.name);
    }
  }
  const unknownGlobal = Object.keys(GLOBAL_TABLES).filter(
    (name) => !BY_NAME.has(name),
  );
  return { tenant, global, unclassified, staleGlobal, unknownGlobal };
}

export function parentPathOf(table: string): readonly string[] {
  const path = [table];
  let current = ORGANIZATION_BACKFILL.find((entry) => entry.table === table);
  while (current) {
    path.push(current.parent);
    const next = current.parent;
    current = ORGANIZATION_BACKFILL.find((entry) => entry.table === next);
  }
  return path;
}

export function unpairedPointers(): readonly {
  table: string;
  column: string;
  parent: string;
}[] {
  const pointers: { table: string; column: string; parent: string }[] = [];
  for (const entry of ORGANIZATION_BACKFILL) {
    const table = BY_NAME.get(entry.table);
    for (const foreignKey of table?.singleForeignKeys ?? []) {
      const target = BY_NAME.get(foreignKey.parent);
      if (!target || target.tenantColumns.length === 0) continue;
      if (foreignKey.onDelete !== "set null") continue;
      pointers.push({
        table: entry.table,
        column: foreignKey.column,
        parent: foreignKey.parent,
      });
    }
  }
  return pointers.sort(
    (a, b) =>
      a.table.localeCompare(b.table) || a.column.localeCompare(b.column),
  );
}

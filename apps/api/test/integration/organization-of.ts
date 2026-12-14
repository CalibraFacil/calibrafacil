import { sql, type SQL } from "drizzle-orm";

const PARENT_ORGANIZATION_COLUMN = {
  asset: "lab_organization_id",
  authorized_signatory: "organization_id",
  billing_document: "organization_id",
  calibration_job: "organization_id",
  calibration_request: "organization_id",
  customer: "lab_organization_id",
  personnel_competence: "organization_id",
  receivable_installment: "organization_id",
  service_order: "organization_id",
  service_order_execution: "organization_id",
  service_order_quote: "organization_id",
  training_record: "organization_id",
} as const;

export function organizationOf(
  parent: keyof typeof PARENT_ORGANIZATION_COLUMN,
  id: number,
): SQL<string> {
  return sql<string>`(select ${sql.identifier(PARENT_ORGANIZATION_COLUMN[parent])} from ${sql.identifier(parent)} where "id" = ${id})`;
}

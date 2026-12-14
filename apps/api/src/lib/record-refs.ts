import type { RecordKind } from "@calibra-facil/contracts";
import {
  asset,
  billingDocument,
  calibrationJob,
  calibrationMethod,
  calibrationRequest,
  calibrationVisit,
  commercialAgreement,
  controlChart,
  correctiveAction,
  customer,
  customerGroup,
  material,
  nonConformance,
  personnelCompetence,
  proficiencyTest,
  referenceStandard,
  service,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { orgDb } from "./org-db";

type RecordTable = {
  table: PgTable;
  id: PgColumn;
  publicId: PgColumn;
  organizationId: PgColumn;
};

const RECORD_TABLES: Record<RecordKind, RecordTable> = {
  asset: {
    table: asset,
    id: asset.id,
    publicId: asset.publicId,
    organizationId: asset.labOrganizationId,
  },
  billing_document: {
    table: billingDocument,
    id: billingDocument.id,
    publicId: billingDocument.publicId,
    organizationId: billingDocument.organizationId,
  },
  calibration_job: {
    table: calibrationJob,
    id: calibrationJob.id,
    publicId: calibrationJob.publicId,
    organizationId: calibrationJob.organizationId,
  },
  calibration_method: {
    table: calibrationMethod,
    id: calibrationMethod.id,
    publicId: calibrationMethod.publicId,
    organizationId: calibrationMethod.organizationId,
  },
  calibration_request: {
    table: calibrationRequest,
    id: calibrationRequest.id,
    publicId: calibrationRequest.publicId,
    organizationId: calibrationRequest.organizationId,
  },
  calibration_visit: {
    table: calibrationVisit,
    id: calibrationVisit.id,
    publicId: calibrationVisit.publicId,
    organizationId: calibrationVisit.organizationId,
  },
  commercial_agreement: {
    table: commercialAgreement,
    id: commercialAgreement.id,
    publicId: commercialAgreement.publicId,
    organizationId: commercialAgreement.organizationId,
  },
  control_chart: {
    table: controlChart,
    id: controlChart.id,
    publicId: controlChart.publicId,
    organizationId: controlChart.organizationId,
  },
  corrective_action: {
    table: correctiveAction,
    id: correctiveAction.id,
    publicId: correctiveAction.publicId,
    organizationId: correctiveAction.organizationId,
  },
  customer: {
    table: customer,
    id: customer.id,
    publicId: customer.publicId,
    organizationId: customer.labOrganizationId,
  },
  customer_group: {
    table: customerGroup,
    id: customerGroup.id,
    publicId: customerGroup.publicId,
    organizationId: customerGroup.labOrganizationId,
  },
  material: {
    table: material,
    id: material.id,
    publicId: material.publicId,
    organizationId: material.organizationId,
  },
  non_conformance: {
    table: nonConformance,
    id: nonConformance.id,
    publicId: nonConformance.publicId,
    organizationId: nonConformance.organizationId,
  },
  personnel_competence: {
    table: personnelCompetence,
    id: personnelCompetence.id,
    publicId: personnelCompetence.publicId,
    organizationId: personnelCompetence.organizationId,
  },
  proficiency_test: {
    table: proficiencyTest,
    id: proficiencyTest.id,
    publicId: proficiencyTest.publicId,
    organizationId: proficiencyTest.organizationId,
  },
  reference_standard: {
    table: referenceStandard,
    id: referenceStandard.id,
    publicId: referenceStandard.publicId,
    organizationId: referenceStandard.organizationId,
  },
  service: {
    table: service,
    id: service.id,
    publicId: service.publicId,
    organizationId: service.organizationId,
  },
  service_order: {
    table: serviceOrder,
    id: serviceOrder.id,
    publicId: serviceOrder.publicId,
    organizationId: serviceOrder.organizationId,
  },
};

export async function resolveRecordPublicId(
  kind: RecordKind,
  publicId: string,
  organizationId: string,
): Promise<number | null> {
  const record = RECORD_TABLES[kind];
  const [row] = await orgDb(organizationId).transaction((o) =>
    o
      .select({ id: record.id })
      .from(record.table)
      .where(
        and(
          eq(record.publicId, publicId),
          eq(record.organizationId, organizationId),
        ),
      )
      .limit(1),
  );
  const id = row?.id;
  return typeof id === "number" ? id : null;
}

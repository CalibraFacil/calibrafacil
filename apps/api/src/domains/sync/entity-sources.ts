import {
  type AnyColumn,
  type SQL,
  and,
  asc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
} from "drizzle-orm";
import type { PgTable, SelectedFields } from "drizzle-orm/pg-core";
import {
  asset,
  assetType,
  calibrationJob,
  calibrationMethod,
  customer,
  environmentalLimits,
  massCompositionProfile,
  referenceStandard,
  service,
  serviceOrder,
} from "@calibra-facil/db/schema";
import {
  SYNC_ENTITY_ORDER,
  type SyncEntity,
} from "@calibra-facil/contracts/sync-entities";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { listIdentifiersByOwner } from "../../lib/party-identifiers";
import { buildUnitScopeCondition } from "../../lib/units";
import type { MemberData } from "../../middleware/permission";
import { attachReferenceStandardCertificateDocuments } from "./standard-documents";

export type SyncScope = Pick<
  MemberData,
  "organizationId" | "selectedUnitScope" | "activeUnitId" | "accessibleUnitIds"
>;

export type SyncEntityRow = {
  id: number;
  payload: Record<string, unknown>;
  deleted: boolean;
  changedAt: Date | null;
};

export type SyncEntitySource = {
  readonly entityType: SyncEntity;
  byIds(
    o: OrgDb,
    scope: SyncScope,
    ids: readonly number[],
  ): Promise<SyncEntityRow[]>;
  page(
    o: OrgDb,
    scope: SyncScope,
    afterId: number,
    limit: number,
  ): Promise<SyncEntityRow[]>;
};

type UnitColumn = AnyColumn<{ data: number }>;

type SourceDefinition = {
  entityType: SyncEntity;
  table: PgTable;
  fields: SelectedFields;
  id: AnyColumn<{ data: number }>;
  unit: UnitColumn | null;
  deletedAt: AnyColumn | null;
  visible?: SQL | undefined;
  live?: SQL | undefined;
  enrich?: (
    o: OrgDb,
    rows: Array<Record<string, unknown>>,
  ) => Promise<Array<Record<string, unknown>>>;
};

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function rowOf(
  definition: SourceDefinition,
  row: Record<string, unknown>,
): SyncEntityRow | null {
  const id = row.id;
  if (typeof id !== "number") return null;
  const deleted =
    definition.deletedAt !== null &&
    row.deletedAt !== null &&
    row.deletedAt !== undefined;
  return {
    id,
    payload: row,
    deleted,
    changedAt: toDate(row.updatedAt ?? row.publishedAt),
  };
}

function define(definition: SourceDefinition): SyncEntitySource {
  const unitCondition = (scope: SyncScope) =>
    definition.unit
      ? buildUnitScopeCondition(definition.unit, scope)
      : undefined;

  async function read(o: OrgDb, where: SQL | undefined, limit?: number) {
    const ordered = o
      .select(definition.fields)
      .from(definition.table)
      .where(where)
      .orderBy(asc(definition.id));
    const rows =
      limit === undefined ? await ordered : await ordered.limit(limit);
    const enriched = definition.enrich
      ? await definition.enrich(o, rows)
      : rows;
    return enriched.flatMap((row) => rowOf(definition, row) ?? []);
  }

  return {
    entityType: definition.entityType,
    async byIds(o, scope, ids) {
      if (ids.length === 0) return [];
      return read(
        o,
        and(
          inArray(definition.id, [...ids]),
          unitCondition(scope),
          definition.visible,
        ),
      );
    },
    async page(o, scope, afterId, limit) {
      return read(
        o,
        and(
          gt(definition.id, afterId),
          unitCondition(scope),
          definition.visible,
          definition.live,
        ),
        limit,
      );
    },
  };
}

const assetTypeSource = define({
  entityType: "asset_type",
  table: assetType,
  fields: getTableColumns(assetType),
  id: assetType.id,
  unit: null,
  deletedAt: null,
});

const customerSource = define({
  entityType: "customer",
  table: customer,
  fields: {
    id: customer.id,
    publicId: customer.publicId,
    name: customer.name,
    country: customer.country,
    email: customer.email,
    phone: customer.phone,
    address: customer.address,
    compliance: customer.compliance,
    updatedAt: customer.updatedAt,
  },
  id: customer.id,
  unit: null,
  deletedAt: null,
  enrich: attachCustomerIdentifiers,
});

async function attachCustomerIdentifiers(
  o: OrgDb,
  rows: Array<Record<string, unknown>>,
) {
  const ids = rows.flatMap((row) =>
    typeof row.id === "number" ? [row.id] : [],
  );
  const byCustomer = await listIdentifiersByOwner(o, "customer", ids);
  return rows.map((row) => ({
    ...row,
    identifiers:
      typeof row.id === "number" ? (byCustomer.get(row.id) ?? []) : [],
  }));
}

const assetSource = define({
  entityType: "asset",
  table: asset,
  fields: {
    id: asset.id,
    publicId: asset.publicId,
    organizationId: asset.labOrganizationId,
    unitId: asset.unitId,
    customerId: asset.customerId,
    assetTypeId: asset.assetTypeId,
    name: asset.name,
    serialNumber: asset.serialNumber,
    tag: asset.tag,
    manufacturer: asset.manufacturer,
    model: asset.model,
    baseMeasurementUnit: asset.baseMeasurementUnit,
    specifications: asset.specifications,
    lastCalibrationDate: asset.lastCalibrationDate,
    nextCalibrationDate: asset.nextCalibrationDate,
    comments: asset.comments,
    metrologyRegime: asset.metrologyRegime,
    regulatedInterval: asset.regulatedInterval,
    nextLegalVerificationDate: asset.nextLegalVerificationDate,
    installedAt: asset.installedAt,
    status: asset.status,
    updatedAt: asset.updatedAt,
    deletedAt: asset.deletedAt,
  },
  id: asset.id,
  unit: asset.unitId,
  deletedAt: asset.deletedAt,
  live: isNull(asset.deletedAt),
});

const serviceSource = define({
  entityType: "service",
  table: service,
  fields: {
    id: service.id,
    publicId: service.publicId,
    organizationId: service.organizationId,
    unitId: service.unitId,
    assetTypeId: service.assetTypeId,
    methodId: service.methodId,
    name: service.name,
    description: service.description,
    isActive: service.isActive,
    updatedAt: service.updatedAt,
  },
  id: service.id,
  unit: service.unitId,
  deletedAt: null,
  live: eq(service.isActive, true),
});

const referenceStandardSource = define({
  entityType: "reference_standard",
  table: referenceStandard,
  fields: {
    id: referenceStandard.id,
    publicId: referenceStandard.publicId,
    organizationId: referenceStandard.organizationId,
    unitId: referenceStandard.unitId,
    name: referenceStandard.name,
    kind: referenceStandard.kind,
    type: referenceStandard.type,
    serialNumber: referenceStandard.serialNumber,
    manufacturer: referenceStandard.manufacturer,
    model: referenceStandard.model,
    certificateNumber: referenceStandard.certificateNumber,
    calibratedBy: referenceStandard.calibratedBy,
    calibrationDate: referenceStandard.calibrationDate,
    nextCalibrationDate: referenceStandard.nextCalibrationDate,
    referenceValue: referenceStandard.referenceValue,
    uncertainty: referenceStandard.uncertainty,
    uncertaintyUnit: referenceStandard.uncertaintyUnit,
    coverageFactor: referenceStandard.coverageFactor,
    distribution: referenceStandard.distribution,
    drift: referenceStandard.drift,
    certifiedValues: referenceStandard.certifiedValues,
    metrologyData: referenceStandard.metrologyData,
    status: referenceStandard.status,
    createdAt: referenceStandard.createdAt,
    updatedAt: referenceStandard.updatedAt,
    deletedAt: referenceStandard.deletedAt,
  },
  id: referenceStandard.id,
  unit: referenceStandard.unitId,
  deletedAt: referenceStandard.deletedAt,
  live: isNull(referenceStandard.deletedAt),
  enrich: (o, rows) => attachReferenceStandardCertificateDocuments(o, rows),
});

const environmentalLimitSource = define({
  entityType: "environmental_limit",
  table: environmentalLimits,
  fields: getTableColumns(environmentalLimits),
  id: environmentalLimits.id,
  unit: environmentalLimits.unitId,
  deletedAt: null,
});

const calibrationJobSource = define({
  entityType: "calibration_job",
  table: calibrationJob,
  fields: {
    id: calibrationJob.id,
    publicId: calibrationJob.publicId,
    jobId: calibrationJob.jobId,
    organizationId: calibrationJob.organizationId,
    unitId: calibrationJob.unitId,
    customerId: calibrationJob.customerId,
    assetId: calibrationJob.assetId,
    serviceId: calibrationJob.serviceId,
    technicianId: calibrationJob.technicianId,
    methodSnapshot: calibrationJob.methodSnapshot,
    assetSnapshot: calibrationJob.assetSnapshot,
    standardsSnapshot: calibrationJob.standardsSnapshot,
    environmentalSnapshot: calibrationJob.environmentalSnapshot,
    calibrationLocationSnapshot: calibrationJob.calibrationLocationSnapshot,
    calibrationPhaseSnapshot: calibrationJob.calibrationPhaseSnapshot,
    data: calibrationJob.data,
    results: calibrationJob.results,
    scopeComplianceStatus: calibrationJob.scopeComplianceStatus,
    scopeComplianceFindings: calibrationJob.scopeComplianceFindings,
    scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
    methodDeviations: calibrationJob.methodDeviations,
    status: calibrationJob.status,
    dueDate: calibrationJob.dueDate,
    createdAt: calibrationJob.createdAt,
    updatedAt: calibrationJob.updatedAt,
  },
  id: calibrationJob.id,
  unit: calibrationJob.unitId,
  deletedAt: null,
});

const serviceOrderSource = define({
  entityType: "service_order",
  table: serviceOrder,
  fields: {
    id: serviceOrder.id,
    publicId: serviceOrder.publicId,
    organizationId: serviceOrder.organizationId,
    unitId: serviceOrder.unitId,
    serviceOrderNumber: serviceOrder.serviceOrderNumber,
    customerId: serviceOrder.customerId,
    assetId: serviceOrder.assetId,
    clientContactId: serviceOrder.clientContactId,
    clientContactSnapshot: serviceOrder.clientContactSnapshot,
    intakeType: serviceOrder.intakeType,
    sourceServiceOrderId: serviceOrder.sourceServiceOrderId,
    status: serviceOrder.status,
    priority: serviceOrder.priority,
    responsibleTechnicianId: serviceOrder.responsibleTechnicianId,
    claimedDefect: serviceOrder.claimedDefect,
    intakeCondition: serviceOrder.intakeCondition,
    accessories: serviceOrder.accessories,
    invoiceRemittanceNumber: serviceOrder.invoiceRemittanceNumber,
    invoiceRemittanceKey: serviceOrder.invoiceRemittanceKey,
    invoiceRemittanceIssuedAt: serviceOrder.invoiceRemittanceIssuedAt,
    carrierName: serviceOrder.carrierName,
    carrierDocument: serviceOrder.carrierDocument,
    thirdPartyName: serviceOrder.thirdPartyName,
    thirdPartyDocument: serviceOrder.thirdPartyDocument,
    thirdPartyPhone: serviceOrder.thirdPartyPhone,
    deliveryMethod: serviceOrder.deliveryMethod,
    internalNotes: serviceOrder.internalNotes,
    clientVisibleNotes: serviceOrder.clientVisibleNotes,
    evaluationFeeCents: serviceOrder.evaluationFeeCents,
    warrantyUntil: serviceOrder.warrantyUntil,
    warrantyTerms: serviceOrder.warrantyTerms,
    openedAt: serviceOrder.openedAt,
    updatedAt: serviceOrder.updatedAt,
  },
  id: serviceOrder.id,
  unit: serviceOrder.unitId,
  deletedAt: null,
});

const publishedMethodSource = define({
  entityType: "published_method",
  table: calibrationMethod,
  fields: {
    id: calibrationMethod.id,
    publicId: calibrationMethod.publicId,
    organizationId: calibrationMethod.organizationId,
    assetTypeId: calibrationMethod.assetTypeId,
    name: calibrationMethod.name,
    version: calibrationMethod.version,
    dataFields: calibrationMethod.dataFields,
    variableBindings: calibrationMethod.variableBindings,
    formulas: calibrationMethod.formulas,
    measurementModels: calibrationMethod.measurementModels,
    coverage: calibrationMethod.coverage,
    pooledRepeatabilities: calibrationMethod.pooledRepeatabilities,
    curveFits: calibrationMethod.curveFits,
    validations: calibrationMethod.validations,
    uncertaintyParams: calibrationMethod.uncertaintyParams,
    certificateContent: calibrationMethod.certificateContent,
    monteCarloValidation: calibrationMethod.monteCarloValidation,
    methodFingerprint: calibrationMethod.methodFingerprint,
    methodEngine: calibrationMethod.methodEngine,
    compiledMethod: calibrationMethod.compiledMethod,
    publicationEvidence: calibrationMethod.publicationEvidence,
    publishedAt: calibrationMethod.publishedAt,
  },
  id: calibrationMethod.id,
  unit: null,
  deletedAt: null,
  visible: eq(calibrationMethod.status, "PUBLISHED"),
});

const massCompositionProfileSource = define({
  entityType: "mass_composition_profile",
  table: massCompositionProfile,
  fields: {
    id: massCompositionProfile.id,
    profileKey: massCompositionProfile.profileKey,
    profileClass: massCompositionProfile.profileClass,
    nominal: massCompositionProfile.nominal,
    nominalG: massCompositionProfile.nominalG,
    value: massCompositionProfile.value,
    uncertainty: massCompositionProfile.uncertainty,
    unit: massCompositionProfile.unit,
    maxError: massCompositionProfile.maxError,
    drift: massCompositionProfile.drift,
    buoyancy: massCompositionProfile.buoyancy,
    coverageFactor: massCompositionProfile.coverageFactor,
    quantityAvailable: massCompositionProfile.quantityAvailable,
  },
  id: massCompositionProfile.id,
  unit: null,
  deletedAt: null,
  visible: and(
    eq(massCompositionProfile.status, "ACTIVE"),
    isNull(massCompositionProfile.deletedAt),
  ),
});

const SOURCES = {
  asset_type: assetTypeSource,
  customer: customerSource,
  asset: assetSource,
  service: serviceSource,
  reference_standard: referenceStandardSource,
  environmental_limit: environmentalLimitSource,
  calibration_job: calibrationJobSource,
  service_order: serviceOrderSource,
  published_method: publishedMethodSource,
  mass_composition_profile: massCompositionProfileSource,
} satisfies Record<SyncEntity, SyncEntitySource>;

export const SYNC_ENTITY_SOURCES: readonly SyncEntitySource[] =
  SYNC_ENTITY_ORDER.map((entityType) => SOURCES[entityType]);

export function syncEntitySource(entityType: SyncEntity): SyncEntitySource {
  return SOURCES[entityType];
}

export function syncScopeFingerprint(scope: SyncScope): string {
  const units = [...scope.accessibleUnitIds]
    .toSorted((a, b) => a - b)
    .join(",");
  const text = [
    scope.organizationId,
    scope.selectedUnitScope,
    scope.selectedUnitScope === "unit" ? String(scope.activeUnitId ?? "") : "",
    units,
  ].join("|");
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

import {
  asset,
  assetType,
  calibrationMethod,
  customer,
  service,
  type JobStatus,
  type MethodSnapshot,
} from "@calibra-facil/db/schema";
import { MethodInputFieldSchema } from "@calibra-facil/schemas";
import { insertJobs } from "./job-fixtures";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { withStatusRepair } from "./state-fixtures";
import { seedCustomerTaxId } from "./seed";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

const POINTS_TABLE_KEY = "pontos";

function issuableMethodSnapshot(methodId: number): MethodSnapshot {
  return {
    methodId,
    methodName: "Método de Teste",
    methodVersion: 1,
    accreditedScope: false,
    dataFields: MethodInputFieldSchema.array().parse([
      {
        key: `${POINTS_TABLE_KEY}_carga_nominal`,
        label: "Carga nominal",
        type: "number",
        quantityKind: "reference",
      },
    ]),
    variableBindings: [],
    formulas: [
      {
        outputKey: "erro",
        label: "Erro de indicação",
        expression: "indicacao - referencia",
        unit: "g",
        scope: { kind: "table_row", tableKey: POINTS_TABLE_KEY },
        reporting: {
          includeInCertificate: true,
          role: "primary_result",
          group: "calibration_result",
        },
      },
      {
        outputKey: "u_expandida",
        label: "Incerteza expandida",
        expression: "fator_k * u_combinada",
        unit: "g",
        scope: { kind: "table_row", tableKey: POINTS_TABLE_KEY },
        reporting: {
          includeInCertificate: true,
          role: "expanded_uncertainty",
          group: "calibration_result",
        },
      },
      {
        outputKey: "u_combinada",
        label: "Incerteza-padrão combinada",
        expression: "u_combinada",
        unit: "g",
        scope: { kind: "table_row", tableKey: POINTS_TABLE_KEY },
        reporting: {
          role: "combined_standard_uncertainty",
          group: "uncertainty_budget",
        },
      },
      {
        outputKey: "nu_eff",
        label: "Graus de liberdade efetivos",
        expression: "1000000000",
        scope: { kind: "table_row", tableKey: POINTS_TABLE_KEY },
        reporting: {
          role: "effective_degrees_of_freedom",
          group: "uncertainty_budget",
        },
      },
      {
        outputKey: "fator_k",
        label: "Fator de abrangência",
        expression: "coverage_factor",
        scope: { kind: "table_row", tableKey: POINTS_TABLE_KEY },
        reporting: {
          includeInCertificate: true,
          role: "coverage_factor",
          group: "uncertainty_budget",
        },
      },
    ],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  };
}

const ISSUABLE_DATA = {
  [POINTS_TABLE_KEY]: [{ carga_nominal: "500" }, { carga_nominal: "1000" }],
};
const ISSUABLE_RESULTS = {
  erro: ["-0.52", "-1.04"],
  u_expandida: ["0.12", "0.13"],
  u_combinada: ["0.06", "0.065"],
  fator_k: ["2", "2"],
  nu_eff: ["1000000000", "1000000000"],
  __compiledExecution: {
    coverage: { kind: "factor", factor: "2", probability: "0.9545" },
    engine: {
      engineVersion: "1.0.0-test",
      contractVersion: "1.0",
      moduleSha256: "0".repeat(64),
      moduleVerified: true,
    },
    resultFingerprint: "cf-sha256:issuable",
    measurementModelResults: [],
  },
};

export type SeededIssuableJob = {
  jobId: number;
  jobNumber: string;
  customerId: number;
  assetId: number;
  serviceId: number;
  methodId: number;
};

export async function seedIssuableJob(params: {
  organizationId: string;
  unitId: number;
  userId: string;
  jobNumber?: string;
  status?: JobStatus;
  approvedBy?: string;
  customerName?: string;
  withoutReportedUncertainty?: boolean;
}): Promise<SeededIssuableJob> {
  const jobNumber = params.jobNumber ?? "CAL-2026-0001";

  const [customerRow] = await db
    .insert(customer)
    .values({
      name: params.customerName ?? "Cliente de Teste",
      labOrganizationId: params.organizationId,
      createdAt: EPOCH,
    })
    .returning();
  if (!customerRow) throw new Error("seedIssuableJob: customer insert failed");
  await seedCustomerTaxId({
    organizationId: params.organizationId,
    customerId: customerRow.id,
    value: "12345678000199",
  });

  const [assetTypeRow] = await db
    .insert(assetType)
    .values({
      name: `Balança ${jobNumber}`,
      slug: `balanca-${jobNumber.toLowerCase()}`,
      definition: [],
      createdAt: EPOCH,
    })
    .returning();
  if (!assetTypeRow)
    throw new Error("seedIssuableJob: assetType insert failed");

  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: customerRow.id,
        labOrganizationId: params.organizationId,
        assetTypeId: assetTypeRow.id,
        name: "Balança Analítica",
        serialNumber: `SN-${jobNumber}`,
        tag: `TAG-${jobNumber}`,
        manufacturer: "Fabricante Teste",
        model: "MOD-100",
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!assetRow) throw new Error("seedIssuableJob: asset insert failed");

  const [serviceRow] = await db
    .insert(service)
    .values({
      unitId: params.unitId,
      organizationId: params.organizationId,
      name: "Calibração de Balança",
      createdAt: EPOCH,
    })
    .returning();
  if (!serviceRow) throw new Error("seedIssuableJob: service insert failed");

  const [methodRow] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: params.organizationId,
        assetTypeId: assetTypeRow.id,
        name: `Método ${jobNumber}`,
        version: 1,
        status: "PUBLISHED",
        accreditedScope: false,
        dataFields: [],
        createdBy: params.userId,
        publishedAt: EPOCH,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!methodRow) throw new Error("seedIssuableJob: method insert failed");

  await db
    .update(service)
    .set({ methodId: methodRow.id })
    .where(eq(service.id, serviceRow.id));

  const snapshot = issuableMethodSnapshot(methodRow.id);
  if (params.withoutReportedUncertainty) {
    snapshot.formulas = (snapshot.formulas ?? []).filter(
      (formula) => formula.reporting?.role !== "expanded_uncertainty",
    );
  }

  const [jobRow] = await insertJobs({
    jobId: jobNumber,
    certificateName: jobNumber,
    organizationId: params.organizationId,
    unitId: params.unitId,
    customerId: customerRow.id,
    assetId: assetRow.id,
    serviceId: serviceRow.id,
    methodSnapshot: snapshot,
    data: ISSUABLE_DATA,
    results: ISSUABLE_RESULTS,
    status: params.status ?? "GENERATING_PDF",
    performedAt: EPOCH,
    approvedAt: EPOCH,
    approvedBy: params.approvedBy ?? params.userId,
    createdBy: params.userId,
    createdAt: EPOCH,
  });
  if (!jobRow)
    throw new Error("seedIssuableJob: calibration_job insert failed");

  return {
    jobId: jobRow.id,
    jobNumber,
    customerId: customerRow.id,
    assetId: assetRow.id,
    serviceId: serviceRow.id,
    methodId: methodRow.id,
  };
}

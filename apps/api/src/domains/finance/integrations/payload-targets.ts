import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  commercialAgreement,
  customer,
  integrationObjectLink,
  service,
  serviceOrder,
  serviceOrderExecution,
  serviceOrderExecutionItem,
} from "@calibra-facil/db/schema";
import {
  type ContaAzulConnectionConfig,
  type IntegrationSyncTarget,
} from "@calibra-facil/shared";
import { and, count, eq, gt, inArray, isNotNull } from "drizzle-orm";
import { loadBillingDocumentPayloadsForIntegration } from "../finance";
import {
  loadBillingDocumentPayloads,
  loadCatalogItemPayloads,
  loadContractPayloads,
  loadPayablePayloads,
  loadServiceOrderPayloads,
} from "./payloads-commercial";
import {
  buildPessoaExternalId,
  loadCustomerPayloads,
  loadSupplierPayloads,
  loadTransporterPayloads,
} from "./payloads-parties";
import {
  agreementInUnitCondition,
  customerInUnitCondition,
  unitScopeCondition,
  type IntegrationUnitScope,
} from "./unit-scope";
import { type GenericConnectionRecord } from "./types";
import {
  OPEN_JOB_STATUSES,
  CERTIFICATE_ISSUED_JOB_STATUSES,
} from "@calibra-facil/schemas";

export async function loadTargetPayloads(
  organizationId: string,
  target: IntegrationSyncTarget,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
) {
  switch (target) {
    case "catalog_item":
      return loadCatalogItemPayloads(organizationId, limit, executor, unitId);
    case "contract":
      return loadContractPayloads(organizationId, limit, executor, unitId);
    case "customer":
      return loadCustomerPayloads(organizationId, limit, executor, unitId);
    case "supplier":
      return loadSupplierPayloads(organizationId, limit, executor, unitId);
    case "transporter":
      return loadTransporterPayloads(organizationId, limit, executor, unitId);
    case "service_order":
      return loadServiceOrderPayloads(organizationId, limit, executor, unitId);
    case "billing_document":
      return loadBillingDocumentPayloads(
        organizationId,
        limit,
        executor,
        unitId,
      );
    case "payable":
      return loadPayablePayloads(organizationId, limit, executor, unitId);
  }
}

export async function countLocalTargetRecords(
  organizationId: string,
  target: IntegrationSyncTarget,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
) {
  switch (target) {
    case "catalog_item": {
      const [row] = await executor
        .select({ total: count() })
        .from(service)
        .where(
          and(
            eq(service.organizationId, organizationId),
            unitScopeCondition(service.unitId, unitId),
          ),
        );
      return Number(row?.total ?? 0);
    }
    case "contract": {
      const [row] = await executor
        .select({ total: count() })
        .from(commercialAgreement)
        .where(
          and(
            eq(commercialAgreement.organizationId, organizationId),
            eq(commercialAgreement.status, "ACTIVE"),
            agreementInUnitCondition(
              organizationId,
              commercialAgreement.id,
              unitId,
            ),
          ),
        );
      return Number(row?.total ?? 0);
    }
    case "customer": {
      const [row] = await executor
        .select({ total: count() })
        .from(customer)
        .where(
          and(
            eq(customer.labOrganizationId, organizationId),
            customerInUnitCondition(organizationId, customer.id, unitId),
          ),
        );
      return Number(row?.total ?? 0);
    }
    case "supplier": {
      const rows = await executor
        .select({
          id: serviceOrder.id,
          name: serviceOrder.thirdPartyName,
          taxId: serviceOrder.thirdPartyDocument,
        })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.organizationId, organizationId),
            isNotNull(serviceOrder.thirdPartyName),
            unitScopeCondition(serviceOrder.unitId, unitId),
          ),
        );
      return new Set(
        rows
          .filter((row) => row.name?.trim())
          .map((row) =>
            buildPessoaExternalId({
              role: "supplier",
              sourceId: row.id,
              document: row.taxId,
            }),
          ),
      ).size;
    }
    case "transporter": {
      const rows = await executor
        .select({
          id: serviceOrder.id,
          name: serviceOrder.carrierName,
          taxId: serviceOrder.carrierDocument,
        })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.organizationId, organizationId),
            isNotNull(serviceOrder.carrierName),
            unitScopeCondition(serviceOrder.unitId, unitId),
          ),
        );
      return new Set(
        rows
          .filter((row) => row.name?.trim())
          .map((row) =>
            buildPessoaExternalId({
              role: "transporter",
              sourceId: row.id,
              document: row.taxId,
            }),
          ),
      ).size;
    }
    case "service_order": {
      const [row] = await executor
        .select({ total: count() })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.organizationId, organizationId),
            unitScopeCondition(calibrationJob.unitId, unitId),
            inArray(calibrationJob.status, [
              ...OPEN_JOB_STATUSES,
              ...CERTIFICATE_ISSUED_JOB_STATUSES,
            ]),
          ),
        );
      return Number(row?.total ?? 0);
    }
    case "billing_document": {
      const payloads = await loadBillingDocumentPayloadsForIntegration(
        organizationId,
        500,
        executor,
        unitId,
      );
      return payloads.length;
    }
    case "payable": {
      const [row] = await executor
        .select({ total: count() })
        .from(serviceOrderExecutionItem)
        .innerJoin(
          serviceOrderExecution,
          eq(serviceOrderExecutionItem.executionId, serviceOrderExecution.id),
        )
        .innerJoin(
          serviceOrder,
          eq(serviceOrderExecution.serviceOrderId, serviceOrder.id),
        )
        .where(
          and(
            eq(serviceOrder.organizationId, organizationId),
            unitScopeCondition(serviceOrder.unitId, unitId),
            isNotNull(serviceOrder.thirdPartyName),
            isNotNull(serviceOrderExecution.finishedAt),
            gt(serviceOrderExecutionItem.unitCostCents, 0),
          ),
        );
      return Number(row?.total ?? 0);
    }
  }
}

export async function countLinkedTargetRecords(
  organizationId: string,
  integrationId: string,
  target: IntegrationSyncTarget,
  executor: OrgDb,
) {
  const [row] = await executor
    .select({ total: count() })
    .from(integrationObjectLink)
    .where(
      and(
        eq(integrationObjectLink.integrationId, integrationId),
        eq(integrationObjectLink.target, target),
      ),
    );
  return Number(row?.total ?? 0);
}

export function hasRemoteValidation(record: GenericConnectionRecord) {
  return Boolean(
    record.integration.lastValidatedAt &&
    !record.integration.lastValidationFailure,
  );
}

export function isContaAzulCommercialCatalogEnabled(
  config: ContaAzulConnectionConfig,
) {
  return config.enabledTargets.services || config.enabledTargets.products;
}

export function isContaAzulCommercialExportEnabled(
  config: ContaAzulConnectionConfig,
) {
  return (
    config.enabledTargets.sales ||
    (config.exportMode === "budget_to_sale" && config.enabledTargets.budgets)
  );
}

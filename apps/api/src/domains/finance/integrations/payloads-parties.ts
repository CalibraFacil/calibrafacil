import type { OrgDb } from "@calibra-facil/db/for-org";
import { customer, serviceOrder } from "@calibra-facil/db/schema";
import {
  formatIntegrationCustomerAddress,
  type IntegrationCustomerAddress,
  type IntegrationCustomerPayload,
  type IntegrationSupplierPayload,
  type IntegrationTransporterPayload,
} from "@calibra-facil/shared";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  customerInUnitCondition,
  unitScopeCondition,
  type IntegrationUnitScope,
} from "./unit-scope";
import { readCustomerTaxIds } from "../../../lib/party-identifiers";

export async function loadCustomerPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationCustomerPayload[]> {
  const rows = await executor
    .select({
      id: customer.id,
      name: customer.name,
      taxId: customer.taxId,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    })
    .from(customer)
    .where(
      and(
        eq(customer.labOrganizationId, organizationId),
        customerInUnitCondition(organizationId, customer.id, unitId),
      ),
    )
    .limit(limit)
    .orderBy(desc(customer.updatedAt));
  const withTaxIds = await readCustomerTaxIds(executor, rows);
  return withTaxIds.map((row) => mapCustomerRowToPayload(row, organizationId));
}

const LEGACY_ADDRESS_KEYS = [
  "cep",
  "number",
  "street",
  "complement",
  "neighbourhood",
  "city",
  "state",
] as const;

function integrationAddressParts(
  address: (typeof customer.$inferSelect)["address"],
): IntegrationCustomerAddress {
  if (!address) return address;
  const parts: NonNullable<IntegrationCustomerAddress> = {};
  for (const key of LEGACY_ADDRESS_KEYS) {
    const value = address[key];
    if (value !== undefined) parts[key] = value;
  }
  if (address.country && address.country !== "BR") {
    parts.country = address.country;
  }
  return parts;
}

function mapCustomerRowToPayload(
  row: {
    id: number;
    name: string;
    taxId: string | null;
    email: string | null;
    phone: string | null;
    address: (typeof customer.$inferSelect)["address"];
    createdAt: Date | null;
    updatedAt: Date | null;
  },
  organizationId: string,
): IntegrationCustomerPayload {
  return {
    externalId: `customer:${row.id}`,
    organizationId,
    name: row.name,
    taxId: row.taxId,
    email: row.email,
    phone: row.phone,
    address: formatIntegrationCustomerAddress(row.address),
    addressParts: integrationAddressParts(row.address),
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export async function loadCustomerPayloadByExternalId(
  organizationId: string,
  externalId: string,
  executor: OrgDb,
): Promise<IntegrationCustomerPayload | null> {
  const match = externalId.match(/^customer:(\d+)$/);
  if (!match?.[1]) return null;
  const customerId = Number(match[1]);
  if (!Number.isInteger(customerId) || customerId <= 0) return null;
  const [row] = await executor
    .select({
      id: customer.id,
      name: customer.name,
      taxId: customer.taxId,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    })
    .from(customer)
    .where(
      and(
        eq(customer.id, customerId),
        eq(customer.labOrganizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const [withTaxId] = await readCustomerTaxIds(executor, [row]);
  return mapCustomerRowToPayload(withTaxId ?? row, organizationId);
}

function normalizeDocumentDigits(value: string | null | undefined) {
  return value?.replace(/\D+/g, "") ?? "";
}

export function buildPessoaExternalId(params: {
  role: "supplier" | "transporter";
  sourceId: number;
  document: string | null;
}) {
  const documentDigits = normalizeDocumentDigits(params.document);
  return documentDigits.length > 0
    ? `${params.role}:document:${documentDigits}`
    : `${params.role}:service_order:${params.sourceId}`;
}

function dedupePessoaPayloads<
  TPayload extends IntegrationSupplierPayload | IntegrationTransporterPayload,
>(payloads: TPayload[], limit: number) {
  const deduped = new Map<string, TPayload>();

  for (const payload of payloads) {
    if (!deduped.has(payload.externalId)) {
      deduped.set(payload.externalId, payload);
    }
    if (deduped.size >= limit) {
      break;
    }
  }

  return [...deduped.values()];
}

export async function loadSupplierPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationSupplierPayload[]> {
  const rows = await executor
    .select({
      id: serviceOrder.id,
      name: serviceOrder.thirdPartyName,
      taxId: serviceOrder.thirdPartyDocument,
      phone: serviceOrder.thirdPartyPhone,
      createdAt: serviceOrder.createdAt,
      updatedAt: serviceOrder.updatedAt,
    })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.organizationId, organizationId),
        isNotNull(serviceOrder.thirdPartyName),
        unitScopeCondition(serviceOrder.unitId, unitId),
      ),
    )
    .orderBy(desc(serviceOrder.updatedAt));
  return dedupePessoaPayloads(
    rows
      .filter((row) => row.name?.trim())
      .map((row) => ({
        externalId: buildPessoaExternalId({
          role: "supplier",
          sourceId: row.id,
          document: row.taxId,
        }),
        organizationId,
        pessoaRole: "supplier",
        name: row.name?.trim() ?? "",
        taxId: row.taxId,
        email: null,
        phone: row.phone,
        address: null,
        createdAt: row.createdAt?.toISOString?.() ?? null,
        updatedAt: row.updatedAt?.toISOString?.() ?? null,
      })),
    limit,
  );
}

export async function loadTransporterPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationTransporterPayload[]> {
  const rows = await executor
    .select({
      id: serviceOrder.id,
      name: serviceOrder.carrierName,
      taxId: serviceOrder.carrierDocument,
      createdAt: serviceOrder.createdAt,
      updatedAt: serviceOrder.updatedAt,
    })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.organizationId, organizationId),
        isNotNull(serviceOrder.carrierName),
        unitScopeCondition(serviceOrder.unitId, unitId),
      ),
    )
    .orderBy(desc(serviceOrder.updatedAt));
  return dedupePessoaPayloads(
    rows
      .filter((row) => row.name?.trim())
      .map((row) => ({
        externalId: buildPessoaExternalId({
          role: "transporter",
          sourceId: row.id,
          document: row.taxId,
        }),
        organizationId,
        pessoaRole: "transporter",
        name: row.name?.trim() ?? "",
        taxId: row.taxId,
        email: null,
        phone: null,
        address: null,
        createdAt: row.createdAt?.toISOString?.() ?? null,
        updatedAt: row.updatedAt?.toISOString?.() ?? null,
      })),
    limit,
  );
}

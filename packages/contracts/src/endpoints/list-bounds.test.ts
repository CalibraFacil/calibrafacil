import { describe, expect, it } from "vitest";
import { z } from "zod";

import type { EndpointDef } from "./define";
import { ENDPOINT_GROUPS } from "./index";

const MAX_LIST_ROWS = 500;

const UNBOUNDED_LISTS = new Set([
  "apiKeys.list",
  "assets.auditLog",
  "assetTypes.list",
  "capas.auditLog",
  "creditNotes.listCreditNotes",
  "customerGroups.list",
  "customers.listTaxExemptions",
  "customers.ootEvents",
  "finance.listAutomaticSendRules",
  "finance.listBillingReadiness",
  "finance.listCertificateReleasePolicies",
  "finance.listContracts",
  "finance.listErpExports",
  "integrations.list",
  "integrations.listDrift",
  "jobs.activity",
  "jobs.listTechnicians",
  "listViews.list",
  "methods.audit",
  "nfse.listDocuments",
  "nfse.listServiceCodes",
  "nonConformances.auditLog",
  "proficiencyTests.auditLog",
  "proficiencyTests.listPlan",
  "recordComments.list",
  "reports.getTrend",
  "serviceOrders.listCommunications",
  "services.auditLog",
  "standards.auditLog",
  "standards.getImpactedCertificates",
  "standards.listCompositionProfiles",
  "units.getDashboardUnits",
  "units.listAdminActivity",
  "units.listAdminMembers",
  "units.listAdminUnits",
]);

function returnsList(endpoint: EndpointDef): boolean {
  const response = endpoint.response;
  if (!(response instanceof z.ZodObject)) return false;
  let data: unknown = response.shape.data;
  while (data instanceof z.ZodOptional || data instanceof z.ZodNullable) {
    data = data.unwrap();
  }
  return data instanceof z.ZodArray;
}

function rowCap(endpoint: EndpointDef): number | null {
  const query = endpoint.query;
  if (!(query instanceof z.ZodObject)) return null;
  const limit: unknown = query.shape.limit;
  if (!(limit instanceof z.ZodType)) return null;
  if (limit.safeParse(MAX_LIST_ROWS + 1).success) return null;
  const omitted = limit.safeParse(undefined);
  if (omitted.success && typeof omitted.data !== "number") return null;
  return MAX_LIST_ROWS;
}

const listEndpoints = Object.entries(ENDPOINT_GROUPS).flatMap(
  ([group, endpoints]) =>
    Object.entries(endpoints)
      .filter(
        ([, endpoint]) => endpoint.method === "get" && returnsList(endpoint),
      )
      .map(([name, endpoint]) => ({ key: `${group}.${name}`, endpoint })),
);

describe("list endpoints answer a bounded page", () => {
  it("caps every list with a limit of at most 500 rows, applied when the caller sends none", () => {
    const unbounded = listEndpoints
      .filter(({ key, endpoint }) => {
        return !UNBOUNDED_LISTS.has(key) && rowCap(endpoint) === null;
      })
      .map(({ key }) => key);
    expect(unbounded).toEqual([]);
  });

  it("keeps the grandfathered unbounded lists shrinking", () => {
    const known = new Map(
      listEndpoints.map(({ key, endpoint }) => [key, endpoint]),
    );
    const stale = [...UNBOUNDED_LISTS].filter((key) => {
      const endpoint = known.get(key);
      return endpoint === undefined || rowCap(endpoint) !== null;
    });
    expect(stale).toEqual([]);
  });
});

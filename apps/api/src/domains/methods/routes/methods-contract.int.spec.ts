import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { methodEndpoints } from "@calibra-facil/contracts";
import { methodsRouter } from "./methods";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

const POINTS_ROW = { kind: "table_row", tableKey: "pontos" } as const;

const CERTIFIABLE_METHOD = {
  dataFields: [
    {
      key: "pontos",
      label: "Pontos",
      type: "table",
      tableRole: "calibration_points",
      pointColumn: "nominal",
      columns: [
        {
          key: "nominal",
          label: "Nominal",
          type: "number",
          unit: "g",
          quantityKind: "reference",
        },
        {
          key: "indicacao",
          label: "Indicação",
          type: "number",
          unit: "g",
          quantityKind: "indication",
        },
      ],
    },
  ],
  formulas: [
    {
      outputKey: "erro",
      expression: "pontos_indicacao - pontos_nominal",
      unit: "g",
      scope: POINTS_ROW,
      reporting: { role: "primary_result", includeInCertificate: true },
    },
    {
      outputKey: "u_c",
      expression: "0.05",
      unit: "g",
      scope: POINTS_ROW,
      reporting: { role: "combined_standard_uncertainty" },
    },
    {
      outputKey: "nu_eff",
      expression: "1000000000",
      scope: POINTS_ROW,
      reporting: { role: "effective_degrees_of_freedom" },
    },
    {
      outputKey: "u_expandida",
      expression: "coverage_factor * u_c",
      unit: "g",
      scope: POINTS_ROW,
      reporting: { role: "expanded_uncertainty", includeInCertificate: true },
    },
  ],
  coverage: { kind: "factor", factor: "2", probability: "0.9545" },
} as const;

const CERTIFIABLE_SAMPLE = {
  pontos: [{ nominal: "10", indicacao: "10.1" }],
} as const;

async function parsedBody<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  expectedStatus = 200,
): Promise<z.output<TSchema>> {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(expectedStatus);
  const result = schema.safeParse(body);
  expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  return schema.parse(body);
}

describe("methods endpoints: real responses honor the definitions' response schemas", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("listMethodTemplates answers the whole curated catalog", async () => {
    const org = await seedOrg({ orgId: "org-methods-contract", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const catalog = await parsedBody(
      await methodsRouter.request("/templates"),
      methodEndpoints.listMethodTemplates.response,
    );

    expect(catalog.length).toBeGreaterThan(0);
    for (const entry of catalog) {
      expect(entry.governance.reviewStatus).toBe("draft_pending_revalidation");
    }
  });

  it("create answers 201 with the stored draft, then audit lists it and the approval request answers the row", async () => {
    const org = await seedOrg({ orgId: "org-methods-contract", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) };

    const created = await parsedBody(
      await methodsRouter.request("/", {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: "Método de contrato",
          ...CERTIFIABLE_METHOD,
        }),
      }),
      methodEndpoints.create.response,
      201,
    );
    expect(created.status).toBe("DRAFT");

    const requested = await parsedBody(
      await methodsRouter.request(`/${created.id}/request-approval`, {
        method: "POST",
        headers,
        body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
      }),
      methodEndpoints.requestApproval.response,
    );
    expect(requested.status).toBe("PENDING_APPROVAL");

    const audit = await parsedBody(
      await methodsRouter.request(`/${created.id}/audit`, { headers }),
      methodEndpoints.audit.response,
    );
    expect(audit.data.length).toBeGreaterThan(0);
  });

  it("compileDraft answers 200 ok:false with the diagnostics for a draft that does not compile", async () => {
    const org = await seedOrg({ orgId: "org-methods-contract", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const failed = await parsedBody(
      await methodsRouter.request("/compile", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          draft: {
            id: "contract_unknown_variable",
            version: 1,
            status: "draft",
            name: "Variável desconhecida",
            inputs: [
              {
                kind: "scalar",
                key: "a",
                label: "A",
                unit: "mm",
                required: true,
              },
            ],
            formulas: [
              {
                key: "erro",
                label: "Erro",
                expression: "a + variavel_inexistente",
                outputUnit: "mm",
                outputKind: "error",
                required: true,
              },
            ],
          },
        }),
      }),
      methodEndpoints.compileDraft.response,
    );
    expect(failed.ok).toBe(false);
    expect(failed.diagnostics.length).toBeGreaterThan(0);
  });
});

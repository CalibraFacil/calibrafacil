// Live contract test against a real Omie company.
//
// OPT-IN: skipped unless the runner's process.env carries OMIE_APP_KEY and
// OMIE_APP_SECRET (the app key / secret of a TEST company in the Omie developer
// portal, "Meus aplicativos"). The normal `turbo test` run does not load
// apps/api/.env, so it never fires in CI by accident. To run it:
//
//   OMIE_APP_KEY=... OMIE_APP_SECRET=... \
//   pnpm --filter @calibra-facil/api test:run \
//     src/domains/finance/integrations/__tests__/omie-contract.live.spec.ts
//
// It confirms the shapes the adapter relies on (docs/integrations/omie.md):
// ListarEmpresas, ListarCategorias, ListarContasCorrentes, ListarContasReceber,
// the fault Omie answers for a receivable that does not exist, and one
// UpsertCliente of a throwaway customer (repeated, to prove the integration code
// makes it idempotent). It WRITES that one customer, tagged "CalibraFácil", to
// the test company; Omie keeps it (delete it by hand if you care).

import { describe, expect, it } from "vitest";
import { OmieApiError, OmieClient } from "../omie-client";
import { mapCustomerToOmieCliente, toOmieDate } from "../omie-mappers";

const appKey = process.env.OMIE_APP_KEY;
const appSecret = process.env.OMIE_APP_SECRET;
const live = Boolean(appKey && appSecret);

describe.skipIf(!live)("Omie live contract", () => {
  const client = new OmieClient({
    appKey: appKey ?? "",
    appSecret: appSecret ?? "",
    // Comfortably under 240/min per method; a fresh redundant-call window.
    minRequestIntervalMs: 1_000,
  });

  it("lists the company the credentials open", async () => {
    const page = await client.listCompanies();
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items[0]?.name).toEqual(expect.any(String));
  });

  it("lists revenue categories and bank accounts with the fields we read", async () => {
    const categories = await client.listRevenueCategories();
    expect(categories.totalRecords).toBeGreaterThanOrEqual(0);
    for (const item of categories.items.slice(0, 5)) {
      expect(item).toHaveProperty("codigo");
      expect(item).toHaveProperty("descricao");
    }
    const accounts = await client.listAccounts();
    for (const item of accounts.items.slice(0, 5)) {
      expect(item).toHaveProperty("nCodCC");
      expect(item).toHaveProperty("descricao");
    }
  });

  it("lists receivables changed in a window with the fields the poll reads", async () => {
    const now = new Date();
    const page = await client.listReceivables({
      page: 1,
      pageSize: 20,
      changedFrom: toOmieDate(new Date(now.getTime() - 30 * 86_400_000)),
      changedTo: toOmieDate(now),
    });
    expect(page.page).toBe(1);
    for (const item of page.items.slice(0, 5)) {
      expect(item).toHaveProperty("codigo_lancamento_omie");
      expect(item).toHaveProperty("status_titulo");
      expect(item).toHaveProperty("data_vencimento");
    }
  });

  it("answers an unknown receivable code with a not_found fault", async () => {
    await expect(
      client.getReceivableByIntegrationCode(`cf-bd-0-${Date.now()}`),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof OmieApiError && error.kind === "not_found",
    );
  });

  it("upserts the same customer twice into one Omie record", async () => {
    const customer = mapCustomerToOmieCliente({
      externalId: "customer:contract-test",
      organizationId: "live-contract",
      name: "CalibraFácil Teste de Contrato",
      taxId: null,
      email: "contrato@example.com",
      phone: null,
      address: null,
      createdAt: null,
      updatedAt: null,
    });
    const first = await client.upsertCustomer(customer);
    expect(first.id).toMatch(/^\d+$/);
    // Past the 60 s redundant-call window is not needed: the payload differs.
    const second = await client.upsertCustomer({
      ...customer,
      nome_fantasia: "CalibraFácil Teste de Contrato (2)",
    });
    expect(second.id).toBe(first.id);
  });
});

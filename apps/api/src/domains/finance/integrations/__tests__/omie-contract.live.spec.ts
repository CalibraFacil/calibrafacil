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
    const second = await client.upsertCustomer({
      ...customer,
      nome_fantasia: "CalibraFácil Teste de Contrato (2)",
    });
    expect(second.id).toBe(first.id);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  integrationConnection,
  integrationObjectLink,
  organizationEventLog,
  organizationIntegration,
  paymentReceipt,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import {
  normalizeContaAzulConnectionConfig,
  normalizeOmieConnectionConfig,
} from "@calibra-facil/shared";
import { decryptPassword } from "@calibra-facil/signing";

import { omieIntegrationsRouter } from "./integrations-omie";
import { integrationsRouter } from "./integrations";
import { exportBillingDocumentToPrimaryIntegration } from "../finance";
import { pollOmieReceivables } from "../integrations/omie-billing-poll";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { organizationOf } from "../../../../test/integration/organization-of";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";

// Real-DB + real-RBAC tests of the Omie integration. The API connects as
// calibra_app (row-level security); only Omie itself (global fetch to
// app.omie.com.br) is stubbed.
//
//   REQ-OMIE-001  connect: Omie accepts the pair -> ACTIVE integration, secret sealed, last 4 shown, audit
//   REQ-OMIE-002  connect: Omie refuses the pair -> 422 omie_credentials_rejected, nothing stored
//   REQ-OMIE-003  a member can neither connect nor configure (admin/owner only)
//   REQ-OMIE-004  Omie is never active next to another financial ERP: connect, toggle, create and OAuth start refuse
//   REQ-OMIE-005  another laboratory cannot touch this laboratory's Omie (404)
//   REQ-OMIE-006  sending a billing document pushes the customer first, then one receivable per installment, and links them
//   REQ-OMIE-007  the poll applies RECEBIDO: installment and document PAID, one receipt even when polled twice
//   REQ-OMIE-008  config is saved; disconnect wipes links and disables

const JSON_HEADERS = { "content-type": "application/json" };
const MASTER_KEY = Buffer.alloc(32, 9).toString("base64");
const ENV = { INTEGRATIONS_MASTER_KEY: MASTER_KEY };
const CREDENTIALS = { appKey: "3812345678901", appSecret: "c0ffee5ecret9f3a" };

type OmieCall = { url: string; call: string; param: Record<string, unknown> };

/** Stub Omie: answer each method from `answers` (a function of the param). */
function stubOmie(
  answers: Record<string, (param: Record<string, unknown>) => Response>,
) {
  const calls: OmieCall[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (!url.startsWith("https://app.omie.com.br/api/v1/")) {
      throw new Error(`unexpected request to ${url}`);
    }
    const body = JSON.parse(String(init?.body));
    const param = body.param?.[0] ?? {};
    calls.push({ url, call: body.call, param });
    const answer = answers[body.call];
    if (!answer) throw new Error(`unexpected Omie call ${body.call}`);
    return answer(param);
  });
  return calls;
}

const companies = () =>
  Response.json({
    pagina: 1,
    total_de_paginas: 1,
    registros: 1,
    total_de_registros: 1,
    empresas_cadastro: [
      {
        codigo_empresa: 1,
        razao_social: "Laboratório Alfa LTDA",
        cnpj: "11.222.333/0001-81",
      },
    ],
  });

async function connect(credentials = CREDENTIALS) {
  return omieIntegrationsRouter.request(
    "/omie/connect",
    {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(credentials),
    },
    ENV,
  );
}

async function connectedOmie(
  lab: BillingLab,
  config: Record<string, unknown> = {},
) {
  stubOmie({ ListarEmpresas: companies });
  const res = await connect();
  expect(res.status).toBe(200);
  const { integrationId } = await res.json();
  vi.restoreAllMocks();
  if (Object.keys(config).length > 0) {
    const [row] = await db
      .select()
      .from(integrationConnection)
      .where(eq(integrationConnection.integrationId, integrationId));
    await db
      .update(integrationConnection)
      .set({
        config: normalizeOmieConnectionConfig({ ...row?.config, ...config }),
      })
      .where(eq(integrationConnection.integrationId, integrationId));
  }
  return { integrationId: String(integrationId), lab };
}

async function seedIssuedDocument(lab: BillingLab) {
  const [doc] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        customerId: lab.customerId,
        documentNumber: "FAT-0001",
        status: "ISSUED",
        issueDate: new Date("2026-12-10T00:00:00.000Z"),
        dueDate: new Date("2027-01-09T00:00:00.000Z"),
        currency: "BRL",
        subtotalCents: 30_000,
        discountCents: 0,
        totalCents: 30_000,
        createdBy: lab.userId,
        updatedBy: lab.userId,
      })
      .returning({ id: billingDocument.id }),
  );
  if (!doc) throw new Error("seedIssuedDocument: insert failed");
  for (const installmentNumber of [1, 2]) {
    await withStatusRepair((tx) =>
      tx.insert(receivableInstallment).values({
        organizationId: organizationOf("billing_document", doc.id),
        documentId: doc.id,
        installmentNumber,
        status: "OPEN",
        dueDate: new Date(`2027-0${installmentNumber}-09T00:00:00.000Z`),
        amountCents: 15_000,
        currency: "BRL",
      }),
    );
  }
  return doc.id;
}

describe("Omie integration — real DB", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("REQ-OMIE-001: an accepted pair connects, sealed, with only the last four shown", async () => {
    const lab = await seedBillingLab("org-a");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const calls = stubOmie({ ListarEmpresas: companies });

    const res = await connect({
      appKey: ` ${CREDENTIALS.appKey} `,
      appSecret: CREDENTIALS.appSecret,
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(CREDENTIALS.appSecret);
    const body = JSON.parse(text);
    expect(body.companyName).toBe("Laboratório Alfa LTDA");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: "https://app.omie.com.br/api/v1/geral/empresas/",
      call: "ListarEmpresas",
    });

    const [integration] = await db
      .select()
      .from(organizationIntegration)
      .where(eq(organizationIntegration.id, body.integrationId));
    expect(integration).toMatchObject({
      organizationId: lab.orgId,
      provider: "omie",
      type: "financial_erp",
      status: "ACTIVE",
      lastValidationError: null,
    });
    const [connection] = await db
      .select()
      .from(integrationConnection)
      .where(eq(integrationConnection.integrationId, body.integrationId));
    if (!connection) throw new Error("expected a connection");
    expect(connection.encryptedSecret).not.toContain(CREDENTIALS.appSecret);
    expect(
      JSON.parse(
        decryptPassword(
          connection.encryptedSecret,
          connection.secretIv,
          MASTER_KEY,
        ),
      ),
    ).toEqual(CREDENTIALS);
    expect(normalizeOmieConnectionConfig(connection.config)).toMatchObject({
      appKeyLast4: "8901",
      connectedCompanyName: "Laboratório Alfa LTDA",
    });

    const events = await db
      .select({ action: organizationEventLog.action })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, lab.orgId));
    expect(events.map((event) => event.action)).toContain(
      "integration.omie.connected",
    );

    // The list shows it with the Omie config.
    const list = await integrationsRouter.request("/", {}, ENV);
    expect(list.status).toBe(200);
    const listed = (await list.json()).data;
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      provider: "omie",
      connection: { config: { provider: "omie", appKeyLast4: "8901" } },
    });
    expect(
      listed[0].overview.targets.map((t: { target: string }) => t.target),
    ).toEqual(["customer", "catalog_item", "billing_document"]);
  });

  it("REQ-OMIE-002: a pair Omie refuses is not stored", async () => {
    const lab = await seedBillingLab("org-a");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    stubOmie({
      ListarEmpresas: () =>
        Response.json(
          {
            faultstring:
              "ERROR: A chave de acesso não está preenchida ou não é válida.",
            faultcode: "SOAP-ENV:Client-101",
          },
          { status: 500 },
        ),
    });

    const res = await connect();

    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      code: "omie_credentials_rejected",
    });
    expect(await db.select().from(organizationIntegration)).toHaveLength(0);
    expect(await db.select().from(integrationConnection)).toHaveLength(0);
  });

  it("REQ-OMIE-003: a member can neither connect nor configure", async () => {
    const lab = await seedBillingLab("org-a", "member");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const calls = stubOmie({ ListarEmpresas: companies });

    expect((await connect()).status).toBe(403);
    expect(calls).toHaveLength(0);
    expect(await db.select().from(organizationIntegration)).toHaveLength(0);
  });

  it("REQ-OMIE-004: Omie is never active next to another financial ERP", async () => {
    const lab = await seedBillingLab("org-a");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await withStatusRepair((tx) =>
      tx.insert(organizationIntegration).values({
        id: "caz-org-a",
        organizationId: lab.orgId,
        type: "financial_erp",
        provider: "conta_azul",
        name: "Conta Azul",
        status: "ACTIVE",
        createdBy: lab.userId,
      }),
    );
    await db.insert(integrationConnection).values({
      id: "conn-caz-org-a",
      integrationId: "caz-org-a",
      organizationId: lab.orgId,
      credentialType: "oauth2",
      config: normalizeContaAzulConnectionConfig({}),
      encryptedSecret: "dummy-encrypted",
      secretIv: "dummy-iv",
      createdBy: lab.userId,
    });
    const calls = stubOmie({ ListarEmpresas: companies });

    const refused = await connect();
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      code: "integration_erp_already_active",
    });
    expect(calls).toHaveLength(0);

    // With Conta Azul disabled, Omie connects; enabling Conta Azul again is refused.
    await withStatusRepair((tx) =>
      tx
        .update(organizationIntegration)
        .set({ status: "DISABLED" })
        .where(eq(organizationIntegration.id, "caz-org-a")),
    );
    expect((await connect()).status).toBe(200);
    const toggle = await integrationsRouter.request(
      "/caz-org-a/toggle",
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ enabled: true }),
      },
      ENV,
    );
    expect(toggle.status).toBe(409);
    expect(await toggle.json()).toMatchObject({
      code: "integration_erp_already_active",
    });

    // Nor can a generic connector be created, or Conta Azul's OAuth started.
    const created = await integrationsRouter.request(
      "/",
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          name: "Outro ERP",
          baseUrl: "https://erp.example.com",
          authToken: "a-valid-auth-token",
        }),
      },
      ENV,
    );
    expect(created.status).toBe(409);
    const oauth = await integrationsRouter.request(
      "/conta-azul/oauth/start",
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({}) },
      ENV,
    );
    expect(oauth.status).toBe(409);
    expect(
      await db
        .select({ id: organizationIntegration.id })
        .from(organizationIntegration)
        .where(eq(organizationIntegration.provider, "generic_http")),
    ).toHaveLength(0);
  });

  it("REQ-OMIE-005: another laboratory cannot touch this Omie", async () => {
    const labA = await seedBillingLab("org-a");
    const labB = await seedBillingLab("org-b");
    loginAs({ userId: labA.userId, organizationId: labA.orgId });
    const { integrationId } = await connectedOmie(labA);

    loginAs({ userId: labB.userId, organizationId: labB.orgId });
    const res = await omieIntegrationsRouter.request(
      `/${integrationId}/omie/config`,
      {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ defaultCategoryCode: "9.99" }),
      },
      ENV,
    );
    expect(res.status).toBe(404);
    const disconnect = await omieIntegrationsRouter.request(
      `/${integrationId}/omie/disconnect`,
      { method: "POST" },
      ENV,
    );
    expect(disconnect.status).toBe(404);
    const [row] = await db
      .select({ status: organizationIntegration.status })
      .from(organizationIntegration)
      .where(eq(organizationIntegration.id, integrationId));
    expect(row?.status).toBe("ACTIVE");
  });

  it("REQ-OMIE-006 + REQ-OMIE-007: billing goes out as receivables and payments come back", async () => {
    const lab = await seedBillingLab("org-a");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const { integrationId } = await connectedOmie(lab, {
      defaultCategoryCode: "1.01.02",
    });
    const documentId = await seedIssuedDocument(lab);

    let nextReceivable = 9000;
    const pushCalls = stubOmie({
      UpsertCliente: (param) =>
        Response.json({
          codigo_cliente_omie: 555,
          codigo_cliente_integracao: param.codigo_cliente_integracao,
          codigo_status: "0",
        }),
      UpsertContaReceber: () =>
        Response.json({
          codigo_lancamento_omie: ++nextReceivable,
          codigo_status: "0",
        }),
    });

    await exportBillingDocumentToPrimaryIntegration({
      documentId,
      organizationId: lab.orgId,
      env: ENV,
    });

    expect(pushCalls.map((call) => call.call)).toEqual([
      "UpsertCliente",
      "UpsertContaReceber",
      "UpsertContaReceber",
    ]);
    expect(pushCalls[0]?.param).toMatchObject({
      codigo_cliente_integracao: `cf-customer-${lab.customerId}`,
      cnpj_cpf: "12345678000190",
    });
    expect(pushCalls[1]?.param).toMatchObject({
      codigo_lancamento_integracao: `cf-bd-${documentId}-1`,
      codigo_cliente_fornecedor_integracao: `cf-customer-${lab.customerId}`,
      codigo_categoria: "1.01.02",
      valor_documento: 150,
      data_vencimento: "09/01/2027",
      numero_parcela: "001/002",
    });
    const [exported] = await db
      .select({ exportStatus: billingDocument.exportStatus })
      .from(billingDocument)
      .where(eq(billingDocument.id, documentId));
    expect(exported?.exportStatus).toBe("EXPORTED");
    const links = await db
      .select()
      .from(integrationObjectLink)
      .where(eq(integrationObjectLink.integrationId, integrationId));
    expect(
      links.map((link) => [link.target, link.remoteEntityId]).sort(),
    ).toEqual(
      [
        ["billing_document", "9001"],
        ["customer", "555"],
        ["receivable_installment", "9001"],
        ["receivable_installment", "9002"],
      ].sort(),
    );
    vi.restoreAllMocks();

    // Omie: both installments received.
    const receivable = (installment: number, id: number) => ({
      codigo_lancamento_omie: id,
      codigo_lancamento_integracao: `cf-bd-${documentId}-${installment}`,
      status_titulo: "RECEBIDO",
      valor_documento: 150,
      data_vencimento: `09/0${installment}/2027`,
      codigo_tipo_documento: "PIX",
      info: { dAlt: "12/01/2027", hAlt: "10:00:00" },
    });
    const pollCalls = stubOmie({
      ListarContasReceber: () =>
        Response.json({
          pagina: 1,
          total_de_paginas: 1,
          registros: 3,
          total_de_registros: 3,
          conta_receber_cadastro: [
            receivable(1, 9001),
            receivable(2, 9002),
            // Not ours: ignored.
            { codigo_lancamento_omie: 1, codigo_lancamento_integracao: "X-1" },
          ],
        }),
      ConsultarContaReceber: () => Response.json({ codigo_lancamento_omie: 1 }),
    });

    const now = new Date("2027-01-12T15:00:00.000Z");
    const first = await pollOmieReceivables({
      integrationId,
      organizationId: lab.orgId,
      env: ENV,
      now,
    });
    expect(first).toMatchObject({ processedCount: 3, updatedCount: 2 });
    expect(pollCalls[0]?.param).toMatchObject({
      filtrar_apenas_alteracao: "S",
      filtrar_por_data_ate: "12/01/2027",
    });

    const second = await pollOmieReceivables({
      integrationId,
      organizationId: lab.orgId,
      env: ENV,
      now,
    });
    expect(second.updatedCount).toBe(2);

    const installments = await db
      .select({
        status: receivableInstallment.status,
        paymentMethod: receivableInstallment.paymentMethod,
      })
      .from(receivableInstallment)
      .where(eq(receivableInstallment.documentId, documentId));
    expect(installments).toEqual([
      { status: "PAID", paymentMethod: "PIX" },
      { status: "PAID", paymentMethod: "PIX" },
    ]);
    const [doc] = await db
      .select({ status: billingDocument.status })
      .from(billingDocument)
      .where(eq(billingDocument.id, documentId));
    expect(doc?.status).toBe("PAID");
    const receipts = await db
      .select({
        reference: paymentReceipt.reference,
        amountCents: paymentReceipt.amountCents,
      })
      .from(paymentReceipt)
      .where(eq(paymentReceipt.organizationId, lab.orgId));
    expect(receipts.map((row) => row.reference).sort()).toEqual([
      "omie:9001",
      "omie:9002",
    ]);
    expect(receipts.every((row) => row.amountCents === 15_000)).toBe(true);
  });

  it("REQ-OMIE-008: config is saved; disconnect wipes the links and disables", async () => {
    const lab = await seedBillingLab("org-a");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const { integrationId } = await connectedOmie(lab);

    const saved = await omieIntegrationsRouter.request(
      `/${integrationId}/omie/config`,
      {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          defaultCategoryCode: "1.01.03",
          defaultAccountId: "4242",
          billingMode: "service_order",
          serviceOrderStage: "50",
          enabledTargets: { services: false },
        }),
      },
      ENV,
    );
    expect(saved.status).toBe(200);
    const [connection] = await db
      .select({ config: integrationConnection.config })
      .from(integrationConnection)
      .where(eq(integrationConnection.integrationId, integrationId));
    expect(normalizeOmieConnectionConfig(connection?.config)).toMatchObject({
      defaultCategoryCode: "1.01.03",
      defaultAccountId: "4242",
      billingMode: "service_order",
      serviceOrderStage: "50",
      enabledTargets: {
        customers: true,
        services: false,
        billingDocuments: true,
        paymentStatusPolling: true,
      },
    });

    await db.insert(integrationObjectLink).values({
      id: "link-1",
      integrationId,
      organizationId: lab.orgId,
      target: "customer",
      localEntityId: `customer:${lab.customerId}`,
      remoteEntityId: "555",
    });
    const disconnected = await omieIntegrationsRouter.request(
      `/${integrationId}/omie/disconnect`,
      { method: "POST" },
      ENV,
    );
    expect(disconnected.status).toBe(200);
    expect(
      await db
        .select()
        .from(integrationObjectLink)
        .where(eq(integrationObjectLink.integrationId, integrationId)),
    ).toHaveLength(0);
    const [row] = await db
      .select({ status: organizationIntegration.status })
      .from(organizationIntegration)
      .where(
        and(
          eq(organizationIntegration.id, integrationId),
          eq(organizationIntegration.organizationId, lab.orgId),
        ),
      );
    expect(row?.status).toBe("DISABLED");
  });
});

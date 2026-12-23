import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  integrationConnection,
  integrationEventLog,
  organizationIntegration,
  organizationUnit,
  receivableInstallment,
  service,
} from "@calibra-facil/db/schema";
import {
  normalizeContaAzulConnectionConfig,
  normalizeOmieConnectionConfig,
} from "@calibra-facil/shared";

import { omieIntegrationsRouter } from "./integrations-omie";
import { integrationsRouter } from "./integrations";
import { exportBillingDocumentToPrimaryIntegration } from "../finance";
import { pollOmieReceivables } from "../integrations/omie-billing-poll";
import { loadTargetPayloads } from "../integrations/payload-targets";
import { loadErpIssuingNotes } from "../nfse/erp-issuing";
import { orgDb } from "../../../lib/org-db";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { organizationOf } from "../../../../test/integration/organization-of";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import { setUnitCnpj } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };
const MASTER_KEY = Buffer.alloc(32, 9).toString("base64");
const ENV = { INTEGRATIONS_MASTER_KEY: MASTER_KEY };
const CREDENTIALS = { appKey: "3812345678901", appSecret: "c0ffee5ecret9f3a" };
const ACCOUNT_CNPJ = "11222333000181";
const OTHER_CNPJ = "44555666000105";

type OmieCall = { call: string; param: Record<string, unknown> };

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
    calls.push({ call: body.call, param });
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

type TwoUnitLab = BillingLab & { otherUnitId: number };

async function seedTwoUnitLab(orgId = "org-a"): Promise<TwoUnitLab> {
  const lab = await seedBillingLab(orgId);
  await db
    .update(organizationUnit)
    .set({ legalName: "Laboratório Alfa LTDA" })
    .where(eq(organizationUnit.id, lab.unitId));
  await setUnitCnpj(lab.orgId, lab.unitId, ACCOUNT_CNPJ);
  const [other] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: lab.orgId,
        name: "Filial Sul",
        slug: "filial-sul",
        status: "ACTIVE",
        isDefault: false,
        legalName: "Alfa Sul LTDA",
        createdBy: lab.userId,
      })
      .returning({ id: organizationUnit.id }),
  );
  if (!other) throw new Error("seedTwoUnitLab: unit insert failed");
  await setUnitCnpj(lab.orgId, other.id, OTHER_CNPJ);
  return { ...lab, otherUnitId: other.id };
}

async function connectOmie(unitId: number | null) {
  stubOmie({ ListarEmpresas: companies });
  const res = await omieIntegrationsRouter.request(
    "/omie/connect",
    {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ ...CREDENTIALS, unitId }),
    },
    ENV,
  );
  vi.restoreAllMocks();
  return res;
}

async function seedIssuedDocument(
  lab: BillingLab,
  unitId: number,
  documentNumber: string,
) {
  const [doc] = await withStatusRepair((tx) =>
    tx
      .insert(billingDocument)
      .values({
        organizationId: lab.orgId,
        unitId,
        customerId: lab.customerId,
        documentNumber,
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
  await withStatusRepair((tx) =>
    tx.insert(receivableInstallment).values({
      organizationId: organizationOf("billing_document", doc.id),
      documentId: doc.id,
      installmentNumber: 1,
      status: "OPEN",
      dueDate: new Date("2027-01-09T00:00:00.000Z"),
      amountCents: 30_000,
      currency: "BRL",
    }),
  );
  return doc.id;
}

async function seedLegacyContaAzul(lab: BillingLab, exportMode: string) {
  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: `caz-${lab.orgId}`,
      organizationId: lab.orgId,
      type: "financial_erp",
      provider: "conta_azul",
      name: "Conta Azul",
      status: "ACTIVE",
      createdBy: lab.userId,
    }),
  );
  await db.insert(integrationConnection).values({
    id: `conn-caz-${lab.orgId}`,
    integrationId: `caz-${lab.orgId}`,
    organizationId: lab.orgId,
    credentialType: "oauth2",
    config: normalizeContaAzulConnectionConfig({ exportMode }),
    encryptedSecret: "dummy-encrypted",
    secretIv: "dummy-iv",
    createdBy: lab.userId,
  });
}

async function listIntegrations() {
  const res = await integrationsRouter.request("/", {}, ENV);
  expect(res.status).toBe(200);
  return res.json();
}

describe(
  "ERP integrations scoped to a unit — real DB",
  { timeout: 180_000 },
  () => {
    beforeEach(async () => {
      await truncateAll();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("REQ-UNIT-ERP-001: an integration created before units mattered serves every unit", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      await seedLegacyContaAzul(lab, "receivable_event");

      const [row] = await db
        .select({ unitId: organizationIntegration.unitId })
        .from(organizationIntegration)
        .where(eq(organizationIntegration.id, `caz-${lab.orgId}`));
      expect(row?.unitId).toBeNull();

      const body = await listIntegrations();
      expect(body.data[0]).toMatchObject({ unitId: null, unitName: null });
      expect(
        body.units.map((unit: { unitName: string; scope: string }) => [
          unit.unitName,
          unit.scope,
        ]),
      ).toEqual([
        ["Filial Sul", "all_units"],
        ["Matriz", "all_units"],
      ]);
    });

    it("REQ-UNIT-ERP-002: a billing document goes only to the ERP of its own unit", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const connected = await connectOmie(lab.unitId);
      expect(connected.status).toBe(200);
      const { integrationId } = await connected.json();
      const [integration] = await db
        .select({ unitId: organizationIntegration.unitId })
        .from(organizationIntegration)
        .where(eq(organizationIntegration.id, integrationId));
      expect(integration?.unitId).toBe(lab.unitId);
      const [connection] = await db
        .select({ config: integrationConnection.config })
        .from(integrationConnection)
        .where(eq(integrationConnection.integrationId, integrationId));
      await db
        .update(integrationConnection)
        .set({
          config: normalizeOmieConnectionConfig({
            ...connection?.config,
            defaultCategoryCode: "1.01.02",
          }),
        })
        .where(eq(integrationConnection.integrationId, integrationId));

      const otherDocument = await seedIssuedDocument(
        lab,
        lab.otherUnitId,
        "FAT-SUL-1",
      );
      const calls = stubOmie({});
      await expect(
        exportBillingDocumentToPrimaryIntegration({
          documentId: otherDocument,
          organizationId: lab.orgId,
          env: ENV,
        }),
      ).rejects.toThrow("Nenhuma integração ERP ativa encontrada");
      expect(calls).toHaveLength(0);
      const [untouched] = await db
        .select({ exportStatus: billingDocument.exportStatus })
        .from(billingDocument)
        .where(eq(billingDocument.id, otherDocument));
      expect(untouched?.exportStatus).toBe("NOT_EXPORTED");
      vi.restoreAllMocks();

      const ownDocument = await seedIssuedDocument(lab, lab.unitId, "FAT-1");
      const pushed = stubOmie({
        UpsertCliente: (param) =>
          Response.json({
            codigo_cliente_omie: 555,
            codigo_cliente_integracao: param.codigo_cliente_integracao,
            codigo_status: "0",
          }),
        UpsertContaReceber: () =>
          Response.json({ codigo_lancamento_omie: 9001, codigo_status: "0" }),
      });
      await exportBillingDocumentToPrimaryIntegration({
        documentId: ownDocument,
        organizationId: lab.orgId,
        env: ENV,
      });
      expect(pushed.map((call) => call.call)).toEqual([
        "UpsertCliente",
        "UpsertContaReceber",
      ]);
      expect(pushed[1]?.param).toMatchObject({
        codigo_lancamento_integracao: `cf-bd-${ownDocument}-1`,
      });
    });

    it("REQ-UNIT-ERP-003: a sync run of a unit's integration loads only that unit's records", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const own = await seedIssuedDocument(lab, lab.unitId, "FAT-1");
      const other = await seedIssuedDocument(lab, lab.otherUnitId, "FAT-SUL-1");
      await db.insert(service).values({
        organizationId: lab.orgId,
        unitId: lab.otherUnitId,
        name: "Calibracao Sul",
        price: 10_000,
      });

      const load = (
        target: "billing_document" | "catalog_item" | "customer",
        unitId: number | null,
      ) =>
        orgDb(lab.orgId).transaction((o) =>
          loadTargetPayloads(lab.orgId, target, 50, o, unitId),
        );
      const ids = (payloads: Array<{ externalId: string }>) =>
        payloads.map((payload) => payload.externalId).toSorted();

      expect(ids(await load("billing_document", lab.unitId))).toEqual([
        `billing_document:${own}`,
      ]);
      expect(ids(await load("billing_document", lab.otherUnitId))).toEqual([
        `billing_document:${other}`,
      ]);
      expect(ids(await load("billing_document", null))).toEqual(
        [`billing_document:${own}`, `billing_document:${other}`].toSorted(),
      );
      expect(
        (await load("catalog_item", lab.unitId)).map((p) => p.externalId),
      ).toEqual([`service:${lab.serviceId}`]);
      expect(await load("catalog_item", null)).toHaveLength(2);

      const [thirdUnit] = await withStatusRepair((tx) =>
        tx
          .insert(organizationUnit)
          .values({
            organizationId: lab.orgId,
            name: "Filial Norte",
            slug: "filial-norte",
            status: "ACTIVE",
            createdBy: lab.userId,
          })
          .returning({ id: organizationUnit.id }),
      );
      if (!thirdUnit) throw new Error("unit insert failed");
      expect(await load("customer", thirdUnit.id)).toEqual([]);
      expect(ids(await load("customer", lab.otherUnitId))).toEqual([
        `customer:${lab.customerId}`,
      ]);
    });

    it("REQ-UNIT-ERP-004: one active financial ERP per unit; all units overlaps every unit", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      expect((await connectOmie(lab.unitId)).status).toBe(200);

      const overlap = await connectOmie(null);
      expect(overlap.status).toBe(409);
      const refused = await overlap.json();
      expect(refused).toMatchObject({ code: "integration_erp_already_active" });
      expect(refused.error).toContain("Matriz");

      const generic = await integrationsRouter.request(
        "/",
        {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            name: "Middleware Matriz",
            baseUrl: "https://erp.example.com",
            authToken: "a-valid-auth-token",
            unitId: lab.unitId,
          }),
        },
        ENV,
      );
      expect(generic.status).toBe(409);

      const second = await connectOmie(lab.otherUnitId);
      expect(second.status).toBe(200);
      const rows = await db
        .select({
          unitId: organizationIntegration.unitId,
          status: organizationIntegration.status,
        })
        .from(organizationIntegration)
        .where(eq(organizationIntegration.organizationId, lab.orgId));
      expect(rows.map((row) => row.unitId).toSorted()).toEqual(
        [lab.unitId, lab.otherUnitId].toSorted(),
      );

      const { integrationId: secondId } = await second.json();
      const widen = await integrationsRouter.request(
        `/${secondId}/unit`,
        {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ unitId: null }),
        },
        ENV,
      );
      expect(widen.status).toBe(409);

      const foreignUnit = await integrationsRouter.request(
        `/${secondId}/unit`,
        {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ unitId: 999_999 }),
        },
        ENV,
      );
      expect(foreignUnit.status).toBe(400);
      expect(await foreignUnit.json()).toMatchObject({
        code: "integration_unit_invalid",
      });

      await expect(
        withStatusRepair((tx) =>
          tx.insert(organizationIntegration).values({
            id: "raw-duplicate",
            organizationId: lab.orgId,
            unitId: lab.unitId,
            type: "financial_erp",
            provider: "generic_http",
            name: "Duplicado",
            status: "ACTIVE",
            createdBy: lab.userId,
          }),
        ),
      ).rejects.toThrow();
    });

    it("REQ-UNIT-ERP-005: moving an integration to another unit re-routes its documents", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      await seedLegacyContaAzul(lab, "receivable_event");

      const moved = await integrationsRouter.request(
        `/caz-${lab.orgId}/unit`,
        {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ unitId: lab.otherUnitId }),
        },
        ENV,
      );
      expect(moved.status).toBe(200);
      const body = await moved.json();
      expect(body.data[0]).toMatchObject({
        unitId: lab.otherUnitId,
        unitName: "Filial Sul",
      });
      const coverage = new Map(
        body.units.map(
          (unit: { unitId: number; integrationId: string | null }) => [
            unit.unitId,
            unit.integrationId,
          ],
        ),
      );
      expect(coverage.get(lab.unitId)).toBeNull();
      expect(coverage.get(lab.otherUnitId)).toBe(`caz-${lab.orgId}`);

      const events = await db
        .select({ event: integrationEventLog.event })
        .from(integrationEventLog)
        .where(eq(integrationEventLog.integrationId, `caz-${lab.orgId}`));
      expect(events.map((event) => event.event)).toContain(
        "integration.unit_changed",
      );
    });

    it("REQ-UNIT-ERP-006: the NFS-e is blocked only on the units whose ERP issues the notes", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const connected = await connectOmie(lab.unitId);
      const { integrationId } = await connected.json();
      await db
        .update(integrationConnection)
        .set({
          config: normalizeOmieConnectionConfig({
            connectedCompanyCnpj: ACCOUNT_CNPJ,
            billingMode: "service_order",
          }),
        })
        .where(eq(integrationConnection.integrationId, integrationId));

      const [own, other] = await orgDb(lab.orgId).transaction(async (o) => [
        await loadErpIssuingNotes(o, lab.orgId, lab.unitId),
        await loadErpIssuingNotes(o, lab.orgId, lab.otherUnitId),
      ]);
      expect(own).toMatchObject({
        provider: "omie",
        scope: "unit",
        unitId: lab.unitId,
        unitName: "Matriz",
        integrationId,
      });
      expect(other).toBeNull();

      const body = await listIntegrations();
      const flags = new Map(
        body.units.map((unit: { unitId: number; nfseIssuedByErp: boolean }) => [
          unit.unitId,
          unit.nfseIssuedByErp,
        ]),
      );
      expect(flags.get(lab.unitId)).toBe(true);
      expect(flags.get(lab.otherUnitId)).toBe(false);
    });

    it("REQ-UNIT-ERP-007: an Omie account of another CNPJ is flagged, not blocked", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });

      const wide = await connectOmie(null);
      expect(wide.status).toBe(200);
      const { integrationId } = await wide.json();
      const body = await listIntegrations();
      expect(body.data[0].companyCheck).toMatchObject({
        status: "mismatch",
        accountCnpj: ACCOUNT_CNPJ,
      });
      expect(
        body.data[0].companyCheck.units.map(
          (unit: { unitName: string; matches: boolean | null }) => [
            unit.unitName,
            unit.matches,
          ],
        ),
      ).toEqual([
        ["Filial Sul", false],
        ["Matriz", true],
      ]);
      const warnings = await db
        .select({ content: integrationEventLog.content })
        .from(integrationEventLog)
        .where(
          and(
            eq(integrationEventLog.integrationId, integrationId),
            eq(integrationEventLog.event, "integration.company_mismatch"),
          ),
        );
      expect(warnings).toHaveLength(1);
      expect(warnings[0]?.content).toMatchObject({
        key: "company_mismatch",
        provider: "omie",
        units: [expect.objectContaining({ name: "Filial Sul" })],
      });

      const narrowed = await integrationsRouter.request(
        `/${integrationId}/unit`,
        {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ unitId: lab.unitId }),
        },
        ENV,
      );
      expect(narrowed.status).toBe(200);
      expect((await narrowed.json()).data[0].companyCheck.status).toBe("match");
    });

    it("REQ-UNIT-ERP-008: a payment polled by a unit's integration never lands on another unit's document", async () => {
      const lab = await seedTwoUnitLab();
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const connected = await connectOmie(lab.unitId);
      const { integrationId } = await connected.json();
      const otherDocument = await seedIssuedDocument(
        lab,
        lab.otherUnitId,
        "FAT-SUL-1",
      );

      stubOmie({
        ListarContasReceber: () =>
          Response.json({
            pagina: 1,
            total_de_paginas: 1,
            registros: 1,
            total_de_registros: 1,
            conta_receber_cadastro: [
              {
                codigo_lancamento_omie: 7001,
                codigo_lancamento_integracao: `cf-bd-${otherDocument}-1`,
                status_titulo: "RECEBIDO",
                valor_documento: 300,
                data_vencimento: "09/01/2027",
                codigo_tipo_documento: "PIX",
                info: { dAlt: "12/01/2027", hAlt: "10:00:00" },
              },
            ],
          }),
      });
      const result = await pollOmieReceivables({
        integrationId,
        organizationId: lab.orgId,
        env: ENV,
        now: new Date("2027-01-12T15:00:00.000Z"),
      });
      expect(result.updatedCount).toBe(0);
      const [installment] = await db
        .select({ status: receivableInstallment.status })
        .from(receivableInstallment)
        .where(eq(receivableInstallment.documentId, otherDocument));
      expect(installment?.status).toBe("OPEN");
    });
  },
);

import { beforeEach, describe, expect, it } from "vitest";
import { integrationsRouter } from "./integrations";
import { decryptIntegrationSecret } from "../integrations";
import { db } from "@calibra-facil/db";
import {
  organizationIntegration,
  integrationConnection,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { normalizeGenericFinancialErpConfig } from "@calibra-facil/shared";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

const TEST_ENV = {
  INTEGRATIONS_MASTER_KEY: Buffer.alloc(32).toString("base64"),
};

function buildTestConfig() {
  return normalizeGenericFinancialErpConfig({
    baseUrl: "https://erp.example.com",
  });
}

async function seedIntegration(params: {
  organizationId: string;
  createdBy: string;
  name?: string;
}): Promise<string> {
  const integrationId = `int-${params.organizationId}-${Date.now()}`;
  const connectionId = `conn-${integrationId}`;

  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: integrationId,
      organizationId: params.organizationId,
      type: "financial_erp",
      provider: "generic_http",
      name: params.name ?? "Test ERP",
      status: "ACTIVE",
      createdBy: params.createdBy,
      updatedBy: params.createdBy,
    }),
  );

  await db.insert(integrationConnection).values({
    id: connectionId,
    integrationId,
    organizationId: params.organizationId,
    credentialType: "bearer",
    config: buildTestConfig(),
    encryptedSecret: "dummy-encrypted",
    secretIv: "dummy-iv",
    createdBy: params.createdBy,
    updatedBy: params.createdBy,
  });

  return integrationId;
}

describe("integrationsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-INTG-001: GET / returns only the authenticated org's integrations (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedIntegration({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      name: "ERP Alpha",
    });
    await seedIntegration({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      name: "ERP Beta",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await integrationsRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    const names = body.data.map((i: { name: string }) => i.name);
    expect(names).toContain("ERP Alpha");
    expect(names).not.toContain("ERP Beta");
    expect(body.data).toHaveLength(1);
  });

  it("REQ-INTG-002: GET /:id/events for another org's integration returns 404 — no cross-tenant read", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bIntegrationId = await seedIntegration({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      name: "Secret ERP B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await integrationsRouter.request(`/${bIntegrationId}/events`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("encryptedSecret");
    expect(body).not.toHaveProperty("secretIv");
    expect(body).not.toHaveProperty("name");
  });

  it("REQ-INTG-003: POST / as role=member -> 403 (RBAC: integration create denied for member)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await integrationsRouter.request(
      "/",
      {
        method: "POST",
        headers: { ...JSON_HEADERS },
        body: JSON.stringify({
          name: "Should Not Create",
          baseUrl: "https://erp.example.com",
          authToken: "should-not-reach-handler",
        }),
      },
      TEST_ENV,
    );

    expect(res.status).toBe(403);
  });

  it("REQ-INTG-005: POST / as admin -> 201, integration persisted in org scope", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await integrationsRouter.request(
      "/",
      {
        method: "POST",
        headers: { ...JSON_HEADERS },
        body: JSON.stringify({
          name: "My ERP",
          baseUrl: "https://erp.example.com",
          authToken: "a-valid-auth-token-here",
        }),
      },
      TEST_ENV,
    );

    expect(res.status).toBe(201);
    const body = await res.json();

    const created = body.data.find(
      (i: { name: string }) => i.name === "My ERP",
    );
    expect(created).toBeDefined();
    expect(created.provider).toBe("generic_http");

    const rows = await db
      .select()
      .from(organizationIntegration)
      .where(eq(organizationIntegration.organizationId, org.orgId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("My ERP");
    expect(rows[0]?.organizationId).toBe(org.orgId);

    const connRows = await db
      .select({
        encryptedSecret: integrationConnection.encryptedSecret,
        secretIv: integrationConnection.secretIv,
      })
      .from(integrationConnection)
      .where(eq(integrationConnection.organizationId, org.orgId));
    expect(connRows).toHaveLength(1);
    const { encryptedSecret, secretIv } = connRows[0] ?? {};
    if (!encryptedSecret || !secretIv) {
      throw new Error("expected an encrypted secret to be persisted");
    }
    expect(encryptedSecret).not.toBe("a-valid-auth-token-here");
    expect(decryptIntegrationSecret(encryptedSecret, secretIv, TEST_ENV)).toBe(
      "a-valid-auth-token-here",
    );
  });

  it("REQ-INTG-006: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await integrationsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });
});

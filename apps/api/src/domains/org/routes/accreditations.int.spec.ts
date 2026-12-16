import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  laboratoryAccreditation,
  organization,
  organizationComplianceAuditLog,
} from "@calibra-facil/db/schema";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { inSequence } from "../../../../test/integration/in-sequence";
import {
  NO_LAB_ACCREDITATION,
  readPrimaryAccreditation,
} from "@calibra-facil/db/primary-accreditation";
import { accreditationsRouter } from "./accreditations";
import { organizationProfileRouter } from "./organization-profile";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function send(method: string, path: string, body?: unknown) {
  return accreditationsRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function patchProfile(body: unknown) {
  return organizationProfileRouter.request("/profile", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

async function labRow(orgId: string) {
  const [row] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, orgId));
  if (!row) throw new Error(`organization ${orgId} vanished`);
  return row;
}

async function rowsOf(orgId: string) {
  return db
    .select()
    .from(laboratoryAccreditation)
    .where(eq(laboratoryAccreditation.organizationId, orgId));
}

function numberOf(value: unknown): number {
  if (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number"
  ) {
    return value.id;
  }
  throw new Error("no id in the response");
}

const MASS = {
  bodyCode: "ema",
  number: "M-245",
  scopeLabel: "Masa",
  grantedAt: "2019-03-14",
  validFrom: "2025-01-01",
  validUntil: "2029-12-31",
};

const TEMPERATURE = {
  bodyCode: "ema",
  number: "T-171",
  scopeLabel: "Temperatura",
  grantedAt: "2021-08-02",
};

describe("laboratory accreditations", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("a Mexican lab keeps one row per quantity, and the first active one is the lab's primary accreditation", async () => {
    const org = await seedOrg({ orgId: "lab-mx", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const mass = await send("POST", "/accreditations", MASS);
    expect(mass.status).toBe(201);
    const massId = numberOf(await mass.json());
    const temperature = await send("POST", "/accreditations", TEMPERATURE);
    expect(temperature.status).toBe(201);
    const temperatureId = numberOf(await temperature.json());

    const list = await send("GET", "/accreditations");
    expect(list.status).toBe(200);
    const body = await list.json();
    expect(body.accreditations).toHaveLength(2);
    expect(body.accreditations[0]).toMatchObject({
      number: "M-245",
      scopeLabel: "Masa",
      grantedAt: "2019-03-14",
      validFrom: "2025-01-01",
      validUntil: "2029-12-31",
      markImageUrl: null,
      combinedMarkAuthorized: false,
    });

    expect(await readPrimaryAccreditation(db, org.orgId)).toMatchObject({
      accreditationBodyCode: "ema",
      accreditationNumber: "M-245",
      accreditationActive: true,
    });

    const reorder = await send("PUT", "/accreditations/order", {
      ids: [temperatureId, massId],
    });
    expect(reorder.status).toBe(200);
    expect(await readPrimaryAccreditation(db, org.orgId)).toMatchObject({
      accreditationNumber: "T-171",
      accreditationValidFrom: null,
    });

    expect(
      (await send("DELETE", `/accreditations/${temperatureId}`)).status,
    ).toBe(200);
    expect(await readPrimaryAccreditation(db, org.orgId)).toMatchObject({
      accreditationNumber: "M-245",
    });
    expect((await send("DELETE", `/accreditations/${massId}`)).status).toBe(
      200,
    );
    expect(await readPrimaryAccreditation(db, org.orgId)).toEqual(
      NO_LAB_ACCREDITATION,
    );

    const audit = await db
      .select({ action: organizationComplianceAuditLog.action })
      .from(organizationComplianceAuditLog)
      .where(eq(organizationComplianceAuditLog.organizationId, org.orgId));
    expect(
      audit.filter((entry) => entry.action === "accreditation.list_changed"),
    ).toHaveLength(5);
  });

  it("[HIGH RISK] an A2LA laboratory stores 7486.01 as typed, and the body is on the compliance record", async () => {
    const org = await seedOrg({ orgId: "lab-us-a2la", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await send("POST", "/accreditations", {
      bodyCode: "a2la",
      number: " 7486.01 ",
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      bodyCode: "a2la",
      number: "7486.01",
    });
    expect(await rowsOf(org.orgId)).toMatchObject([
      { bodyCode: "a2la", number: "7486.01", active: true },
    ]);
    const audit = await db
      .select({ action: organizationComplianceAuditLog.action })
      .from(organizationComplianceAuditLog)
      .where(eq(organizationComplianceAuditLog.organizationId, org.orgId));
    expect(audit.map((entry) => entry.action)).toEqual([
      "accreditation.list_changed",
    ]);
  });

  it("an unknown body, a number with markup or a window that ends before it starts is a 400 and writes nothing", async () => {
    const org = await seedOrg({ orgId: "lab-refused", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const statuses = await inSequence(
      [
        { bodyCode: "inmetro", number: "0123" },
        { bodyCode: "A2LA", number: "0123" },
        { bodyCode: "a2la", number: "<b>7486</b>" },
        { bodyCode: "a2la", number: "1".repeat(65) },
        {
          bodyCode: "cgcre",
          number: "0123",
          validFrom: "2027-01-01",
          validUntil: "2026-01-01",
        },
      ],
      async (bad) => (await send("POST", "/accreditations", bad)).status,
    );
    expect(statuses).toEqual([400, 400, 400, 400, 400]);
    expect(await rowsOf(org.orgId)).toEqual([]);
  });

  it("refuses the mark on labels for a body that forbids it", async () => {
    const org = await seedOrg({ orgId: "lab-at", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await send("POST", "/accreditations", {
      bodyCode: "aa",
      number: "0612",
      markOnLabels: true,
    });
    expect(res.status).toBe(400);
    expect(await rowsOf(org.orgId)).toHaveLength(0);
  });

  it("a member of another lab neither sees nor changes this lab's accreditations", async () => {
    const owner = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: owner.userId, organizationId: owner.orgId });
    const created = await send("POST", "/accreditations", MASS);
    const id = numberOf(await created.json());

    const other = await seedOrg({ orgId: "lab-b", role: "admin" });
    loginAs({ userId: other.userId, organizationId: other.orgId });
    expect(
      (await (await send("GET", "/accreditations")).json()).accreditations,
    ).toEqual([]);
    expect(
      (await send("PATCH", `/accreditations/${id}`, TEMPERATURE)).status,
    ).toBe(404);
    expect((await send("DELETE", `/accreditations/${id}`)).status).toBe(404);
    const [row] = await db
      .select()
      .from(laboratoryAccreditation)
      .where(
        and(
          eq(laboratoryAccreditation.id, id),
          eq(laboratoryAccreditation.organizationId, owner.orgId),
        ),
      );
    expect(row?.number).toBe("M-245");
  });

  it("the profile carries no accreditation: its old fields write nothing", async () => {
    const org = await seedOrg({ orgId: "lab-br", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patchProfile({
      accreditationBodyCode: "cgcre",
      accreditationNumber: "0123",
      accreditationActive: true,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).not.toHaveProperty("accreditationNumber");
    expect(await rowsOf(org.orgId)).toEqual([]);
  });

  it("saves the paper size, and null follows the country again", async () => {
    const org = await seedOrg({ orgId: "lab-us", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const letter = await patchProfile({ paperSize: "Letter" });
    expect(letter.status).toBe(200);
    expect(await letter.json()).toMatchObject({ paperSize: "Letter" });
    expect((await labRow(org.orgId)).paperSize).toBe("Letter");
    const reset = await patchProfile({ paperSize: null });
    expect(reset.status).toBe(200);
    expect((await labRow(org.orgId)).paperSize).toBeNull();
    expect((await patchProfile({ paperSize: "Tabloid" })).status).toBe(400);
  });
});

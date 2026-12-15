import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  customerContact,
  customerContactConsent,
  legalHold,
  organization,
  organizationEventLog,
  retentionSweepRun,
} from "@calibra-facil/db/schema";
import { processRetentionSweep } from "@calibra-facil/jobs-core/retention-sweep";

import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { asApplicationRole } from "../../../../test/integration/application-role";
import { customerContactsRouter } from "../../customers/routes/customer-contacts";
import { dataSubjectRequestsRouter } from "./data-subject-requests";
import { legalHoldsRouter } from "./legal-holds";
import { privacySettingsRouter } from "./privacy-settings";

const JSON_HEADERS = { "content-type": "application/json" } as const;

type Router = {
  request: (path: string, init: RequestInit) => Response | Promise<Response>;
};

function call(router: Router, path: string, method = "GET", body?: unknown) {
  return router.request(path, {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function json<T = Record<string, unknown>>(
  response: Response | Promise<Response>,
): Promise<T> {
  const resolved = await response;
  return resolved.json();
}

async function labIn(orgId: string, country: string) {
  const org = await seedOrg({ orgId, role: "admin" });
  await db
    .update(organization)
    .set({ country, countryConfirmed: true })
    .where(eq(organization.id, orgId));
  return org;
}

async function seedContact(orgId: string, customerId: number, name: string) {
  const response = await call(
    customerContactsRouter,
    `/${customerId}/contacts`,
    "POST",
    { name, email: `${name.toLowerCase()}@client.test`, isPrimary: true },
  );
  expect(response.status).toBe(201);
  const contact = await json<{ id: number }>(response);
  return contact.id;
}

describe("privacy and retention", { timeout: 120_000 }, () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("shows the country's defaults and refuses to shorten a legal minimum", async () => {
    const lab = await labIn("lab-de", "DE");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const settings = await json<{
      regime: string;
      retention: {
        recordClass: string;
        defaultYears: number;
        minimum: { years: number; kind: string } | null;
      }[];
    }>(call(privacySettingsRouter, "/settings"));
    expect(settings.regime).toBe("GDPR");
    expect(
      settings.retention.find((row) => row.recordClass === "billing_documents"),
    ).toMatchObject({ defaultYears: 8, minimum: { years: 8, kind: "legal" } });

    const shorter = await call(
      privacySettingsRouter,
      "/retention/billing_documents",
      "PUT",
      { years: 7, sweepEnabled: false },
    );
    expect(shorter.status).toBe(400);

    const longer = await json<{
      effectiveYears: number;
      sweepEnabled: boolean;
    }>(
      call(privacySettingsRouter, "/retention/billing_documents", "PUT", {
        years: 12,
        sweepEnabled: true,
      }),
    );
    expect(longer).toMatchObject({ effectiveYears: 12, sweepEnabled: false });

    const events = await db
      .select({ action: organizationEventLog.action })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, lab.orgId));
    expect(events.map((event) => event.action)).toContain(
      "retention.policy.update",
    );
  });

  it("a legal hold blocks erasure until it is released; erasure anonymises the contact and keeps its consent history", async () => {
    const lab = await labIn("lab-br", "BR");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Cliente Holding",
    });
    const contactId = await seedContact(lab.orgId, customerId, "Ana");
    const consent = await call(
      customerContactsRouter,
      `/${customerId}/contacts/${contactId}/marketing-consent`,
      "POST",
      {
        status: "granted",
        basis: "consent",
        source: "form",
        sourceDetail: "Site form, ana@client.test",
      },
    );
    expect(consent.status).toBe(201);
    expect(await json(consent)).toMatchObject({
      marketingStatus: "granted",
      marketingAllowed: true,
    });

    const hold = await json<{ id: number; status: string }>(
      call(legalHoldsRouter, "/legal-holds", "POST", {
        subjectKind: "customer",
        subjectId: String(customerId),
        reason: "Processo judicial em andamento",
      }),
    );
    expect(hold.status).toBe("active");

    const created = await json<{
      id: string;
      plan: { erase: unknown[]; holds: unknown[] };
    }>(
      call(dataSubjectRequestsRouter, "/requests", "POST", {
        kind: "erasure",
        subjectKind: "customer_contact",
        subjectId: String(contactId),
        channel: "email",
      }),
    );
    expect(created.plan.holds).toHaveLength(1);
    expect(created.plan.erase).toEqual([]);

    const blocked = await call(
      dataSubjectRequestsRouter,
      `/requests/${created.id}/complete`,
      "POST",
    );
    expect(blocked.status).toBe(409);

    const release = await call(
      legalHoldsRouter,
      `/legal-holds/${hold.id}/release`,
      "POST",
      { reason: "Processo encerrado" },
    );
    expect(release.status).toBe(200);
    const again = await call(
      legalHoldsRouter,
      `/legal-holds/${hold.id}/release`,
      "POST",
      { reason: "De novo" },
    );
    expect(again.status).toBe(409);

    const completed = await json<{
      status: string;
      outcome: { erased: { record: string }[]; kept: { reason: string }[] };
    }>(
      call(
        dataSubjectRequestsRouter,
        `/requests/${created.id}/complete`,
        "POST",
      ),
    );
    expect(completed.status).toBe("completed");
    expect(completed.outcome.erased.map((item) => item.record)).toContain(
      "customer_contact",
    );
    expect(completed.outcome.kept.map((item) => item.reason)).toContain(
      "audit_trail",
    );

    const [row] = await db
      .select()
      .from(customerContact)
      .where(eq(customerContact.id, contactId));
    expect(row).toMatchObject({
      name: null,
      email: null,
      marketingStatus: null,
    });
    expect(row?.anonymisedAt).not.toBeNull();
    const consents = await db
      .select()
      .from(customerContactConsent)
      .where(eq(customerContactConsent.contactId, contactId));
    expect(consents).toHaveLength(1);
    expect(consents[0]?.sourceDetail).toBeNull();

    const events = await db
      .select({
        action: organizationEventLog.action,
        details: organizationEventLog.details,
      })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, lab.orgId));
    const actions = events.map((event) => event.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "legal_hold.place",
        "legal_hold.release",
        "data_subject_request.receive",
        "data_subject_request.complete",
      ]),
    );
    expect(JSON.stringify(events)).not.toContain("ana@client.test");
  });

  it("exports a subject's data as JSON and readable HTML, and another laboratory sees none of it", async () => {
    const lab = await labIn("lab-fr", "FR");
    const other = await labIn("lab-other", "FR");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Client Export",
    });
    const contactId = await seedContact(lab.orgId, customerId, "Bruno");
    const created = await json<{
      id: string;
      dueAt: string;
      receivedAt: string;
    }>(
      call(dataSubjectRequestsRouter, "/requests", "POST", {
        kind: "access",
        subjectKind: "customer_contact",
        subjectId: String(contactId),
      }),
    );
    const days =
      (Date.parse(created.dueAt) - Date.parse(created.receivedAt)) / 86_400_000;
    expect(Math.round(days)).toBe(30);

    const exported = await json<{
      json: { contact: { email: string } };
      html: string;
    }>(call(dataSubjectRequestsRouter, `/requests/${created.id}/export`));
    expect(exported.json.contact.email).toBe("bruno@client.test");
    expect(exported.html).toContain("bruno@client.test");
    expect(exported.html).toContain('lang="fr-FR"');

    loginAs({ userId: other.userId, organizationId: other.orgId });
    expect(
      (await call(dataSubjectRequestsRouter, `/requests/${created.id}`)).status,
    ).toBe(404);
    expect(
      (
        await call(legalHoldsRouter, "/legal-holds", "POST", {
          subjectKind: "customer",
          subjectId: String(customerId),
          reason: "Tentativa de outro laboratório",
        })
      ).status,
    ).toBe(404);
    const otherRequests = await json<{ requests: unknown[] }>(
      call(dataSubjectRequestsRouter, "/requests"),
    );
    expect(otherRequests.requests).toEqual([]);
  });

  it("the report counts what is due; the weekly sweep anonymises only enabled classes and never what is held", async () => {
    const lab = await labIn("lab-pl", "PL");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const free = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Free",
    });
    const held = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Held",
    });
    const freeContact = await seedContact(lab.orgId, free, "Celina");
    const heldContact = await seedContact(lab.orgId, held, "Dawid");
    await db
      .update(customerContact)
      .set({ lastActivityAt: sql`now() - interval '8 years'` })
      .where(eq(customerContact.organizationId, lab.orgId));
    await call(legalHoldsRouter, "/legal-holds", "POST", {
      subjectKind: "customer",
      subjectId: String(held),
      reason: "Audyt w toku",
    });

    const report = await json<{
      classes: {
        recordClass: string;
        due: number;
        held: number;
        applied: boolean;
      }[];
    }>(call(privacySettingsRouter, "/retention/report", "POST"));
    expect(
      report.classes.find((row) => row.recordClass === "customer_contacts"),
    ).toMatchObject({ due: 2, held: 1, applied: false });

    await asApplicationRole(() => processRetentionSweep());
    const untouched = await db
      .select({ anonymisedAt: customerContact.anonymisedAt })
      .from(customerContact)
      .where(eq(customerContact.id, freeContact));
    expect(untouched[0]?.anonymisedAt).toBeNull();

    await call(privacySettingsRouter, "/retention/customer_contacts", "PUT", {
      years: null,
      sweepEnabled: true,
    });
    await asApplicationRole(() => processRetentionSweep());
    const rows = await db
      .select({
        id: customerContact.id,
        anonymisedAt: customerContact.anonymisedAt,
      })
      .from(customerContact)
      .where(eq(customerContact.organizationId, lab.orgId));
    expect(
      rows.find((row) => row.id === freeContact)?.anonymisedAt,
    ).not.toBeNull();
    expect(rows.find((row) => row.id === heldContact)?.anonymisedAt).toBeNull();

    const runs = await db
      .select({ mode: retentionSweepRun.mode })
      .from(retentionSweepRun)
      .where(eq(retentionSweepRun.organizationId, lab.orgId));
    expect(runs.map((run) => run.mode).toSorted()).toEqual([
      "apply",
      "apply",
      "report",
    ]);
    const holds = await db
      .select()
      .from(legalHold)
      .where(
        and(
          eq(legalHold.organizationId, lab.orgId),
          eq(legalHold.status, "active"),
        ),
      );
    expect(holds).toHaveLength(1);
  });
});

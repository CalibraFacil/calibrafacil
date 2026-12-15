import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { customerContact, organization } from "@calibra-facil/db/schema";

import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { customerContactsRouter } from "./customer-contacts";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function call(path: string, method = "GET", body?: unknown) {
  return customerContactsRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function labIn(orgId: string, country: string) {
  const org = await seedOrg({ orgId, role: "admin" });
  await db
    .update(organization)
    .set({ country, countryConfirmed: true })
    .where(eq(organization.id, orgId));
  return org;
}

describe("customer contacts", { timeout: 120_000 }, () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("keeps one primary contact, edits it and refuses an invalid e-mail", async () => {
    const lab = await labIn("lab-gb", "GB");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Acme Ltd",
    });
    const first = await (
      await call(`/${customerId}/contacts`, "POST", {
        name: "Emma",
        email: "Emma@Acme.test",
        isPrimary: true,
      })
    ).json();
    expect(first).toMatchObject({ email: "emma@acme.test", isPrimary: true });
    const second = await (
      await call(`/${customerId}/contacts`, "POST", {
        name: "Oliver",
        isPrimary: true,
      })
    ).json();
    const listed = await (await call(`/${customerId}/contacts`)).json();
    expect(
      listed.contacts.map((row: { id: number; isPrimary: boolean }) => [
        row.id,
        row.isPrimary,
      ]),
    ).toEqual([
      [second.id, true],
      [first.id, false],
    ]);

    const edited = await call(`/${customerId}/contacts/${first.id}`, "PUT", {
      name: "Emma Stone",
      email: "emma@acme.test",
      jobTitle: "Quality manager",
    });
    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({ jobTitle: "Quality manager" });

    const invalid = await call(`/${customerId}/contacts`, "POST", {
      name: "Bad",
      email: "not-an-email",
    });
    expect(invalid.status).toBe(400);
  });

  it("whether a contact may receive marketing follows the country: silence is no in Poland, yes in France", async () => {
    const pl = await labIn("lab-pl", "PL");
    loginAs({ userId: pl.userId, organizationId: pl.orgId });
    const plCustomer = await seedCustomer({
      labOrganizationId: pl.orgId,
      name: "Klient",
    });
    const silentPl = await (
      await call(`/${plCustomer}/contacts`, "POST", { name: "Jan" })
    ).json();
    expect(silentPl).toMatchObject({
      marketingAllowed: false,
      marketingReason: "no_consent",
    });

    const fr = await labIn("lab-fr", "FR");
    loginAs({ userId: fr.userId, organizationId: fr.orgId });
    const frCustomer = await seedCustomer({
      labOrganizationId: fr.orgId,
      name: "Client",
    });
    const silentFr = await (
      await call(`/${frCustomer}/contacts`, "POST", { name: "Jeanne" })
    ).json();
    expect(silentFr).toMatchObject({
      marketingAllowed: true,
      marketingReason: "not_objected",
    });
    const withdrawn = await (
      await call(
        `/${frCustomer}/contacts/${silentFr.id}/marketing-consent`,
        "POST",
        { status: "withdrawn", source: "unsubscribe_link" },
      )
    ).json();
    expect(withdrawn).toMatchObject({
      marketingStatus: "withdrawn",
      marketingAllowed: false,
    });
    const history = await (
      await call(`/${frCustomer}/contacts/${silentFr.id}/marketing-consent`)
    ).json();
    expect(history.events).toHaveLength(1);
    expect(history.events[0]).toMatchObject({
      status: "withdrawn",
      source: "unsubscribe_link",
    });
  });

  it("a contact with consent history is anonymised through a request, not deleted; another laboratory cannot reach it", async () => {
    const lab = await labIn("lab-de", "DE");
    const other = await labIn("lab-at", "AT");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Kunde GmbH",
    });
    const contact = await (
      await call(`/${customerId}/contacts`, "POST", { name: "Lena" })
    ).json();
    const granted = await call(
      `/${customerId}/contacts/${contact.id}/marketing-consent`,
      "POST",
      { status: "granted", basis: "consent", source: "form" },
    );
    expect(granted.status).toBe(201);
    const noBasis = await call(
      `/${customerId}/contacts/${contact.id}/marketing-consent`,
      "POST",
      { status: "granted", source: "form" },
    );
    expect(noBasis.status).toBe(400);

    const removed = await call(
      `/${customerId}/contacts/${contact.id}`,
      "DELETE",
    );
    expect(removed.status).toBe(409);
    expect(
      await db
        .select({ id: customerContact.id })
        .from(customerContact)
        .where(eq(customerContact.id, contact.id)),
    ).toHaveLength(1);

    loginAs({ userId: other.userId, organizationId: other.orgId });
    expect((await call(`/${customerId}/contacts`)).status).toBe(400);
    expect(
      (
        await call(`/${customerId}/contacts/${contact.id}`, "PUT", {
          name: "Hijack",
        })
      ).status,
    ).toBe(400);
  });
});

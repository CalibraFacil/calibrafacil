import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  customer,
  customerPortalAccess,
  portalInvitation,
  portalUser,
  session as labSession,
  user,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import {
  seedLab,
  seedMagicLinkToken,
  seedPortalAccess,
  seedPortalUser,
} from "../../../test/integration/identity-fixtures";
import { createApiApp } from "../../app";
import { testMethodEngine } from "../../../test/method-engine";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const PORTAL = "http://localhost:5174";
const WEB = "http://localhost:5173";
const ENV = {
  NODE_ENV: "test",
  APP_URL: WEB,
  PORTAL_APP_URL: PORTAL,
  API_URL: "http://localhost:3000",
};
const FUTURE = new Date("2099-01-01T00:00:00.000Z");

function request(
  path: string,
  init: {
    method?: string;
    cookie?: string;
    body?: unknown;
    origin?: string;
  } = {},
) {
  const app = createApiApp({ methodEngine: testMethodEngine });
  return asApplicationRole(() =>
    app.request(
      path,
      {
        method: init.method ?? "GET",
        headers: {
          origin: init.origin ?? PORTAL,
          ...(init.cookie ? { cookie: init.cookie } : {}),
          ...(init.body === undefined
            ? {}
            : { "content-type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      },
      ENV,
    ),
  );
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((cookie) => !cookie?.endsWith("="))
    .join("; ");
}

async function signInToPortal(email: string, callbackPath = "/") {
  const token = await seedMagicLinkToken(email, "portal");
  const response = await request(
    `/api/auth/portal/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(`${PORTAL}${callbackPath}`)}`,
  );
  return cookiesOf(response);
}

async function seedCustomer(lab: string, name: string) {
  const [row] = await db
    .insert(customer)
    .values({
      name,
      labOrganizationId: lab,
    })
    .returning({ id: customer.id });
  return row?.id ?? -1;
}

describe("the portal signs people in on its own identity", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedLab("lab-a");
    await seedLab("lab-b");
  });

  it("an invited address can sign up, gets an actor row it can never sign in with, and accepting the invitation gives it the access", async () => {
    const customerId = await seedCustomer("lab-a", "Cliente A");
    await db.insert(portalInvitation).values({
      id: "inv-a",
      labOrganizationId: "lab-a",
      customerId,
      email: "new.contact@client.test",
      expiresAt: FUTURE,
    });

    const cookie = await signInToPortal(
      "new.contact@client.test",
      "/accept-invite?token=inv-a",
    );
    expect(cookie).toContain("portal.session_token=");

    const [created] = await db
      .select({ id: portalUser.id })
      .from(portalUser)
      .where(eq(portalUser.email, "new.contact@client.test"));
    expect(created).toBeDefined();
    const [actor] = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, created?.id ?? ""));
    expect(actor?.email).toBe(`${created?.id}@portal-actor.invalid`);

    const invitationPage = await request("/api/portal/invitations/inv-a");
    expect(await invitationPage.json()).toMatchObject({
      status: "pending",
      targetName: "Cliente A",
      labName: "Lab lab-a",
    });

    const accepted = await request("/api/portal/invitations/inv-a/accept", {
      method: "POST",
      cookie,
    });
    expect(accepted.status).toBe(200);
    const { accessId } = await accepted.json();
    const nextCookie = [cookie, cookiesOf(accepted)].filter(Boolean).join("; ");

    const accesses = await request("/api/portal/accesses", {
      cookie: nextCookie,
    });
    expect(await accesses.json()).toEqual([
      {
        id: accessId,
        name: "Cliente A",
        kind: "unit",
        labOrganizationId: "lab-a",
        labName: "Lab lab-a",
        labLogo: null,
        labTimeZone: "America/Sao_Paulo",
        active: true,
      },
    ]);

    const [invitationRow] = await db
      .select({ status: portalInvitation.status })
      .from(portalInvitation)
      .where(eq(portalInvitation.id, "inv-a"));
    expect(invitationRow?.status).toBe("accepted");
    expect(
      (
        await request("/api/portal/invitations/inv-a/accept", {
          method: "POST",
          cookie,
        })
      ).status,
    ).toBe(404);
  });

  it("an address with no invitation and no access cannot sign up", async () => {
    const cookie = await signInToPortal("stranger@client.test");
    expect(cookie).not.toContain("portal.session_token=");
    expect(await db.select().from(portalUser)).toEqual([]);
  });

  it("the actor row of a portal user cannot open a laboratory session", async () => {
    const person = await seedPortalUser("pu-1", "person@client.test");
    const token = await seedMagicLinkToken(`${person.id}@portal-actor.invalid`);
    const response = await asApplicationRole(() =>
      createApiApp({ methodEngine: testMethodEngine }).request(
        `/api/auth/lab/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(`${WEB}/dashboard`)}`,
        { headers: { origin: WEB } },
        ENV,
      ),
    );
    expect(cookiesOf(response)).not.toContain("lab.session_token=");
    expect(
      await db.select().from(labSession).where(eq(labSession.userId, "pu-1")),
    ).toEqual([]);
  });

  it("protected portal routes need an active access, and a session switches only between its own accesses", async () => {
    const person = await seedPortalUser("pu-2", "two@client.test");
    const other = await seedPortalUser("pu-3", "three@client.test");
    const customerA = await seedCustomer("lab-a", "A");
    const customerB = await seedCustomer("lab-b", "B");
    const accessA = await seedPortalAccess({
      labOrganizationId: "lab-a",
      portalUserId: person.id,
      customerId: customerA,
    });
    const accessB = await seedPortalAccess({
      labOrganizationId: "lab-b",
      portalUserId: person.id,
      customerId: customerB,
    });
    const othersAccess = await seedPortalAccess({
      labOrganizationId: "lab-b",
      portalUserId: other.id,
      customerId: customerB,
    });

    const cookie = await signInToPortal(person.email);
    expect(
      (await (await request("/api/portal/accesses", { cookie })).json()).map(
        (entry: { id: number; active: boolean }) => [entry.id, entry.active],
      ),
    ).toEqual([
      [accessA, true],
      [accessB, false],
    ]);

    const switched = await request("/api/portal/accesses/active", {
      method: "POST",
      cookie,
      body: { accessId: accessB },
    });
    expect(switched.status).toBe(200);
    const refused = await request("/api/portal/accesses/active", {
      method: "POST",
      cookie,
      body: { accessId: othersAccess },
    });
    expect(refused.status).toBe(403);

    await db
      .update(customerPortalAccess)
      .set({ status: "revoked" })
      .where(eq(customerPortalAccess.portalUserId, person.id));
    const withoutAccess = await request("/api/portal/overview", {
      cookie: cookie
        .split("; ")
        .filter((part) => part.startsWith("portal.session_token="))
        .join("; "),
    });
    expect(withoutAccess.status).toBe(403);
    expect((await withoutAccess.json()).code).toBe("portal_access_required");
  });

  it("a portal session cookie is signed with a secret of its own", async () => {
    const person = await seedPortalUser("pu-4", "four@client.test");
    await seedPortalAccess({
      labOrganizationId: "lab-a",
      portalUserId: person.id,
      customerId: await seedCustomer("lab-a", "C"),
    });
    const cookie = await signInToPortal(person.email);
    const renamed = cookie.replaceAll("portal.", "lab.");
    const asLab = await request("/api/auth/lab/get-session", {
      cookie: renamed,
      origin: WEB,
    });
    expect(await asLab.json()).toBeNull();
  });
});

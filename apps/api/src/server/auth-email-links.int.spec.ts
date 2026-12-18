import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

const outbox = vi.hoisted(() => {
  const sent: { to: string; text: string }[] = [];
  return { sent };
});

vi.mock("@calibra-facil/email-sender", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@calibra-facil/email-sender")>();
  type Payload = { to: unknown; text?: unknown; react?: unknown };
  const linksOf = (node: unknown): string[] => {
    if (Array.isArray(node)) return node.flatMap(linksOf);
    if (typeof node !== "object" || node === null) return [];
    const props: unknown = Reflect.get(node, "props");
    if (typeof props !== "object" || props === null) return [];
    const own = ["href", "url"].flatMap((key) => {
      const value: unknown = Reflect.get(props, key);
      return typeof value === "string" && /^https?:\/\//.test(value)
        ? [value]
        : [];
    });
    return [...own, ...linksOf(Reflect.get(props, "children"))];
  };
  const record = (payload: Payload) => {
    outbox.sent.push({
      to: String(payload.to),
      text:
        typeof payload.text === "string"
          ? payload.text
          : linksOf(payload.react).join("\n"),
    });
  };
  return {
    ...actual,
    isPlatformEmailConfigured: () => true,
    sendPlatformEmail: async (payload: Payload) => {
      record(payload);
      return { ok: true as const, emailId: "test" };
    },
    sendEmailWithLabSender: async (params: {
      buildPayload: (sender: null) => Payload | Promise<Payload>;
    }) => {
      record(await params.buildPayload(null));
      return {
        sent: true as const,
        usedLabSender: false,
        fellBack: false,
      };
    },
  };
});

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

import { db } from "@calibra-facil/db";
import {
  customer,
  organizationCustomDomain,
  portalInvitation,
} from "@calibra-facil/db/schema";
import { createLabAuth } from "@calibra-facil/auth";
import { eq } from "drizzle-orm";
import { truncateAll } from "../../test/integration/db";
import { asApplicationRole } from "../../test/integration/application-role";
import {
  NOW,
  seedLab,
  seedMember,
  seedPortalAccess,
  seedPortalUser,
  seedUser,
} from "../../test/integration/identity-fixtures";
import { invitePortalUser } from "../domains/customers/portal-access-admin";
import { mountAuthRoutes } from "./auth-routes";
import type { Env } from "./env";

const WEB = "http://localhost:5173";
const PORTAL = "http://localhost:5174";
const ATTACKER = "https://attacker.example";
const LAB_B_PORTAL = "https://portal.lab-b.example";
const LAB_A_PORTAL = "https://portal.lab-a.example";

function mounted() {
  const app = new Hono<{ Bindings: Env }>();
  mountAuthRoutes(app);
  return app;
}

function post(
  surface: "lab" | "portal",
  path: string,
  body: unknown,
  headers: Record<string, string>,
) {
  const app = mounted();
  return asApplicationRole(async () =>
    app.request(`/api/auth/${surface}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

function linkSentTo(email: string): URL {
  const message = outbox.sent.find((entry) => entry.to === email);
  if (!message) throw new Error(`no e-mail was sent to ${email}`);
  const line = message.text
    .split("\n")
    .find((candidate) => /^https?:\/\//.test(candidate));
  if (!line) throw new Error(`the e-mail to ${email} carries no link`);
  return new URL(line);
}

async function seedCustomDomain(params: {
  organizationId: string;
  userId: string;
  hostname: string;
}) {
  await db.insert(organizationCustomDomain).values({
    id: `domain-${params.organizationId}`,
    organizationId: params.organizationId,
    hostname: params.hostname,
    verificationToken: "token",
    verifiedAt: NOW,
    activatedAt: NOW,
    lastVerifiedAt: NOW,
    isActive: true,
    createdBy: params.userId,
  });
}

async function seedLabWithCustomDomain(labOrgId: string, hostname: string) {
  await seedLab(labOrgId);
  const owner = await seedUser(`owner-${labOrgId}`);
  await seedMember(labOrgId, owner.id, NOW, "owner");
  await seedCustomDomain({
    organizationId: labOrgId,
    userId: owner.id,
    hostname,
  });
}

async function seedPortalCustomer(labOrgId: string) {
  await seedLab(labOrgId);
  const owner = await seedUser(`owner-${labOrgId}`);
  await seedMember(labOrgId, owner.id, NOW, "owner");
  const [row] = await db
    .insert(customer)
    .values({ name: `Cliente de ${labOrgId}`, labOrganizationId: labOrgId })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedPortalCustomer: no customer");
  return { customerId: row.id, ownerId: owner.id };
}

async function seedPortalPerson(labOrgId = "lab-a") {
  const { customerId, ownerId } = await seedPortalCustomer(labOrgId);
  const person = await seedPortalUser(
    `portal-${labOrgId}`,
    `contato@cliente-${labOrgId}.test`,
  );
  await seedPortalAccess({
    labOrganizationId: labOrgId,
    portalUserId: person.id,
    customerId,
  });
  return { email: person.email, customerId, ownerId };
}

async function seedLabMember() {
  await seedLab("lab-a");
  const staff = await seedUser("staff", "staff@lab.test");
  await seedMember("lab-a", staff.id, NOW, "technician");
  return staff;
}

beforeEach(async () => {
  await truncateAll();
  outbox.sent.length = 0;
  vi.stubEnv("PORTAL_APP_URL", PORTAL);
  vi.stubEnv("APP_URL", WEB);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("portal sign-in e-mail links are built from the recipient's laboratory", () => {
  it("keeps the token on the laboratory's portal when the request names a foreign callback and x-sso-issuer-origin", async () => {
    const { email } = await seedPortalPerson();

    await post(
      "portal",
      "/sign-in/magic-link",
      { email, callbackURL: `${ATTACKER}/dashboard` },
      { origin: PORTAL, "x-sso-issuer-origin": ATTACKER },
    );

    expect(outbox.sent).toHaveLength(1);
    expect(outbox.sent[0]?.text).not.toContain("attacker.example");
    const link = linkSentTo(email);
    expect(link.origin).toBe(PORTAL);
    expect(link.searchParams.get("token")).toBeTruthy();
    expect(link.searchParams.get("callbackURL")).toBe(`${PORTAL}/`);
  });

  it("links to the laboratory's portal when the request carries the header with a portal callback", async () => {
    const { email } = await seedPortalPerson();

    const response = await post(
      "portal",
      "/sign-in/magic-link",
      { email, callbackURL: `${PORTAL}/certificates` },
      { origin: PORTAL, "x-sso-issuer-origin": ATTACKER },
    );

    expect(response.status).toBe(200);
    const link = linkSentTo(email);
    expect(link.origin).toBe(PORTAL);
    expect(link.pathname).toBe("/magic-link");
    expect(link.searchParams.get("callbackURL")).toBe(`${PORTAL}/certificates`);
    expect(link.toString()).not.toContain("attacker.example");
  });

  it("never points a customer of laboratory A at laboratory B's custom domain", async () => {
    const { email } = await seedPortalPerson("lab-a");
    await seedLabWithCustomDomain("lab-b", "portal.lab-b.example");

    const response = await post(
      "portal",
      "/sign-in/magic-link",
      { email, callbackURL: `${LAB_B_PORTAL}/dashboard` },
      { origin: LAB_B_PORTAL },
    );

    expect(response.status).toBe(200);
    const link = linkSentTo(email);
    expect(link.origin).toBe(PORTAL);
    expect(link.searchParams.get("token")).toBeTruthy();
    expect(new URL(link.searchParams.get("callbackURL") ?? "").origin).toBe(
      PORTAL,
    );
    expect(link.toString()).not.toContain("lab-b.example");
  });

  it("links a customer of a laboratory with a custom domain to that domain", async () => {
    const { email, ownerId } = await seedPortalPerson("lab-a");
    await seedCustomDomain({
      organizationId: "lab-a",
      userId: ownerId,
      hostname: "portal.lab-a.example",
    });

    const response = await post(
      "portal",
      "/sign-in/magic-link",
      { email, callbackURL: `${LAB_A_PORTAL}/service-orders` },
      { origin: LAB_A_PORTAL },
    );

    expect(response.status).toBe(200);
    const link = linkSentTo(email);
    expect(link.origin).toBe(LAB_A_PORTAL);
    expect(link.searchParams.get("callbackURL")).toBe(
      `${LAB_A_PORTAL}/service-orders`,
    );
  });

  it("sends an invitation e-mail to the inviting laboratory's portal, whatever custom origin asked", async () => {
    const { customerId, ownerId } = await seedPortalCustomer("lab-a");
    await seedLabWithCustomDomain("lab-b", "portal.lab-b.example");

    const invited = await asApplicationRole(() =>
      invitePortalUser({
        labOrganizationId: "lab-a",
        target: { customerId },
        email: "Novo@Cliente.test",
        invitedByUserId: ownerId,
      }),
    );
    const [stored] = await db
      .select({
        email: portalInvitation.email,
        status: portalInvitation.status,
        labOrganizationId: portalInvitation.labOrganizationId,
        customerId: portalInvitation.customerId,
      })
      .from(portalInvitation)
      .where(eq(portalInvitation.id, invited.id));
    expect(stored).toEqual({
      email: "novo@cliente.test",
      status: "pending",
      labOrganizationId: "lab-a",
      customerId,
    });
    const acceptPath = `/accept-invite?token=${invited.id}`;

    expect(outbox.sent).toHaveLength(1);
    const invitationLink = linkSentTo("novo@cliente.test");
    expect(invitationLink.origin).toBe(PORTAL);
    expect(invitationLink.searchParams.get("token")).toBeTruthy();
    expect(invitationLink.searchParams.get("callbackURL")).toBe(
      `${PORTAL}${acceptPath}`,
    );

    outbox.sent.length = 0;
    const response = await post(
      "portal",
      "/sign-in/magic-link",
      {
        email: "novo@cliente.test",
        callbackURL: `${LAB_B_PORTAL}${acceptPath}`,
      },
      { origin: LAB_B_PORTAL, "x-sso-issuer-origin": ATTACKER },
    );

    expect(response.status).toBe(200);
    expect(outbox.sent).toHaveLength(1);
    const link = linkSentTo("novo@cliente.test");
    expect(link.origin).toBe(PORTAL);
    expect(link.searchParams.get("callbackURL")).toBe(`${PORTAL}${acceptPath}`);
    expect(link.toString()).not.toContain("lab-b.example");
    expect(link.toString()).not.toContain("attacker.example");
  });

  it("the link in the e-mail signs the customer in", async () => {
    const { email } = await seedPortalPerson();

    await post(
      "portal",
      "/sign-in/magic-link",
      { email, callbackURL: `${PORTAL}/` },
      { origin: PORTAL },
    );
    const link = linkSentTo(email);
    const verifyUrl = new URL("/api/auth/portal/magic-link/verify", WEB);
    verifyUrl.searchParams.set("token", link.searchParams.get("token") ?? "");
    verifyUrl.searchParams.set(
      "callbackURL",
      link.searchParams.get("callbackURL") ?? "",
    );

    const app = mounted();
    const verify = await asApplicationRole(async () =>
      app.request(`${verifyUrl.pathname}${verifyUrl.search}`),
    );

    expect(verify.status).toBe(302);
    expect(verify.headers.get("location")).toBe(`${PORTAL}/`);
    expect(
      verify.headers
        .getSetCookie()
        .some((cookie) => cookie.includes("portal.session_token=")),
    ).toBe(true);
  });
});

describe("lab sign-in e-mails keep working without the header channel", () => {
  it("sends a lab magic link that points at the configured web app", async () => {
    const staff = await seedLabMember();

    const response = await post(
      "lab",
      "/sign-in/magic-link",
      { email: staff.email, callbackURL: `${WEB}/dashboard` },
      { origin: WEB },
    );

    expect(response.status).toBe(200);
    const link = linkSentTo(staff.email);
    expect(link.origin).toBe(WEB);
    expect(link.pathname).toBe("/magic-link");
  });

  it("keeps the lab token on the configured web app when the request names a foreign callback and x-sso-issuer-origin", async () => {
    const staff = await seedLabMember();

    await post(
      "lab",
      "/sign-in/magic-link",
      { email: staff.email, callbackURL: `${ATTACKER}/dashboard` },
      { origin: WEB, "x-sso-issuer-origin": ATTACKER },
    );

    expect(outbox.sent).toHaveLength(1);
    const link = linkSentTo(staff.email);
    expect(link.origin).toBe(WEB);
    expect(link.searchParams.get("token")).toBeTruthy();
  });

  it("accepts the desktop app's origin for a lab magic link", async () => {
    const staff = await seedLabMember();

    const response = await post(
      "lab",
      "/sign-in/magic-link",
      { email: staff.email, callbackURL: "app://calibra-facil/dashboard" },
      { origin: "app://calibra-facil" },
    );

    expect(response.status).toBe(200);
    expect(linkSentTo(staff.email).origin).toBe(WEB);
  });

  it("sends a lab one-time code", async () => {
    const staff = await seedLabMember();

    const response = await post(
      "lab",
      "/email-otp/send-verification-otp",
      { email: staff.email, type: "sign-in" },
      { origin: WEB },
    );

    expect(response.status).toBe(200);
    expect(outbox.sent.map((entry) => entry.to)).toContain(staff.email);
  });
});

describe("SSO issuer trust is explicit", () => {
  it("trusts an issuer origin only on the instance built for registering that provider", async () => {
    const issuer = "https://login.acme.example";
    const withIssuer = await createLabAuth({ ssoIssuerOrigin: issuer })
      .$context;
    const plain = await createLabAuth().$context;

    expect(
      withIssuer.isTrustedOrigin(`${issuer}/.well-known/openid-configuration`),
    ).toBe(true);
    expect(
      plain.isTrustedOrigin(`${issuer}/.well-known/openid-configuration`),
    ).toBe(false);
  });
});

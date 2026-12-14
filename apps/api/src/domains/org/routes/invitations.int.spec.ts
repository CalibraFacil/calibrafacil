import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { invitationsRouter } from "./invitations";
import { db } from "@calibra-facil/db";
import {
  invitation,
  labAccountSetupToken,
  member,
  organization,
  platformEventLog,
  user,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedInvitation(params: {
  id?: string;
  organizationId: string;
  inviterId: string;
  email: string;
  role?: string;
  status?: string;
  expiresAt?: Date;
}): Promise<string> {
  const id = params.id ?? `inv-${randomBytes(6).toString("hex")}`;
  await db.insert(invitation).values({
    id,
    organizationId: params.organizationId,
    email: params.email,
    role: params.role ?? "technician",
    status: params.status ?? "pending",
    expiresAt: params.expiresAt ?? new Date("2099-01-01T00:00:00.000Z"),
    inviterId: params.inviterId,
  });
  return id;
}

async function seedClientOrg(orgId: string): Promise<void> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: `Client ${orgId}`,
      slug: orgId,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedUser(params: { id: string; email: string }): Promise<void> {
  await db.insert(user).values({
    id: params.id,
    name: `User ${params.id}`,
    email: params.email,
  });
}

describe("invitationsRouter — real DB (public router)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("GET /:id returns the invite's OWN org + role (binding round-trip)", async () => {
    const labA = await seedOrg({ orgId: "lab-a", role: "admin" });
    await seedOrg({ orgId: "lab-b", role: "admin" });
    const invId = await seedInvitation({
      organizationId: labA.orgId,
      inviterId: labA.userId,
      email: "invitee@lab.test",
      role: "technician",
    });

    const res = await invitationsRouter.request(`/${invId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.organizationId).toBe(labA.orgId);
    expect(body.organizationName).toBe("Lab lab-a");
    expect(body.role).toBe("technician");
    expect(body.email).toBe("invitee@lab.test");
    expect(body.status).toBe("pending");
  });

  it("REQ-INV-001 setup-link binds the token to the invite's org + invitationId + email", async () => {
    const labA = await seedOrg({ orgId: "lab-a", role: "admin" });
    await seedOrg({ orgId: "lab-b", role: "admin" });
    const inviteEmail = "invitee@lab.test";
    await seedUser({ id: "u-invitee", email: inviteEmail });
    const invId = await seedInvitation({
      organizationId: labA.orgId,
      inviterId: labA.userId,
      email: inviteEmail,
      role: "technician",
    });

    const res = await invitationsRouter.request(
      `/${invId}/request-setup-link`,
      {
        method: "POST",
        headers: JSON_HEADERS,
      },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.setupLinkRequested).toBe(true);

    const tokens = await db
      .select({
        organizationId: labAccountSetupToken.organizationId,
        invitationId: labAccountSetupToken.invitationId,
        email: labAccountSetupToken.email,
        userId: labAccountSetupToken.userId,
        purpose: labAccountSetupToken.purpose,
      })
      .from(labAccountSetupToken);

    expect(tokens).toHaveLength(1);
    const token = tokens[0];
    expect(token?.organizationId).toBe(labA.orgId);
    expect(token?.invitationId).toBe(invId);
    expect(token?.email).toBe(inviteEmail);
    expect(token?.userId).toBe("u-invitee");
    expect(token?.purpose).toBe("member_invite_claim");

    const members = await db
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.organizationId, labA.orgId),
          eq(member.userId, "u-invitee"),
        ),
      );
    expect(members).toHaveLength(0);
  });

  it("REQ-INV-002 GET /:id of an unknown invitation -> 404", async () => {
    await seedOrg({ orgId: "lab-a", role: "admin" });
    const res = await invitationsRouter.request("/does-not-exist", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(404);
  });

  it("REQ-INV-002 GET /:id of a non-pending (already-accepted) invite -> 404", async () => {
    const labA = await seedOrg({ orgId: "lab-a", role: "admin" });
    const invId = await seedInvitation({
      organizationId: labA.orgId,
      inviterId: labA.userId,
      email: "invitee@lab.test",
      status: "accepted",
    });

    const res = await invitationsRouter.request(`/${invId}`, {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(404);
  });

  it("REQ-INV-002 GET /:id of an expired invite -> 404", async () => {
    const labA = await seedOrg({ orgId: "lab-a", role: "admin" });
    const invId = await seedInvitation({
      organizationId: labA.orgId,
      inviterId: labA.userId,
      email: "invitee@lab.test",
      expiresAt: new Date("2000-01-01T00:00:00.000Z"),
    });

    const res = await invitationsRouter.request(`/${invId}`, {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(404);
  });

  it("REQ-INV-002 setup-link for an expired invite -> 404 and mints NO token / logs NO event", async () => {
    const labA = await seedOrg({ orgId: "lab-a", role: "admin" });
    const inviteEmail = "invitee@lab.test";
    await seedUser({ id: "u-invitee", email: inviteEmail });
    const invId = await seedInvitation({
      organizationId: labA.orgId,
      inviterId: labA.userId,
      email: inviteEmail,
      expiresAt: new Date("2000-01-01T00:00:00.000Z"),
    });

    const res = await invitationsRouter.request(
      `/${invId}/request-setup-link`,
      {
        method: "POST",
        headers: JSON_HEADERS,
      },
    );

    expect(res.status).toBe(404);

    const tokens = await db.select().from(labAccountSetupToken);
    expect(tokens).toHaveLength(0);

    const events = await db
      .select()
      .from(platformEventLog)
      .where(eq(platformEventLog.entityId, invId));
    expect(events).toHaveLength(0);
  });

  it("REQ-INV-003 setup-link for a pending invite on a NON-LAB org -> 404, no token", async () => {
    await seedUser({ id: "client-inviter", email: "inviter@client.test" });
    await seedClientOrg("client-org");
    const inviteEmail = "invitee@client.test";
    await seedUser({ id: "u-client-invitee", email: inviteEmail });
    const invId = await seedInvitation({
      organizationId: "client-org",
      inviterId: "client-inviter",
      email: inviteEmail,
      status: "pending",
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
    });

    const res = await invitationsRouter.request(
      `/${invId}/request-setup-link`,
      {
        method: "POST",
        headers: JSON_HEADERS,
      },
    );

    expect(res.status).toBe(404);
    const tokens = await db.select().from(labAccountSetupToken);
    expect(tokens).toHaveLength(0);
  });
});

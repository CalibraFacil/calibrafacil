import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { eq, and } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  invitation,
  member,
  organization,
  session as authSession,
  user,
} from "@calibra-facil/db/schema";
import { createLabAccountSetupToken } from "@calibra-facil/auth/lab-access";
import { labSetupRouter } from "./lab-setup";
import {
  loginAs,
  logout,
  sessionFor,
} from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedClaimable(params: {
  orgId: string;
  userId: string;
  withMembership?: boolean;
}) {
  const { orgId, userId } = params;
  const email = `${userId}@lab.test`;
  const now = new Date("2026-01-01T00:00:00.000Z");

  await db.insert(user).values({ id: userId, name: `User ${userId}`, email });
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: `Lab ${orgId}`,
      slug: orgId,
      createdAt: now,
      type: "LAB",
      status: "ACTIVE",
    }),
  );

  if (params.withMembership) {
    await db.insert(member).values({
      id: `member-${orgId}-${userId}`,
      organizationId: orgId,
      userId,
      role: "owner",
      createdAt: now,
    });
  }

  const minted = await createLabAccountSetupToken({
    userId,
    organizationId: orgId,
    email,
    purpose: params.withMembership ? "owner_claim" : "member_invite_claim",
    source: "test",
  });

  return { orgId, userId, email, token: minted.token, tokenId: minted.id };
}

async function seedAuthSessionRow(userId: string) {
  const sessionId = `sess-${userId}`;
  await db.insert(authSession).values({
    id: sessionId,
    userId,
    token: `tok-${userId}`,
    expiresAt: new Date("2099-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    activeOrganizationId: null,
  });
  return sessionId;
}

describe("labSetupRouter — real DB + token-bound authorization", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-LS-003: POST /:token/complete with no session -> 401", async () => {
    const a = await seedClaimable({
      orgId: "org-a",
      userId: "user-a",
      withMembership: true,
    });
    logout();

    const res = await labSetupRouter.request(`/${a.token}/complete`, {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({
      error: "Sessão obrigatória",
      code: "unauthenticated",
    });
  });

  it("REQ-LS-001: GET /:token returns only the token's own org identity (tenant isolation)", async () => {
    const a = await seedClaimable({
      orgId: "org-a",
      userId: "user-a",
      withMembership: true,
    });
    await seedClaimable({
      orgId: "org-b",
      userId: "user-b",
      withMembership: true,
    });

    const res = await labSetupRouter.request(`/${a.token}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ready");
    expect(body.organizationName).toBe("Lab org-a");
    expect(body.organizationSlug).toBe("org-a");
    expect(body.email).toBe("user-a@lab.test");
    expect(body.organizationName).not.toBe("Lab org-b");
    expect(body.organizationSlug).not.toBe("org-b");
    expect(body.email).not.toBe("user-b@lab.test");
  });

  it("REQ-LS-002: POST /:token/complete by a non-matching session -> 403, token NOT consumed", async () => {
    const a = await seedClaimable({
      orgId: "org-a",
      userId: "user-a",
      withMembership: true,
    });
    const b = await seedClaimable({
      orgId: "org-b",
      userId: "user-b",
      withMembership: true,
    });

    loginAs({ userId: b.userId, organizationId: b.orgId });

    const res = await labSetupRouter.request(`/${a.token}/complete`, {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({
      error: "Sessão não corresponde ao convite",
      code: "forbidden",
    });

    const stillReady = await labSetupRouter.request(`/${a.token}`, {
      headers: JSON_HEADERS,
    });
    const stillReadyBody = await stillReady.json();
    expect(stillReadyBody.status).toBe("ready");

    const crossMembership = await db
      .select({ id: member.id })
      .from(member)
      .where(
        and(eq(member.organizationId, a.orgId), eq(member.userId, b.userId)),
      );
    expect(crossMembership).toHaveLength(0);
  });

  it("happy-path: POST /:token/complete by the matching session creates membership + consumes token + sets active org", async () => {
    const orgId = "org-a";
    const userId = "user-a";
    const email = `${userId}@lab.test`;
    const now = new Date("2026-01-01T00:00:00.000Z");

    await db.insert(user).values({ id: userId, name: `User ${userId}`, email });
    await db
      .insert(user)
      .values({ id: "inviter-1", name: "Inviter", email: "inviter@lab.test" });
    await withStatusRepair((tx) =>
      tx.insert(organization).values({
        id: orgId,
        name: `Lab ${orgId}`,
        slug: orgId,
        createdAt: now,
        type: "LAB",
        status: "ACTIVE",
      }),
    );

    const invitationId = randomBytes(12).toString("hex");
    await db.insert(invitation).values({
      id: invitationId,
      organizationId: orgId,
      email,
      role: "technician",
      status: "pending",
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      createdAt: now,
      inviterId: "inviter-1",
    });

    const minted = await createLabAccountSetupToken({
      userId,
      organizationId: orgId,
      email,
      purpose: "member_invite_claim",
      invitationId,
      source: "test",
    });

    const sessionId = await seedAuthSessionRow(userId);
    loginAs({ userId, organizationId: orgId });

    const res = await labSetupRouter.request(`/${minted.token}/complete`, {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.claimed).toBe(true);
    expect(body.organizationId).toBe(orgId);

    const createdMember = await db
      .select({ role: member.role })
      .from(member)
      .where(and(eq(member.organizationId, orgId), eq(member.userId, userId)));
    expect(createdMember).toHaveLength(1);
    expect(createdMember[0]?.role).toBe("technician");

    const inv = await db
      .select({ status: invitation.status })
      .from(invitation)
      .where(eq(invitation.id, invitationId));
    expect(inv[0]?.status).toBe("accepted");

    const reread = await labSetupRouter.request(`/${minted.token}`, {
      headers: JSON_HEADERS,
    });
    expect(reread.status).toBe(410);
    const rereadBody = await reread.json();
    expect(rereadBody.status).toBe("consumed");

    const sess = await db
      .select({ activeOrganizationId: authSession.activeOrganizationId })
      .from(authSession)
      .where(eq(authSession.id, sessionId));
    expect(sess[0]?.activeOrganizationId).toBe(orgId);
  });

  it("uses the harness session identity for matching (documents the boundary)", () => {
    const s = sessionFor({ userId: "user-a", organizationId: "org-a" });
    expect(s.user.email).toBe("user-a@lab.test");
    expect(s.session.id).toBe("sess-user-a");
  });
});

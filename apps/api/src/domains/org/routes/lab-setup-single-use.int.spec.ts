import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  invitation,
  labAccountSetupToken,
  passkey,
  user,
} from "@calibra-facil/db/schema";
import { createLabAuth } from "@calibra-facil/auth";
import {
  LAB_SETUP_TOKEN_EXPIRES_IN_SECONDS,
  closeLabAccountSetupEnrollment,
  createLabAccountSetupToken,
  validateLabAccountSetupToken,
} from "@calibra-facil/auth/lab-access";
import { truncateAll } from "../../../../test/integration/db";
import { asApplicationRole } from "../../../../test/integration/application-role";
import {
  seedLab,
  seedMember,
  seedUser,
  signInWithMagicLink,
} from "../../../../test/integration/identity-fixtures";
import { labSetupRouter } from "./lab-setup";
import { invitationsRouter } from "./invitations";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const API = "http://localhost:3000";
const WEB = "http://localhost:5173";
const JSON_HEADERS = { "content-type": "application/json" };

async function seedInvite(orgId: string, email: string) {
  await db
    .insert(user)
    .values({
      id: `inviter-${orgId}`,
      name: "Inviter",
      email: `inviter-${orgId}@lab.test`,
    })
    .onConflictDoNothing();
  const id = `inv-${randomBytes(6).toString("hex")}`;
  await db.insert(invitation).values({
    id,
    organizationId: orgId,
    email,
    role: "technician",
    status: "pending",
    expiresAt: new Date("2099-01-01T00:00:00.000Z"),
    inviterId: `inviter-${orgId}`,
  });
  return id;
}

async function mint(userId: string, orgId: string, invitationId?: string) {
  return createLabAccountSetupToken({
    userId,
    organizationId: orgId,
    email: `${userId}@lab.test`,
    purpose: invitationId ? "member_invite_claim" : "owner_claim",
    invitationId: invitationId ?? null,
    source: "test",
  });
}

async function registerOptionsStatus(token: string, cookie?: string) {
  return asApplicationRole(async () => {
    const response = await createLabAuth().handler(
      new Request(
        `${API}/api/auth/lab/passkey/generate-register-options?context=${encodeURIComponent(token)}`,
        { headers: { origin: WEB, ...(cookie ? { cookie } : {}) } },
      ),
    );
    return response.status;
  });
}

async function enrollmentOpen(token: string) {
  const validation = await validateLabAccountSetupToken(token);
  if (!validation.ok) throw new Error(validation.status);
  return validation.token.passkeyEnrollmentOpen;
}

describe("account setup links are single-use for passkey creation", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedLab("lab-a");
    await seedLab("lab-b");
  });

  it("new links last 48 hours", async () => {
    await seedUser("owner-a");
    await seedMember("lab-a", "owner-a", new Date("2021-01-01"), "owner");
    const before = Date.now();
    const minted = await mint("owner-a", "lab-a");
    expect(LAB_SETUP_TOKEN_EXPIRES_IN_SECONDS).toBe(48 * 60 * 60);
    expect(minted.expiresAt.getTime() - before).toBeGreaterThanOrEqual(
      48 * 60 * 60 * 1000 - 1000,
    );
    expect(minted.expiresAt.getTime() - before).toBeLessThanOrEqual(
      48 * 60 * 60 * 1000 + 5000,
    );
  });

  it("a new link cancels the earlier ones for the same person and lab, and only those", async () => {
    await seedUser("owner-a");
    await seedMember("lab-a", "owner-a", new Date("2021-01-01"), "owner");
    await seedMember("lab-b", "owner-a", new Date("2021-01-01"), "owner");
    const first = await mint("owner-a", "lab-a");
    const otherLab = await mint("owner-a", "lab-b");
    const second = await mint("owner-a", "lab-a");

    expect(await validateLabAccountSetupToken(first.token)).toEqual({
      ok: false,
      status: "superseded",
    });
    expect((await validateLabAccountSetupToken(second.token)).ok).toBe(true);
    expect((await validateLabAccountSetupToken(otherLab.token)).ok).toBe(true);

    const page = await labSetupRouter.request(`/${first.token}`, {
      headers: JSON_HEADERS,
    });
    expect(page.status).toBe(410);
    expect((await page.json()).status).toBe("superseded");
  });

  it("creates at most one passkey: once enrolment is closed the link is refused for registration", async () => {
    await seedUser("new-a");
    const invitationId = await seedInvite("lab-a", "new-a@lab.test");
    const minted = await mint("new-a", "lab-a", invitationId);

    expect(await enrollmentOpen(minted.token)).toBe(true);
    expect(await registerOptionsStatus(minted.token)).toBe(200);

    expect(await closeLabAccountSetupEnrollment(minted.id)).toBe(true);
    expect(await closeLabAccountSetupEnrollment(minted.id)).toBe(false);

    expect(await enrollmentOpen(minted.token)).toBe(false);
    expect(await registerOptionsStatus(minted.token)).toBe(403);
    const page = await (
      await labSetupRouter.request(`/${minted.token}`, {
        headers: JSON_HEADERS,
      })
    ).json();
    expect(page).toMatchObject({
      status: "ready",
      passkeyEnrollmentOpen: false,
    });
  });

  it("the first sign-in by any method closes enrolment, and the link still finishes joining for that session", async () => {
    await seedUser("new-a");
    const invitationId = await seedInvite("lab-a", "new-a@lab.test");
    const minted = await mint("new-a", "lab-a", invitationId);
    expect(await enrollmentOpen(minted.token)).toBe(true);

    const signedIn = await signInWithMagicLink("new-a@lab.test");
    expect(signedIn.cookie).toContain("lab.session_token=");

    const [row] = await db
      .select({ closedAt: labAccountSetupToken.enrollmentClosedAt })
      .from(labAccountSetupToken)
      .where(eq(labAccountSetupToken.id, minted.id));
    expect(row?.closedAt).toBeInstanceOf(Date);
    expect(await registerOptionsStatus(minted.token)).toBe(403);
    expect(await registerOptionsStatus(minted.token, signedIn.cookie)).toBe(
      200,
    );

    const completed = await asApplicationRole(() =>
      labSetupRouter.request(`/${minted.token}/complete`, {
        method: "POST",
        headers: { ...JSON_HEADERS, cookie: signedIn.cookie },
      }),
    );
    expect(completed.status).toBe(200);
  });

  it("never creates a passkey for an account that already has one or belongs to another lab", async () => {
    await seedUser("has-passkey");
    await db.insert(passkey).values({
      id: "pk-1",
      publicKey: "key",
      userId: "has-passkey",
      credentialID: "cred-1",
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
    });
    const withPasskey = await mint(
      "has-passkey",
      "lab-a",
      await seedInvite("lab-a", "has-passkey@lab.test"),
    );

    await seedUser("other-lab");
    await seedMember("lab-b", "other-lab", new Date("2021-01-01"), "member");
    const elsewhere = await mint(
      "other-lab",
      "lab-a",
      await seedInvite("lab-a", "other-lab@lab.test"),
    );

    for (const minted of [withPasskey, elsewhere]) {
      expect(await enrollmentOpen(minted.token)).toBe(false);
      expect(await registerOptionsStatus(minted.token)).toBe(403);
    }
  });

  it("asking for a new setup link from an invitation sends at most one per minute", async () => {
    await seedUser("new-a");
    const invitationId = await seedInvite("lab-a", "new-a@lab.test");

    const statuses = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await asApplicationRole(() =>
        invitationsRouter.request(`/${invitationId}/request-setup-link`, {
          method: "POST",
          headers: JSON_HEADERS,
        }),
      );
      statuses.push(response.status);
    }
    expect(statuses).toEqual([200, 200, 200]);

    const tokens = await db
      .select({ id: labAccountSetupToken.id })
      .from(labAccountSetupToken)
      .where(eq(labAccountSetupToken.invitationId, invitationId));
    expect(tokens).toHaveLength(1);
  });
});

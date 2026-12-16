import { createHash, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { magicLinkRouter } from "./magic-link";
import { db } from "@calibra-facil/db";
import {
  member,
  organization,
  portalInvitation,
  portalVerification,
  user,
  verification,
} from "@calibra-facil/db/schema";
import { truncateAll } from "../../../../test/integration/db";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import {
  seedPortalAccess,
  seedPortalUser,
} from "../../../../test/integration/identity-fixtures";

function rawMagicToken(): string {
  return randomBytes(24).toString("base64url");
}

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("base64url");
}

async function seedMagicToken(params: {
  email: string;
  name?: string;
  expiresAt?: Date;
  identifierOverride?: string;
  surface?: "lab" | "portal";
}): Promise<string> {
  const rawToken = rawMagicToken();
  const identifier =
    params.identifierOverride ?? `magic-link:${hashToken(rawToken)}`;
  await db
    .insert(params.surface === "portal" ? portalVerification : verification)
    .values({
      id: `ver-${randomBytes(6).toString("hex")}`,
      identifier,
      value: JSON.stringify({
        type: "magic-link",
        email: params.email,
        ...(params.name ? { name: params.name } : {}),
      }),
      expiresAt: params.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000),
    });
  return rawToken;
}

const NOW = new Date("2026-01-01T00:00:00.000Z");

async function seedUserWithOrg(params: {
  userId: string;
  email: string;
  name: string;
  orgId: string;
  orgName: string;
  orgLogo?: string | null;
  memberCreatedAt?: Date;
}): Promise<void> {
  await db.insert(user).values({
    id: params.userId,
    name: params.name,
    email: params.email,
    image: `https://cdn.test/${params.userId}.png`,
  });
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.orgId,
      name: params.orgName,
      slug: params.orgId,
      createdAt: NOW,
      status: "ACTIVE",
      logo: params.orgLogo ?? null,
    }),
  );
  await db.insert(member).values({
    id: `member-${params.orgId}-${params.userId}`,
    organizationId: params.orgId,
    userId: params.userId,
    role: "admin",
    createdAt: params.memberCreatedAt ?? NOW,
  });
}

describe("magicLinkRouter (GET /preview) — real DB security boundary", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-ML-001: preview of a valid token returns the bound user + lab org and does NOT consume the row", async () => {
    await seedUserWithOrg({
      userId: "u-ana",
      email: "ana@exemplo.test",
      name: "Ana Metrologista",
      orgId: "lab-exemplo",
      orgName: "Laboratório Exemplo",
      orgLogo: "https://cdn.test/exemplo-logo.png",
    });
    const rawToken = await seedMagicToken({
      email: "ana@exemplo.test",
      name: "Ana Metrologista",
    });

    const before = await db
      .select()
      .from(verification)
      .where(eq(verification.identifier, `magic-link:${hashToken(rawToken)}`));
    expect(before).toHaveLength(1);

    const res = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(rawToken)}`,
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.found).toBe(true);
    expect(body.email).toBe("ana@exemplo.test");
    expect(body.name).toBe("Ana Metrologista");
    expect(body.image).toBe("https://cdn.test/u-ana.png");
    expect(body.organizationName).toBe("Laboratório Exemplo");
    expect(body.organizationLogo).toBe("https://cdn.test/exemplo-logo.png");

    const after = await db
      .select()
      .from(verification)
      .where(eq(verification.identifier, `magic-link:${hashToken(rawToken)}`));
    expect(after).toHaveLength(1);
    expect(after[0]?.value).toBe(before[0]?.value);
    expect(after[0]?.expiresAt.getTime()).toBe(before[0]?.expiresAt.getTime());

    await db.delete(verification);
    await seedMagicToken({
      email: "ana@exemplo.test",
      name: "Ana Metrologista",
      identifierOverride: `wrong-${hashToken(rawToken)}`,
    });
    const mutated = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(rawToken)}`,
    );
    expect((await mutated.json()).found).toBe(false);
  });

  it("REQ-ML-002: unknown, too-short, and missing tokens are rejected with no bound info leaked", async () => {
    await seedUserWithOrg({
      userId: "u-secret",
      email: "secret@lab.test",
      name: "Secret User",
      orgId: "lab-secret",
      orgName: "Secret Lab",
    });
    await seedMagicToken({ email: "secret@lab.test", name: "Secret User" });

    const unknown = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(rawMagicToken())}`,
    );
    expect(unknown.status).toBe(200);
    const unknownBody = await unknown.json();
    expect(unknownBody.found).toBe(false);
    expect(unknownBody).not.toHaveProperty("email");
    expect(unknownBody).not.toHaveProperty("name");
    expect(unknownBody).not.toHaveProperty("organizationName");

    const tooShort = await magicLinkRouter.request("/preview?token=short");
    expect((await tooShort.json()).found).toBe(false);

    const missing = await magicLinkRouter.request("/preview");
    expect((await missing.json()).found).toBe(false);

    const realToken = await seedMagicToken({
      email: "secret@lab.test",
      name: "Secret User",
    });
    const valid = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(realToken)}`,
    );
    const validBody = await valid.json();
    expect(validBody.found).toBe(true);
    expect(validBody.email).toBe("secret@lab.test");
  });

  it("REQ-ML-003: preview returns the documented shape, rejects expired tokens, and honours the surface param", async () => {
    const lab = await seedOrg({ orgId: "lab-acme", role: "admin" });
    await withStatusRepair((tx) =>
      tx
        .update(organization)
        .set({ logo: "https://cdn.test/lab-acme.png" })
        .where(eq(organization.id, lab.orgId)),
    );
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "ACME Indústria",
    });
    await seedPortalUser("u-cli", "cliente@portal.test");
    await seedPortalAccess({
      labOrganizationId: lab.orgId,
      portalUserId: "u-cli",
      customerId,
    });
    const portalToken = await seedMagicToken({
      email: "cliente@portal.test",
      surface: "portal",
    });

    const portalRes = await magicLinkRouter.request(
      `/preview?surface=portal&token=${encodeURIComponent(portalToken)}`,
    );
    expect(portalRes.status).toBe(200);
    const portalBody = await portalRes.json();
    expect(portalBody).toStrictEqual({
      found: true,
      name: "Portal u-cli",
      email: "cliente@portal.test",
      image: null,
      organizationName: "ACME Indústria",
      organizationLogo: "https://cdn.test/lab-acme.png",
    });

    const portalTokenAtLab = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(portalToken)}`,
    );
    expect((await portalTokenAtLab.json()).found).toBe(false);
    const labTokenAtPortal = await magicLinkRouter.request(
      `/preview?surface=portal&token=${encodeURIComponent(
        await seedMagicToken({ email: "cliente@portal.test" }),
      )}`,
    );
    expect((await labTokenAtPortal.json()).found).toBe(false);
    const portalPersonAtLab = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(
        await seedMagicToken({ email: "cliente@portal.test" }),
      )}`,
    );
    expect(await portalPersonAtLab.json()).toStrictEqual({ found: false });

    await seedUserWithOrg({
      userId: "u-exp",
      email: "expired@lab.test",
      name: "Expired User",
      orgId: "lab-exp",
      orgName: "Expired Lab",
    });
    const expiredToken = await seedMagicToken({
      email: "expired@lab.test",
      name: "Expired User",
      expiresAt: new Date(Date.now() - 60_000),
    });
    const expiredRes = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(expiredToken)}`,
    );
    expect((await expiredRes.json()).found).toBe(false);

    await db.delete(verification);
    const refreshed = await seedMagicToken({
      email: "expired@lab.test",
      name: "Expired User",
      identifierOverride: `magic-link:${hashToken(expiredToken)}`,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    expect(refreshed).toBeTypeOf("string");
    const reRes = await magicLinkRouter.request(
      `/preview?token=${encodeURIComponent(expiredToken)}`,
    );
    expect((await reRes.json()).found).toBe(true);
  });

  it("REQ-ML-004: an invitation link names the invited customer, never the person's current one", async () => {
    const lab = await seedOrg({ orgId: "lab-invite", role: "admin" });
    const current = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Metalúrgica Atual",
    });
    const invited = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Laticínios Convidante",
    });
    await seedPortalUser("u-inv", "convidado@portal.test");
    await seedPortalAccess({
      labOrganizationId: lab.orgId,
      portalUserId: "u-inv",
      customerId: current,
    });
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await db.insert(portalInvitation).values([
      {
        id: "invite-for-person",
        labOrganizationId: lab.orgId,
        customerId: invited,
        email: "Convidado@Portal.test",
        expiresAt,
      },
      {
        id: "invite-for-someone-else",
        labOrganizationId: lab.orgId,
        customerId: invited,
        email: "outra@portal.test",
        expiresAt,
      },
    ]);
    const token = await seedMagicToken({
      email: "convidado@portal.test",
      surface: "portal",
    });
    const preview = async (invitation?: string) =>
      (
        await magicLinkRouter.request(
          `/preview?surface=portal&token=${encodeURIComponent(token)}${
            invitation ? `&invitation=${invitation}` : ""
          }`,
        )
      ).json();

    expect((await preview("invite-for-person")).organizationName).toBe(
      "Laticínios Convidante",
    );
    expect((await preview()).organizationName).toBe("Metalúrgica Atual");
    expect(
      (await preview("invite-for-someone-else")).organizationName,
    ).toBeNull();
    expect((await preview("no-such-invite")).organizationName).toBeNull();
  });
});

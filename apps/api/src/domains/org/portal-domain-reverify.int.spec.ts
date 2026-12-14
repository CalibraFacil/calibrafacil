import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  organizationCustomDomain,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import { truncateAll } from "../../../test/integration/db";
import {
  NOW,
  seedLab,
  seedMember,
  seedUser,
} from "../../../test/integration/identity-fixtures";
import {
  PORTAL_DOMAIN_REVERIFY_GRACE_MS,
  reverifyPortalDomains,
} from "./portal-domain-reverify";
import type { TxtLookup } from "./portal-domain-dns";

const TOKEN = "proof-token";

async function seedActiveDomain(params: {
  labOrgId: string;
  hostname: string;
  lastVerifiedAt: Date;
}) {
  await seedLab(params.labOrgId);
  const owner = await seedUser(`owner-${params.labOrgId}`);
  await seedMember(params.labOrgId, owner.id, NOW, "owner");
  await db.insert(organizationCustomDomain).values({
    id: `domain-${params.labOrgId}`,
    organizationId: params.labOrgId,
    hostname: params.hostname,
    verificationToken: TOKEN,
    verifiedAt: params.lastVerifiedAt,
    activatedAt: params.lastVerifiedAt,
    lastVerifiedAt: params.lastVerifiedAt,
    isActive: true,
    createdBy: owner.id,
  });
}

async function domainOf(labOrgId: string) {
  const [row] = await db
    .select()
    .from(organizationCustomDomain)
    .where(eq(organizationCustomDomain.organizationId, labOrgId));
  return row;
}

async function deactivationEventsOf(labOrgId: string) {
  return db
    .select()
    .from(organizationEventLog)
    .where(
      and(
        eq(organizationEventLog.organizationId, labOrgId),
        eq(organizationEventLog.action, "portal_domain.deactivated"),
      ),
    );
}

const answering = (answers: string[]) => async (): Promise<TxtLookup> => ({
  ok: true,
  answers,
});

const unreachable = async (): Promise<TxtLookup> => ({ ok: false });

describe("reverifyPortalDomains", () => {
  const checkedAt = new Date("2026-12-14T03:15:00.000Z");
  const longAgo = new Date(
    checkedAt.getTime() - PORTAL_DOMAIN_REVERIFY_GRACE_MS - 60_000,
  );
  const recently = new Date(checkedAt.getTime() - 60 * 60 * 1000);

  beforeEach(async () => {
    await truncateAll();
  });

  it("records a fresh proof when the TXT record is still there", async () => {
    await seedActiveDomain({
      labOrgId: "lab-a",
      hostname: "portal.lab-a.example",
      lastVerifiedAt: longAgo,
    });

    const result = await reverifyPortalDomains({
      lookupTxt: answering([TOKEN]),
      now: () => checkedAt,
    });

    expect(result).toMatchObject({ checked: 1, confirmed: 1, deactivated: 0 });
    const domain = await domainOf("lab-a");
    expect(domain?.isActive).toBe(true);
    expect(domain?.lastVerifiedAt?.toISOString()).toBe(checkedAt.toISOString());
  });

  it("keeps a domain whose record disappeared less than the grace period ago", async () => {
    await seedActiveDomain({
      labOrgId: "lab-a",
      hostname: "portal.lab-a.example",
      lastVerifiedAt: recently,
    });

    const result = await reverifyPortalDomains({
      lookupTxt: answering(["something-else"]),
      now: () => checkedAt,
    });

    expect(result).toMatchObject({ pending: 1, deactivated: 0 });
    expect((await domainOf("lab-a"))?.isActive).toBe(true);
    expect(await deactivationEventsOf("lab-a")).toHaveLength(0);
  });

  it("deactivates and un-verifies a domain whose record has been missing past the grace period, with an audit event", async () => {
    await seedActiveDomain({
      labOrgId: "lab-a",
      hostname: "portal.lab-a.example",
      lastVerifiedAt: longAgo,
    });

    const result = await reverifyPortalDomains({
      lookupTxt: answering([]),
      now: () => checkedAt,
    });

    expect(result).toMatchObject({ checked: 1, deactivated: 1 });
    const domain = await domainOf("lab-a");
    expect(domain?.isActive).toBe(false);
    expect(domain?.verifiedAt).toBeNull();
    const events = await deactivationEventsOf("lab-a");
    expect(events).toHaveLength(1);
    expect(events[0]?.actorUserId).toBeNull();
    expect(events[0]?.details).toMatchObject({
      hostname: "portal.lab-a.example",
      reason: "verification_record_missing",
    });
  });

  it("leaves every domain untouched when DNS cannot be queried", async () => {
    await seedActiveDomain({
      labOrgId: "lab-a",
      hostname: "portal.lab-a.example",
      lastVerifiedAt: longAgo,
    });

    const result = await reverifyPortalDomains({
      lookupTxt: unreachable,
      now: () => checkedAt,
    });

    expect(result).toMatchObject({ unreachable: 1, deactivated: 0 });
    expect((await domainOf("lab-a"))?.isActive).toBe(true);
  });

  it("checks each laboratory's domain on its own", async () => {
    await seedActiveDomain({
      labOrgId: "lab-a",
      hostname: "portal.lab-a.example",
      lastVerifiedAt: longAgo,
    });
    await seedActiveDomain({
      labOrgId: "lab-b",
      hostname: "portal.lab-b.example",
      lastVerifiedAt: longAgo,
    });

    const result = await reverifyPortalDomains({
      lookupTxt: async (hostname) => ({
        ok: true,
        answers: hostname.endsWith("lab-a.example") ? [TOKEN] : [],
      }),
      now: () => checkedAt,
    });

    expect(result).toMatchObject({ checked: 2, confirmed: 1, deactivated: 1 });
    expect((await domainOf("lab-a"))?.isActive).toBe(true);
    expect((await domainOf("lab-b"))?.isActive).toBe(false);
    expect(await deactivationEventsOf("lab-a")).toHaveLength(0);
  });
});

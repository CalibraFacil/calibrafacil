import { systemDb } from "@calibra-facil/db";
import { organizationCustomDomain } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { writeOrganizationAuditEvent } from "../../lib/audit";
import { SYSTEM_ACTOR, withOrg } from "../../lib/org-context";
import { lookupTxtRecords, type TxtLookup } from "./portal-domain-dns";
import { buildPortalDomainVerificationHost } from "./portal-domains";

export const PORTAL_DOMAIN_REVERIFY_GRACE_MS = 72 * 60 * 60 * 1000;

export type PortalDomainReverifyResult = {
  checked: number;
  confirmed: number;
  pending: number;
  deactivated: number;
  unreachable: number;
};

type ActivePortalDomain = typeof organizationCustomDomain.$inferSelect;

function lastProofOf(domain: ActivePortalDomain): Date | null {
  return domain.lastVerifiedAt ?? domain.verifiedAt ?? domain.activatedAt;
}

async function confirmDomain(domain: ActivePortalDomain, now: Date) {
  await withOrg(domain.organizationId, SYSTEM_ACTOR, async (ctx) => {
    await ctx.o
      .update(organizationCustomDomain)
      .set({ lastVerifiedAt: now, updatedAt: now })
      .where(
        and(
          eq(organizationCustomDomain.id, domain.id),
          eq(organizationCustomDomain.isActive, true),
        ),
      );
  });
}

async function deactivateDomain(domain: ActivePortalDomain, now: Date) {
  await withOrg(domain.organizationId, SYSTEM_ACTOR, async (ctx) => {
    const [row] = await ctx.o
      .update(organizationCustomDomain)
      .set({ isActive: false, verifiedAt: null, updatedAt: now })
      .where(
        and(
          eq(organizationCustomDomain.id, domain.id),
          eq(organizationCustomDomain.isActive, true),
        ),
      )
      .returning({ id: organizationCustomDomain.id });

    if (!row) return;

    await writeOrganizationAuditEvent(
      {
        organizationId: domain.organizationId,
        actorUserId: null,
        action: "portal_domain.deactivated",
        entityType: "portal_domain",
        entityId: domain.id,
        details: {
          hostname: domain.hostname,
          reason: "verification_record_missing",
          verificationHost: buildPortalDomainVerificationHost(domain.hostname),
          lastVerifiedAt: lastProofOf(domain)?.toISOString() ?? null,
        },
      },
      ctx.o,
    );
  });
}

export async function reverifyPortalDomains(
  options: {
    lookupTxt?: (hostname: string) => Promise<TxtLookup>;
    now?: () => Date;
  } = {},
): Promise<PortalDomainReverifyResult> {
  const lookupTxt = options.lookupTxt ?? lookupTxtRecords;
  const now = options.now ?? (() => new Date());
  const result: PortalDomainReverifyResult = {
    checked: 0,
    confirmed: 0,
    pending: 0,
    deactivated: 0,
    unreachable: 0,
  };

  const domains = await systemDb
    .select()
    .from(organizationCustomDomain)
    .where(eq(organizationCustomDomain.isActive, true));

  for (const domain of domains) {
    result.checked += 1;
    const lookup = await lookupTxt(
      buildPortalDomainVerificationHost(domain.hostname),
    );

    if (!lookup.ok) {
      result.unreachable += 1;
      continue;
    }

    const checkedAt = now();

    if (lookup.answers.includes(domain.verificationToken)) {
      await confirmDomain(domain, checkedAt);
      result.confirmed += 1;
      continue;
    }

    const lastProof = lastProofOf(domain);
    if (
      lastProof &&
      checkedAt.getTime() - lastProof.getTime() <
        PORTAL_DOMAIN_REVERIFY_GRACE_MS
    ) {
      result.pending += 1;
      continue;
    }

    await deactivateDomain(domain, checkedAt);
    result.deactivated += 1;
  }

  return result;
}

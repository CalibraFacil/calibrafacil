import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { APIError } from "better-auth/api";
import { getDb, getSystemDb } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import {
  authorizedSignatory,
  authorizedSignatoryAuditLog,
  member,
  organization as organizationTable,
  organizationEventLog,
  ssoProvider,
} from "@calibra-facil/db/schema";
import { readAuthConfig } from "@calibra-facil/config";
import { and, count, eq, inArray, isNull, ne } from "drizzle-orm";
import { toRecord } from "@calibra-facil/shared/record";
import {
  CALIBRATION_APPROVER_ROLES,
  PORTAL_ACCESS_ROLES,
  roleIsOneOf,
} from "./access";

export const MEMBERSHIP_ERRORS = {
  lastCalibrationApprover: "last_calibration_approver",
  clientOrganizationRole: "client_organization_role",
  organizationSlugLocked: "organization_slug_locked",
} as const;

type OrganizationRef = { id: string } & Record<string, unknown>;
type MemberRef = { id: string; userId: string; role: string } & Record<
  string,
  unknown
>;
type InvitationRef = { id: string; email: string; role: string } & Record<
  string,
  unknown
>;

function isLab(organization: OrganizationRef): boolean {
  return organization.type !== "CLIENT";
}

function isClient(organization: OrganizationRef): boolean {
  return organization.type === "CLIENT";
}

function rolesOf(role: string): string[] {
  return role
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function isApprover(role: string): boolean {
  return rolesOf(role).some((entry) =>
    roleIsOneOf(entry, CALIBRATION_APPROVER_ROLES),
  );
}

function isPortalRole(role: string): boolean {
  const portalRoles: readonly string[] = PORTAL_ACCESS_ROLES;
  return rolesOf(role).every(
    (entry) => entry === "owner" || portalRoles.includes(entry),
  );
}

function actingUserId(): string | null {
  const context = toRecord(tryGetCurrentAuthEndpointContext());
  const session = toRecord(toRecord(context.context).session);
  const userId = toRecord(session.user).id;
  return typeof userId === "string" ? userId : null;
}

function isFoundingMembership(): boolean {
  return (
    toRecord(tryGetCurrentAuthEndpointContext()).path === "/organization/create"
  );
}

function refuse(message: string): never {
  throw new APIError("FORBIDDEN", { message });
}

async function remainingApprovers(
  organizationId: string,
  excludingMemberId: string,
): Promise<number> {
  const [row] = await forOrg(getDb(), organizationId).transaction((tx) =>
    tx
      .select({ value: count() })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          ne(member.id, excludingMemberId),
          inArray(member.role, [...CALIBRATION_APPROVER_ROLES]),
        ),
      ),
  );
  return row?.value ?? 0;
}

async function guardLastApprover(
  organization: OrganizationRef,
  target: MemberRef,
  nextRole: string | null,
) {
  if (!isLab(organization) || !isApprover(target.role)) return;
  if (nextRole !== null && isApprover(nextRole)) return;
  if ((await remainingApprovers(organization.id, target.id)) === 0) {
    refuse(MEMBERSHIP_ERRORS.lastCalibrationApprover);
  }
}

function guardClientRole(organization: OrganizationRef, role: string) {
  if (isClient(organization) && !isPortalRole(role)) {
    refuse(MEMBERSHIP_ERRORS.clientOrganizationRole);
  }
}

async function recordMembershipEvent(input: {
  organization: OrganizationRef;
  action: string;
  entityType: "member" | "invitation";
  entityId: string;
  details: Record<string, unknown>;
}) {
  if (!isLab(input.organization)) return;
  const organizationId = input.organization.id;
  const actorUserId = actingUserId();
  await forOrg(getDb(), organizationId).transaction(async (tx) => {
    const [actorMember] = actorUserId
      ? await tx
          .select({ id: member.id })
          .from(member)
          .where(
            and(
              eq(member.organizationId, organizationId),
              eq(member.userId, actorUserId),
            ),
          )
          .limit(1)
      : [];
    await tx.insert(organizationEventLog).values({
      organizationId,
      actorUserId,
      actorMemberId: actorMember?.id ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      details: input.details,
    });
  });
}

async function revokeSignatoryAuthorizations(
  organization: OrganizationRef,
  removed: MemberRef,
) {
  if (!isLab(organization)) return;
  const organizationId = organization.id;
  const actorUserId = actingUserId();
  await forOrg(getDb(), organizationId).transaction(async (tx) => {
    const now = new Date();
    const revoked = await tx
      .update(authorizedSignatory)
      .set({
        status: "REVOKED",
        revokedAt: now,
        revokedBy: actorUserId,
      })
      .where(
        and(
          eq(authorizedSignatory.organizationId, organizationId),
          eq(authorizedSignatory.userId, removed.userId),
          eq(authorizedSignatory.status, "ACTIVE"),
          isNull(authorizedSignatory.deletedAt),
        ),
      )
      .returning({ id: authorizedSignatory.id });
    for (const row of revoked) {
      await tx.insert(authorizedSignatoryAuditLog).values({
        organizationId,
        signatoryId: row.id,
        action: "revoke",
        changes: { status: { old: "ACTIVE", new: "REVOKED" } },
        performedBy: actorUserId ?? removed.userId,
        reason: "Membro removido do laboratório",
      });
    }
  });
}

async function slugIsLocked(organizationId: string): Promise<{
  locked: boolean;
  slug: string | null;
}> {
  const db = getSystemDb();
  const [row] = await db
    .select({ slug: organizationTable.slug })
    .from(organizationTable)
    .where(eq(organizationTable.id, organizationId))
    .limit(1);
  if (!row) return { locked: false, slug: null };
  const [provider] = await db
    .select({ providerId: ssoProvider.providerId })
    .from(ssoProvider)
    .where(eq(ssoProvider.organizationId, organizationId))
    .limit(1);
  const instanceSlug = readAuthConfig().ssoDefaultOrganization;
  return {
    locked: Boolean(provider) || row.slug === instanceSlug,
    slug: row.slug,
  };
}

export const membershipHooks = {
  async beforeUpdateOrganization(data: {
    organization: { slug?: string };
    member: { organizationId: string };
  }) {
    const requested = data.organization.slug;
    if (requested === undefined) return;
    const current = await slugIsLocked(data.member.organizationId);
    if (current.locked && requested !== current.slug) {
      refuse(MEMBERSHIP_ERRORS.organizationSlugLocked);
    }
  },
  async beforeCreateInvitation(data: {
    invitation: { role: string };
    organization: OrganizationRef;
  }) {
    guardClientRole(data.organization, data.invitation.role);
  },
  async afterCreateInvitation(data: {
    invitation: InvitationRef;
    organization: OrganizationRef;
  }) {
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.invited",
      entityType: "invitation",
      entityId: data.invitation.id,
      details: { email: data.invitation.email, role: data.invitation.role },
    });
  },
  async afterCancelInvitation(data: {
    invitation: InvitationRef;
    organization: OrganizationRef;
  }) {
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.invitation_cancelled",
      entityType: "invitation",
      entityId: data.invitation.id,
      details: { email: data.invitation.email, role: data.invitation.role },
    });
  },
  async beforeAcceptInvitation(data: {
    invitation: InvitationRef;
    organization: OrganizationRef;
  }) {
    guardClientRole(data.organization, data.invitation.role);
  },
  async afterAcceptInvitation(data: {
    invitation: InvitationRef;
    member: MemberRef;
    organization: OrganizationRef;
  }) {
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.invitation_accepted",
      entityType: "member",
      entityId: data.member.id,
      details: {
        invitationId: data.invitation.id,
        email: data.invitation.email,
        role: data.member.role,
      },
    });
  },
  async beforeAddMember(data: {
    member: { role: string };
    organization: OrganizationRef;
  }) {
    guardClientRole(data.organization, data.member.role);
  },
  async afterAddMember(data: {
    member: MemberRef;
    organization: OrganizationRef;
  }) {
    if (isFoundingMembership()) return;
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.added",
      entityType: "member",
      entityId: data.member.id,
      details: { userId: data.member.userId, role: data.member.role },
    });
  },
  async beforeRemoveMember(data: {
    member: MemberRef;
    organization: OrganizationRef;
  }) {
    await guardLastApprover(data.organization, data.member, null);
  },
  async afterRemoveMember(data: {
    member: MemberRef;
    user: { email: string };
    organization: OrganizationRef;
  }) {
    await revokeSignatoryAuthorizations(data.organization, data.member);
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.removed",
      entityType: "member",
      entityId: data.member.id,
      details: {
        userId: data.member.userId,
        email: data.user.email,
        role: data.member.role,
      },
    });
  },
  async beforeUpdateMemberRole(data: {
    member: MemberRef;
    newRole: string;
    organization: OrganizationRef;
  }) {
    guardClientRole(data.organization, data.newRole);
    await guardLastApprover(data.organization, data.member, data.newRole);
  },
  async afterUpdateMemberRole(data: {
    member: MemberRef;
    previousRole: string;
    organization: OrganizationRef;
  }) {
    await recordMembershipEvent({
      organization: data.organization,
      action: "member.role.updated",
      entityType: "member",
      entityId: data.member.id,
      details: {
        before: { role: data.previousRole },
        after: { role: data.member.role },
      },
    });
  },
};

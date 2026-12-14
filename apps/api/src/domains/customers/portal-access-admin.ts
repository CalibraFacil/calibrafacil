import { randomUUID } from "node:crypto";
import { readAuthConfig } from "@calibra-facil/config";
import {
  customerPortalAccess,
  portalInvitation,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import { and, desc, eq, inArray, lt, or, type SQL } from "drizzle-orm";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../lib/org-db";
import { PortalServiceAccountError } from "../../lib/portal-service-account-error";
import { invalid, notFound } from "../../lib/domain-errors";
import { sendPortalInvitation } from "./portal-invitation-mail";

const DEFAULT_INVITATION_EXPIRATION_SECONDS = 60 * 60 * 24 * 7;
const PORTAL_ROLE = "client_user";

export type PortalAccessTarget =
  | { customerId: number }
  | { customerGroupId: number };

function accessTarget(target: PortalAccessTarget): SQL {
  return "customerId" in target
    ? eq(customerPortalAccess.customerId, target.customerId)
    : eq(customerPortalAccess.customerGroupId, target.customerGroupId);
}

function invitationTarget(target: PortalAccessTarget): SQL {
  return "customerId" in target
    ? eq(portalInvitation.customerId, target.customerId)
    : eq(portalInvitation.customerGroupId, target.customerGroupId);
}

export async function customersWithPortalAccess(
  o: Pick<OrgDb, "select">,
  customers: readonly { id: number; groupId: number | null }[],
): Promise<Set<number>> {
  const customerIds = customers.map((row) => row.id);
  const groupIds = [
    ...new Set(
      customers
        .map((row) => row.groupId)
        .filter((groupId): groupId is number => groupId !== null),
    ),
  ];
  if (customerIds.length === 0) return new Set();
  const targets = [inArray(customerPortalAccess.customerId, customerIds)];
  if (groupIds.length > 0) {
    targets.push(inArray(customerPortalAccess.customerGroupId, groupIds));
  }
  const rows = await o
    .select({
      customerId: customerPortalAccess.customerId,
      customerGroupId: customerPortalAccess.customerGroupId,
    })
    .from(customerPortalAccess)
    .where(and(eq(customerPortalAccess.status, "active"), or(...targets)));
  const linkedCustomers = new Set<number>();
  const linkedGroups = new Set<number>();
  for (const row of rows) {
    if (row.customerId !== null) linkedCustomers.add(row.customerId);
    if (row.customerGroupId !== null) linkedGroups.add(row.customerGroupId);
  }
  return new Set(
    customers
      .filter(
        (row) =>
          linkedCustomers.has(row.id) ||
          (row.groupId !== null && linkedGroups.has(row.groupId)),
      )
      .map((row) => row.id),
  );
}

export async function listPortalMembers(
  labOrganizationId: string,
  target: PortalAccessTarget,
) {
  const rows = await orgDb(labOrganizationId).transaction((o) =>
    o
      .select({
        id: customerPortalAccess.id,
        userId: customerPortalAccess.portalUserId,
        createdAt: customerPortalAccess.createdAt,
        userName: portalUser.name,
        userEmail: portalUser.email,
        userImage: portalUser.image,
      })
      .from(customerPortalAccess)
      .innerJoin(
        portalUser,
        eq(portalUser.id, customerPortalAccess.portalUserId),
      )
      .where(
        and(
          eq(customerPortalAccess.labOrganizationId, labOrganizationId),
          eq(customerPortalAccess.status, "active"),
          accessTarget(target),
        ),
      )
      .orderBy(desc(customerPortalAccess.createdAt)),
  );
  return rows.map((row) => ({
    ...row,
    id: String(row.id),
    role: PORTAL_ROLE,
  }));
}

export async function listPortalInvitations(
  labOrganizationId: string,
  target: PortalAccessTarget,
) {
  const rows = await orgDb(labOrganizationId).transaction((o) =>
    o
      .select({
        id: portalInvitation.id,
        email: portalInvitation.email,
        status: portalInvitation.status,
        expiresAt: portalInvitation.expiresAt,
        createdAt: portalInvitation.createdAt,
        inviterName: user.name,
        inviterEmail: user.email,
      })
      .from(portalInvitation)
      .leftJoin(user, eq(user.id, portalInvitation.invitedByUserId))
      .where(
        and(
          eq(portalInvitation.labOrganizationId, labOrganizationId),
          invitationTarget(target),
        ),
      )
      .orderBy(desc(portalInvitation.createdAt)),
  );
  return rows.map((row) => ({
    ...row,
    role: PORTAL_ROLE,
    inviterName: row.inviterName ?? "",
    inviterEmail: row.inviterEmail ?? "",
  }));
}

export async function invitePortalUser(params: {
  labOrganizationId: string;
  target: PortalAccessTarget;
  email: string;
  invitedByUserId: string | null;
}) {
  const email = params.email.trim().toLowerCase();
  const { labOrganizationId, target } = params;
  const expiresAt = new Date(
    Date.now() +
      (readAuthConfig().portalInvitationExpiresIn ??
        DEFAULT_INVITATION_EXPIRATION_SECONDS) *
        1000,
  );

  const invitationId = await orgDb(labOrganizationId).transaction(
    async (tx) => {
      const [existingAccess] = await tx
        .select({ id: customerPortalAccess.id })
        .from(customerPortalAccess)
        .innerJoin(
          portalUser,
          eq(portalUser.id, customerPortalAccess.portalUserId),
        )
        .where(
          and(
            eq(customerPortalAccess.labOrganizationId, labOrganizationId),
            eq(customerPortalAccess.status, "active"),
            eq(portalUser.email, email),
            accessTarget(target),
          ),
        )
        .limit(1);
      if (existingAccess) {
        throw new PortalServiceAccountError(
          "Usuario ja e membro do portal",
          409,
          "PORTAL_USER_ALREADY_MEMBER",
        );
      }

      await tx
        .update(portalInvitation)
        .set({ status: "expired" })
        .where(
          and(
            eq(portalInvitation.labOrganizationId, labOrganizationId),
            eq(portalInvitation.email, email),
            eq(portalInvitation.status, "pending"),
            lt(portalInvitation.expiresAt, new Date()),
            invitationTarget(target),
          ),
        );

      const [pending] = await tx
        .select({ id: portalInvitation.id })
        .from(portalInvitation)
        .where(
          and(
            eq(portalInvitation.labOrganizationId, labOrganizationId),
            eq(portalInvitation.email, email),
            eq(portalInvitation.status, "pending"),
            invitationTarget(target),
          ),
        )
        .limit(1);
      if (pending) {
        throw new PortalServiceAccountError(
          "Ja existe um convite pendente para este email",
          409,
          "INVITATION_ALREADY_PENDING",
        );
      }

      const id = randomUUID();
      await tx.insert(portalInvitation).values({
        id,
        labOrganizationId,
        customerId: "customerId" in target ? target.customerId : null,
        customerGroupId:
          "customerGroupId" in target ? target.customerGroupId : null,
        email,
        status: "pending",
        expiresAt,
        invitedByUserId: params.invitedByUserId,
      });
      return id;
    },
  );

  await sendPortalInvitation({ labOrganizationId, invitationId, email });
  return { id: invitationId, email, role: PORTAL_ROLE, expiresAt };
}

export async function findPortalInvitationForTarget(
  labOrganizationId: string,
  target: PortalAccessTarget,
  invitationId: string,
) {
  const [row] = await orgDb(labOrganizationId).transaction((o) =>
    o
      .select({
        id: portalInvitation.id,
        email: portalInvitation.email,
        status: portalInvitation.status,
      })
      .from(portalInvitation)
      .where(
        and(
          eq(portalInvitation.id, invitationId),
          eq(portalInvitation.labOrganizationId, labOrganizationId),
          invitationTarget(target),
        ),
      )
      .limit(1),
  );
  if (!row) {
    throw notFound("portal_invitation_not_found", "Convite nao encontrado");
  }
  return row;
}

export async function cancelPortalInvitation(
  labOrganizationId: string,
  target: PortalAccessTarget,
  invitationId: string,
) {
  const found = await findPortalInvitationForTarget(
    labOrganizationId,
    target,
    invitationId,
  );
  if (found.status !== "pending") {
    throw invalid(
      "portal_invitation_not_pending",
      "Apenas convites pendentes podem ser cancelados",
    );
  }
  await orgDb(labOrganizationId).transaction((tx) =>
    tx
      .update(portalInvitation)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(portalInvitation.id, invitationId),
          eq(portalInvitation.labOrganizationId, labOrganizationId),
          eq(portalInvitation.status, "pending"),
        ),
      ),
  );
  return found;
}

export async function revokePortalAccess(params: {
  labOrganizationId: string;
  target: PortalAccessTarget;
  accessId: string;
  revokedByUserId: string;
}) {
  const accessId = Number.parseInt(params.accessId, 10);
  if (!Number.isInteger(accessId)) {
    throw notFound("portal_member_not_found", "Membro nao encontrado");
  }
  return orgDb(params.labOrganizationId).transaction(async (tx) => {
    const [revoked] = await tx
      .update(customerPortalAccess)
      .set({
        status: "revoked",
        revokedAt: new Date(),
        revokedByUserId: params.revokedByUserId,
      })
      .where(
        and(
          eq(customerPortalAccess.id, accessId),
          eq(customerPortalAccess.labOrganizationId, params.labOrganizationId),
          eq(customerPortalAccess.status, "active"),
          accessTarget(params.target),
        ),
      )
      .returning({ portalUserId: customerPortalAccess.portalUserId });
    if (!revoked) {
      throw notFound("portal_member_not_found", "Membro nao encontrado");
    }
    const [person] = await tx
      .select({ name: portalUser.name, email: portalUser.email })
      .from(portalUser)
      .where(eq(portalUser.id, revoked.portalUserId))
      .limit(1);
    return { name: person?.name ?? "", email: person?.email ?? "" };
  });
}

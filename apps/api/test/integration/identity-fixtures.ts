import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  member,
  organization,
  customerPortalAccess,
  portalInvitation,
  portalUser,
  portalVerification,
  session as authSession,
  user,
  verification,
} from "@calibra-facil/db/schema";
import { createLabAuth, createPortalAuth } from "@calibra-facil/auth";
import { magicLinkVerificationIdentifier } from "@calibra-facil/auth/surfaces";
import { asApplicationRole } from "./application-role";
import { withStatusRepair } from "./state-fixtures";

const WEB = "http://localhost:5173";
const PORTAL = "http://localhost:5174";
const API = "http://localhost:3000";
export const NOW = new Date("2026-02-01T00:00:00.000Z");
export const FUTURE = new Date("2099-01-01T00:00:00.000Z");

export async function seedUser(id: string, email = `${id}@lab.test`) {
  await db.insert(user).values({ id, name: `User ${id}`, email });
  return { id, email };
}

export async function seedLab(
  orgId: string,
  type: "LAB" | "CLIENT" = "LAB",
  deletedAt: Date | null = null,
) {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: `Lab ${orgId}`,
      slug: orgId,
      createdAt: NOW,
      type,
      status: deletedAt ? "SUSPENDED" : "ACTIVE",
      ...(deletedAt
        ? {
            deletedAt,
            suspendedAt: deletedAt,
            suspensionReason: "test",
          }
        : {}),
    }),
  );
}

export async function seedMember(
  orgId: string,
  userId: string,
  createdAt: Date,
  role = "admin",
) {
  await db.insert(member).values({
    id: `m-${orgId}-${userId}`,
    organizationId: orgId,
    userId,
    role,
    createdAt,
  });
}

export async function seedMagicLinkToken(
  email: string,
  surface: "lab" | "portal" = "lab",
) {
  const token = randomBytes(24).toString("base64url");
  await db
    .insert(surface === "portal" ? portalVerification : verification)
    .values({
      id: randomBytes(8).toString("hex"),
      identifier: magicLinkVerificationIdentifier(token),
      value: JSON.stringify({ type: "magic-link", email, name: "" }),
      expiresAt: FUTURE,
    });
  return token;
}

function cookieHeaderOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function signInWithMagicLink(email: string): Promise<{
  cookie: string;
  status: number;
}> {
  const token = await seedMagicLinkToken(email);
  return asApplicationRole(async () => {
    const response = await createLabAuth().handler(
      new Request(
        `${API}/api/auth/lab/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(`${WEB}/dashboard`)}`,
      ),
    );
    return { cookie: cookieHeaderOf(response), status: response.status };
  });
}

export async function signInWithPortalMagicLink(email: string): Promise<{
  cookie: string;
  status: number;
}> {
  const token = await seedMagicLinkToken(email, "portal");
  return asApplicationRole(async () => {
    const response = await createPortalAuth().handler(
      new Request(
        `${API}/api/auth/portal/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(`${PORTAL}/`)}`,
      ),
    );
    return { cookie: cookieHeaderOf(response), status: response.status };
  });
}

export async function sessionRowFor(userId: string) {
  const [row] = await db
    .select()
    .from(authSession)
    .where(eq(authSession.userId, userId));
  return row;
}

export async function seedPortalUser(id: string, email: string) {
  await db.insert(portalUser).values({
    id,
    name: `Portal ${id}`,
    email: email.toLowerCase(),
    emailVerified: true,
  });
  await db.insert(user).values({
    id,
    name: `Portal ${id}`,
    email: `${id}@portal-actor.invalid`,
    emailVerified: true,
  });
  return { id, email: email.toLowerCase() };
}

export async function seedPortalInvitation(params: {
  id: string;
  labOrganizationId: string;
  email: string;
  invitedByUserId: string;
  customerId?: number;
  customerGroupId?: number;
}) {
  await db.insert(portalInvitation).values({
    id: params.id,
    labOrganizationId: params.labOrganizationId,
    customerId: params.customerId ?? null,
    customerGroupId: params.customerGroupId ?? null,
    email: params.email.toLowerCase(),
    status: "pending",
    expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    invitedByUserId: params.invitedByUserId,
  });
}

export async function seedPortalAccess(params: {
  labOrganizationId: string;
  portalUserId: string;
  customerId?: number;
  customerGroupId?: number;
}) {
  const [row] = await db
    .insert(customerPortalAccess)
    .values({
      labOrganizationId: params.labOrganizationId,
      portalUserId: params.portalUserId,
      customerId: params.customerId ?? null,
      customerGroupId: params.customerGroupId ?? null,
      status: "active",
      acceptedAt: NOW,
    })
    .returning({ id: customerPortalAccess.id });
  if (!row) throw new Error("seedPortalAccess: no row");
  return row.id;
}

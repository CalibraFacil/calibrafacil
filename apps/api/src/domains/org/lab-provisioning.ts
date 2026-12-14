import { slugify } from "@calibra-facil/shared/text";
import { getCountryProfile } from "@calibra-facil/shared/country";
import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { createLabAuth, provisionOrganization } from "@calibra-facil/auth";
import { db } from "@calibra-facil/db";
import {
  member,
  organization,
  user as userTable,
} from "@calibra-facil/db/schema";

import {
  authErrorSignals,
  userCreateErrorWasDuplicate,
} from "./auth-user-errors";
import { orgDb } from "../../lib/org-db";
import { syncLegacyIdentifier } from "../../lib/party-identifiers";
import { removeLabOrganization } from "./records-retention";
import { toRecord } from "@calibra-facil/shared/record";
import { reportServerError } from "../../lib/observability";

function platformUserFromUnknown(value: unknown) {
  const candidate = toRecord(value);
  const nested = toRecord(candidate.user);
  const user = Object.keys(nested).length > 0 ? nested : candidate;
  if (
    typeof user.id !== "string" ||
    typeof user.email !== "string" ||
    typeof user.name !== "string"
  ) {
    throw new HTTPException(502, {
      message: "Auth returned an invalid user payload",
    });
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

function labSlugCandidate(
  input: { name: string; slug?: string },
  suffix: number,
) {
  const baseSlug = slugify(input.slug ?? input.name) || "laboratorio";
  return suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
}

function labOrganizationCreateErrorWasSlugConflict(error: unknown) {
  const { status, message } = authErrorSignals(error);

  return (
    (status === 409 && (!message || message.includes("slug"))) ||
    (message.includes("slug") &&
      (message.includes("already") ||
        message.includes("duplicate") ||
        message.includes("taken") ||
        message.includes("unique")))
  );
}

export type LabProvisioningOrganization = {
  name: string;
  slug?: string;
  cnpj?: string;
  phone?: string;
  email?: string;
  country?: string;
  currency?: string;
  timeZone?: string;
};

export function labCountryDefaults(lab: LabProvisioningOrganization): {
  country?: string;
  currency?: string;
  timeZone?: string;
} {
  if (!lab.country) {
    return {
      ...(lab.currency ? { currency: lab.currency } : {}),
      ...(lab.timeZone ? { timeZone: lab.timeZone } : {}),
    };
  }
  const defaults = getCountryProfile(lab.country).defaults;
  const timeZone = lab.timeZone ?? defaults.timeZones[0];
  const currency = lab.currency ?? (defaults.currency || undefined);
  return {
    country: lab.country,
    ...(currency ? { currency } : {}),
    ...(timeZone ? { timeZone } : {}),
  };
}

export async function createLabOrganizationWithUniqueSlug(input: {
  auth: ReturnType<typeof createLabAuth>;
  lab: LabProvisioningOrganization;
  ownerUserId: string;
  ownerEmail: string;
}) {
  const countryDefaults = labCountryDefaults(input.lab);
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const resolvedSlug = labSlugCandidate(input.lab, attempt);
    // oxlint-disable-next-line no-await-in-loop
    const existing = await db.query.organization.findFirst({
      where: eq(organization.slug, resolvedSlug),
    });

    if (existing) {
      continue;
    }

    try {
      // oxlint-disable-next-line no-await-in-loop
      const orgResult = await provisionOrganization(
        {
          type: "LAB",
          cnpj: input.lab.cnpj ?? "",
          phone: input.lab.phone ?? "",
          email: input.lab.email ?? input.ownerEmail,
          ...(countryDefaults.country
            ? { country: countryDefaults.country }
            : {}),
          ...(countryDefaults.timeZone
            ? { timeZone: countryDefaults.timeZone }
            : {}),
        },
        () =>
          input.auth.api.createOrganization({
            body: {
              name: input.lab.name,
              slug: resolvedSlug,
              userId: input.ownerUserId,
              keepCurrentActiveOrganization: true,
            },
          }),
      );
      const org = toRecord(orgResult);

      if (typeof org.id !== "string") {
        throw new HTTPException(502, {
          message: "Lab auth returned an invalid organization payload",
        });
      }

      const organizationId = org.id;
      const currency = countryDefaults.currency;
      if (currency) {
        // oxlint-disable-next-line no-await-in-loop
        await orgDb(organizationId).transaction((lab) =>
          lab
            .update(organization)
            .set({ currency })
            .where(eq(organization.id, organizationId)),
        );
      }

      return {
        id: org.id,
        slug: resolvedSlug,
      };
    } catch (error) {
      if (!labOrganizationCreateErrorWasSlugConflict(error)) {
        throw error;
      }
    }
  }

  throw new HTTPException(409, {
    message: "Não foi possível gerar um slug disponível para o laboratório",
  });
}

async function findLabProvisioningUser(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await db.query.user.findFirst({
    where: eq(sql<string>`lower(${userTable.email})`, normalizedEmail),
  });

  if (!existing) return null;

  return {
    id: existing.id,
    name: existing.name,
    email: existing.email,
  };
}

export async function ensureLabProvisioningUser(input: {
  name: string;
  email: string;
}) {
  const existing = await findLabProvisioningUser(input.email);

  if (existing) {
    return {
      created: false,
      user: existing,
    };
  }

  const auth = createLabAuth();

  try {
    const createdUser = await auth.api.createUser({
      body: {
        name: input.name,
        email: input.email,
        password: randomBytes(24).toString("base64url"),
        role: "user",
      },
    });

    return {
      created: true,
      user: platformUserFromUnknown(createdUser),
    };
  } catch (error) {
    if (!userCreateErrorWasDuplicate(error)) {
      throw error;
    }

    const reloaded = await findLabProvisioningUser(input.email);
    if (!reloaded) {
      throw error;
    }

    return {
      created: false,
      user: reloaded,
    };
  }
}

async function ensureOwnerMembership(input: {
  organizationId: string;
  userId: string;
}) {
  return orgDb(input.organizationId).transaction(async (lab) => {
    const [existing] = await lab
      .select()
      .from(member)
      .where(
        and(
          eq(member.organizationId, input.organizationId),
          eq(member.userId, input.userId),
        ),
      )
      .limit(1);

    if (!existing) {
      await lab.insert(member).values({
        id: randomBytes(16).toString("hex"),
        organizationId: input.organizationId,
        userId: input.userId,
        role: "owner",
        createdAt: new Date(),
      });
      return "created" as const;
    }

    if (existing.role !== "owner") {
      await lab
        .update(member)
        .set({ role: "owner" })
        .where(eq(member.id, existing.id));
      return "promoted" as const;
    }

    return "existing" as const;
  });
}

export async function cleanupFailedLabProvisioning(params: {
  organizationId?: string | null;
}) {
  try {
    if (params.organizationId) {
      await removeLabOrganization({
        organizationId: params.organizationId,
        deletedBy: null,
        reason: "Provisionamento do laboratório falhou",
      });
    }
  } catch (error) {
    reportServerError(error, {
      surface: "lab-provisioning",
      tags: {
        step: "cleanup-failed-provisioning",
        organizationId: params.organizationId ?? "unknown",
      },
    });
  }
}

export type ProvisionedLabAccount = {
  organization: { id: string; slug: string; name: string };
  owner: { id: string; name: string; email: string };
  ownerCreated: boolean;
  membershipStatus: "created" | "promoted" | "existing";
};

export async function provisionLabAccount(input: {
  lab: LabProvisioningOrganization;
  owner: { name: string; email: string };
}): Promise<ProvisionedLabAccount> {
  const labAuth = createLabAuth();
  let createdOrganizationId: string | null = null;

  try {
    const owner = await ensureLabProvisioningUser(input.owner);

    const org = await createLabOrganizationWithUniqueSlug({
      auth: labAuth,
      lab: input.lab,
      ownerUserId: owner.user.id,
      ownerEmail: owner.user.email,
    });
    createdOrganizationId = org.id;

    const membershipStatus = await ensureOwnerMembership({
      organizationId: org.id,
      userId: owner.user.id,
    });

    const cnpj = input.lab.cnpj?.trim();
    if (cnpj) {
      await orgDb(org.id).transaction((lab) =>
        syncLegacyIdentifier(
          lab,
          { kind: "organization" },
          cnpj,
          owner.user.id,
        ),
      );
    }

    return {
      organization: { id: org.id, slug: org.slug, name: input.lab.name },
      owner: owner.user,
      ownerCreated: owner.created,
      membershipStatus,
    };
  } catch (error) {
    await cleanupFailedLabProvisioning({
      organizationId: createdOrganizationId,
    });
    throw error;
  }
}

import {
  resolveSigningProfile,
  SIGNING_PROFILE_TRAITS,
} from "@calibra-facil/shared/signing-profile";
import { and, eq, gt, gte, isNull } from "drizzle-orm";
import {
  labToday,
  resolveLabTimeZone,
} from "@calibra-facil/shared/calendar-date";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  calibrationMethod,
  customer,
  organization,
  organizationSigningCertificate,
  referenceStandard,
} from "@calibra-facil/db/schema";
import { getAddressFormat } from "@calibra-facil/shared/country";
import { orgDb } from "../../lib/org-db";
import { listPartyIdentifiers } from "../../lib/party-identifiers";

type ActivationStepId =
  | "organizationProfile"
  | "methodPublished"
  | "referenceStandard"
  | "signingCertificate"
  | "customer"
  | "firstCertificate";

export type ActivationChecklist = {
  steps: Array<{ id: ActivationStepId; done: boolean }>;
  complete: boolean;
};

async function exists(query: Promise<Array<{ id: unknown }>>) {
  const rows = await query;
  return rows.length > 0;
}

function present(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function organizationProfileIsComplete(
  row: {
    name: string | null;
    cnpj: string | null;
    email: string | null;
    phone: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    subdivision: string | null;
  },
  hasIdentifier: boolean,
) {
  const brazilian = row.country === null || row.country === "BR";
  const regionDone = brazilian
    ? present(row.state)
    : present(row.subdivision) ||
      present(row.state) ||
      getAddressFormat(row.country)?.subdivision?.required !== true;
  return (
    [row.name, row.email, row.phone, row.city].every(present) &&
    (present(row.cnpj) || (!brazilian && hasIdentifier)) &&
    regionDone
  );
}

export function getActivationChecklist(
  organizationId: string,
): Promise<ActivationChecklist> {
  return orgDb(organizationId).transaction((lab) =>
    buildActivationChecklist(lab, organizationId),
  );
}

async function buildActivationChecklist(
  db: OrgDb,
  organizationId: string,
): Promise<ActivationChecklist> {
  const [org] = await db
    .select({
      name: organization.name,
      cnpj: organization.cnpj,
      email: organization.email,
      phone: organization.phone,
      city: organization.city,
      state: organization.state,
      country: organization.country,
      subdivision: organization.subdivision,
      timeZone: organization.timeZone,
      signingProfile: organization.signingProfile,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const today = labToday(new Date(), resolveLabTimeZone(org?.timeZone));

  const [
    methodPublished,
    referenceStandardRegistered,
    signingCertificate,
    customerCreated,
    certificateIssued,
  ] = await Promise.all([
    exists(
      db
        .select({ id: calibrationMethod.id })
        .from(calibrationMethod)
        .where(
          and(
            eq(calibrationMethod.organizationId, organizationId),
            eq(calibrationMethod.status, "PUBLISHED"),
          ),
        )
        .limit(1),
    ),
    exists(
      db
        .select({ id: referenceStandard.id })
        .from(referenceStandard)
        .where(
          and(
            eq(referenceStandard.organizationId, organizationId),
            isNull(referenceStandard.deletedAt),
            eq(referenceStandard.status, "ACTIVE"),
            gte(referenceStandard.nextCalibrationDate, today),
          ),
        )
        .limit(1),
    ),
    exists(
      db
        .select({ id: organizationSigningCertificate.id })
        .from(organizationSigningCertificate)
        .where(
          and(
            eq(organizationSigningCertificate.organizationId, organizationId),
            eq(organizationSigningCertificate.isActive, true),
            eq(organizationSigningCertificate.isDefault, true),
            isNull(organizationSigningCertificate.revokedAt),
            gt(organizationSigningCertificate.validUntil, new Date()),
          ),
        )
        .limit(1),
    ),
    exists(
      db
        .select({ id: customer.id })
        .from(customer)
        .where(eq(customer.labOrganizationId, organizationId))
        .limit(1),
    ),
    exists(
      db
        .select({ id: calibrationJob.id })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.organizationId, organizationId),
            eq(calibrationJob.status, "APPROVED"),
          ),
        )
        .limit(1),
    ),
  ]);

  const steps: ActivationChecklist["steps"] = [
    {
      id: "organizationProfile",
      done: Boolean(
        org &&
        organizationProfileIsComplete(
          org,
          (await listPartyIdentifiers(db, { kind: "organization" })).length > 0,
        ),
      ),
    },
    { id: "methodPublished", done: methodPublished },
    { id: "referenceStandard", done: referenceStandardRegistered },
    {
      id: "signingCertificate",
      done:
        signingCertificate ||
        !SIGNING_PROFILE_TRAITS[
          resolveSigningProfile({
            country: org?.country ?? null,
            signingProfile: org?.signingProfile ?? null,
          })
        ].needsCertificate,
    },
    { id: "customer", done: customerCreated },
    { id: "firstCertificate", done: certificateIssued },
  ];

  return { steps, complete: steps.every((step) => step.done) };
}

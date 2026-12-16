import { createRouter } from "../../../server/router";
import { organizationProfileEndpoints } from "@calibra-facil/contracts";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import {
  billingDocument,
  issuedCertificateSnapshot,
  organization,
} from "@calibra-facil/db/schema";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { ISSUED_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import {
  COUNTRY_MODULES,
  type CountryModule,
} from "@calibra-facil/shared/country";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { writeComplianceAuditEvent } from "../../../lib/compliance-audit";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { addressColumns } from "../../../lib/party-address";
import {
  listPartyIdentifiers,
  replacePartyIdentifiers,
  type PartyIdentifierRecord,
} from "../../../lib/party-identifiers";
import { requestActor } from "../../../middleware/request-actor";
import {
  type AuthVariables,
  memberTimeZone,
  requireLabProtected,
  requireRole,
} from "../../../middleware/permission";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { mount } from "../../../lib/endpoint-mount";
import { syncPrimaryAccreditationFromProfile } from "../accreditations";

const PROFILE_COLUMNS = {
  accreditationNumber: organization.accreditationNumber,
  accreditationBodyCode: organization.accreditationBodyCode,
  accreditationBody: organization.accreditationBody,
  accreditationActive: organization.accreditationActive,
  accreditationValidFrom: organization.accreditationValidFrom,
  accreditationValidUntil: organization.accreditationValidUntil,
  street: organization.street,
  number: organization.number,
  complement: organization.complement,
  city: organization.city,
  phone: organization.phone,
  email: organization.email,
  website: organization.website,
  technicalManagerName: organization.technicalManagerName,
  technicalManagerTitle: organization.technicalManagerTitle,
  timeZone: organization.timeZone,
  paperSize: organization.paperSize,
  currency: organization.currency,
  country: organization.country,
  countryConfirmed: organization.countryConfirmed,
  enabledModules: organization.enabledModules,
  postalCode: organization.postalCode,
  subdivision: organization.subdivision,
  locality: organization.locality,
  cityCode: organization.cityCode,
  unitDetail: organization.unitDetail,
};

type ProfileField = keyof typeof PROFILE_COLUMNS;
type ProfileRow = {
  [Key in ProfileField]: (typeof organization.$inferSelect)[Key];
};

const TEXT_FIELDS = [
  "accreditationNumber",
  "accreditationBodyCode",
  "accreditationBody",
  "street",
  "number",
  "complement",
  "city",
  "phone",
  "email",
  "website",
  "technicalManagerName",
  "technicalManagerTitle",
  "cityCode",
  "unitDetail",
] as const satisfies readonly ProfileField[];

const CLAIM_FIELDS = [
  "country",
  "accreditationNumber",
  "accreditationBodyCode",
  "accreditationBody",
  "accreditationActive",
  "accreditationValidFrom",
  "accreditationValidUntil",
  "timeZone",
  "paperSize",
] as const satisfies readonly ProfileField[];

const COMPLIANCE_CLAIM_FIELDS = CLAIM_FIELDS.filter(
  (field) => field !== "timeZone" && field !== "paperSize",
);

const ACCREDITATION_FIELDS = [
  "accreditationNumber",
  "accreditationBodyCode",
  "accreditationBody",
  "accreditationActive",
  "accreditationValidFrom",
  "accreditationValidUntil",
] as const satisfies readonly ProfileField[];

const IDENTIFIERS_CLAIM = "identifiers";

function auditValue(value: Date | string | boolean | string[] | null) {
  return value instanceof Date ? value.toISOString() : value;
}

function orgNotFound() {
  return notFound("not_found", "Organização não encontrada");
}

function isoOrNull(value: Date | null) {
  return value ? value.toISOString() : null;
}

const KNOWN_MODULES: ReadonlySet<string> = new Set(COUNTRY_MODULES);

function isCountryModule(value: string): value is CountryModule {
  return KNOWN_MODULES.has(value);
}

function identifierClaim(records: readonly PartyIdentifierRecord[]) {
  return records.map((record) => ({
    scheme: record.scheme,
    value: record.value,
    isPrimary: record.isPrimary,
    validationState: record.validationState,
  }));
}

function identifierKey(records: readonly PartyIdentifierRecord[]): string {
  return records
    .map((record) => `${record.scheme}:${record.value}:${record.isPrimary}`)
    .sort()
    .join("|");
}

function sameIdentifiers(
  a: readonly PartyIdentifierRecord[],
  b: readonly PartyIdentifierRecord[],
): boolean {
  return identifierKey(a) === identifierKey(b);
}

function profileResponse(
  row: ProfileRow,
  identifiers: readonly PartyIdentifierRecord[],
  countryLocked: boolean,
) {
  return {
    ...row,
    countryLocked,
    accreditationValidFrom: isoOrNull(row.accreditationValidFrom),
    accreditationValidUntil: isoOrNull(row.accreditationValidUntil),
    enabledModules: row.enabledModules.filter(isCountryModule),
    identifiers: [...identifiers],
  };
}

async function loadProfileRow(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<ProfileRow> {
  const [row] = await o
    .select(PROFILE_COLUMNS)
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row) throw orgNotFound();
  return row;
}

export async function labHasIssuedDocuments(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<boolean> {
  const [certificate] = await o
    .select({ id: issuedCertificateSnapshot.id })
    .from(issuedCertificateSnapshot)
    .where(eq(issuedCertificateSnapshot.organizationId, organizationId))
    .limit(1);
  if (certificate) return true;
  const [billing] = await o
    .select({ id: billingDocument.id })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        or(
          inArray(billingDocument.status, ISSUED_BILLING_DOCUMENT_STATUSES),
          isNotNull(billingDocument.issueDate),
        ),
      ),
    )
    .limit(1);
  return Boolean(billing);
}

function countryLockedError() {
  return conflict(
    "country_locked",
    "O país do laboratório não pode mais ser alterado aqui porque já há certificado ou documento de cobrança emitido. A mudança é feita pelo suporte, e os documentos já emitidos mantêm os dados com que foram emitidos.",
  );
}

const PREFIX = "/api/organization";

export const organizationProfileRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  organizationProfileRouter,
  PREFIX,
  organizationProfileEndpoints.get,
  [...requireLabProtected],
  async (c) => {
    const organizationId = c.get("member").organizationId;
    return orgDb(organizationId).transaction(async (o) => {
      const row = await loadProfileRow(o, organizationId);
      const identifiers = await listPartyIdentifiers(o, {
        kind: "organization",
      });
      return profileResponse(
        row,
        identifiers,
        await labHasIssuedDocuments(o, organizationId),
      );
    });
  },
);

mount(
  organizationProfileRouter,
  PREFIX,
  organizationProfileEndpoints.update,
  [requireRole(["admin", "owner"])],
  async (c, { body }) => {
    const member = c.get("member");
    const input = body;

    const set: Partial<typeof organization.$inferInsert> = {};
    for (const key of TEXT_FIELDS) {
      const value = input[key];
      if (value !== undefined) set[key] = value;
    }
    if (input.accreditationActive !== undefined) {
      set.accreditationActive = input.accreditationActive;
    }
    if (input.timeZone !== undefined) set.timeZone = input.timeZone;
    if (input.paperSize !== undefined) set.paperSize = input.paperSize ?? null;
    const boundZone = input.timeZone ?? memberTimeZone(member);
    if (input.accreditationValidFrom !== undefined) {
      set.accreditationValidFrom = calendarDateFromInput(
        input.accreditationValidFrom,
        boundZone,
      );
    }
    if (input.accreditationValidUntil !== undefined) {
      set.accreditationValidUntil = calendarDateFromInput(
        input.accreditationValidUntil,
        boundZone,
      );
    }
    if (input.country !== undefined) {
      set.country = input.country;
      set.countryConfirmed = true;
    }
    if (input.confirmCountry === true) set.countryConfirmed = true;
    if (input.enabledModules !== undefined) {
      set.enabledModules = [...input.enabledModules];
    }

    const outcome = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const before = await loadProfileRow(ctx.o, member.organizationId);
        const identifiersBefore = await listPartyIdentifiers(ctx.o, {
          kind: "organization",
        });

        Object.assign(
          set,
          addressColumns({
            postalCode: input.postalCode,
            locality: input.locality,
            subdivision: input.subdivision,
          }),
        );

        const locked = await labHasIssuedDocuments(
          ctx.o,
          member.organizationId,
        );
        if (
          locked &&
          input.country !== undefined &&
          input.country !== (before.country ?? "BR")
        ) {
          throw countryLockedError();
        }

        let identifiersAfter = identifiersBefore;
        if (input.identifiers !== undefined) {
          identifiersAfter = await replacePartyIdentifiers(
            ctx.o,
            { kind: "organization" },
            input.identifiers,
            ctx.actor.userId,
          );
        }
        const identifiersChanged = !sameIdentifiers(
          identifiersBefore,
          identifiersAfter,
        );

        const fields = Object.keys(set).filter(
          (key): key is ProfileField => key in PROFILE_COLUMNS,
        );
        if (fields.length === 0 && !identifiersChanged) {
          return { row: before, identifiers: identifiersAfter, locked };
        }

        const from =
          set.accreditationValidFrom === undefined
            ? before.accreditationValidFrom
            : set.accreditationValidFrom;
        const until =
          set.accreditationValidUntil === undefined
            ? before.accreditationValidUntil
            : set.accreditationValidUntil;
        if (from && until && from.getTime() > until.getTime()) {
          throw invalid(
            "invalid_request",
            "O início da vigência não pode ser posterior ao fim",
          );
        }

        const after =
          fields.length === 0
            ? before
            : (
                await ctx.o
                  .update(organization)
                  .set(set)
                  .where(eq(organization.id, member.organizationId))
                  .returning(PROFILE_COLUMNS)
              )[0];
        if (!after) throw orgNotFound();

        if (ACCREDITATION_FIELDS.some((field) => fields.includes(field))) {
          await syncPrimaryAccreditationFromProfile(
            ctx.o,
            member.organizationId,
            after,
            ctx.actor.userId,
          );
        }

        const auditFields: string[] = identifiersChanged
          ? [...fields, IDENTIFIERS_CLAIM]
          : fields;
        const identifierClaims = identifiersChanged
          ? [
              {
                field: IDENTIFIERS_CLAIM,
                from: identifierClaim(identifiersBefore),
                to: identifierClaim(identifiersAfter),
              },
            ]
          : [];

        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.profile.updated",
            entityType: "organization",
            entityId: member.organizationId,
            details: {
              fields: auditFields,
              claims: [
                ...CLAIM_FIELDS.filter((field) => fields.includes(field)).map(
                  (field) => ({
                    field,
                    from: auditValue(before[field]),
                    to: auditValue(after[field]),
                  }),
                ),
                ...identifierClaims,
              ],
            },
          },
          ctx.o,
        );

        const changedClaims = COMPLIANCE_CLAIM_FIELDS.filter((field) =>
          fields.includes(field),
        );
        if (changedClaims.length > 0 || identifiersChanged) {
          await writeComplianceAuditEvent(
            {
              organizationId: member.organizationId,
              action: "accreditation.profile_changed",
              entityType: "organization",
              entityId: member.organizationId,
              changes: {
                fields: identifiersChanged
                  ? [...changedClaims, IDENTIFIERS_CLAIM]
                  : changedClaims,
                before: {
                  ...Object.fromEntries(
                    changedClaims.map((field) => [
                      field,
                      auditValue(before[field]),
                    ]),
                  ),
                  ...(identifiersChanged
                    ? { identifiers: identifierClaim(identifiersBefore) }
                    : {}),
                },
                after: {
                  ...Object.fromEntries(
                    changedClaims.map((field) => [
                      field,
                      auditValue(after[field]),
                    ]),
                  ),
                  ...(identifiersChanged
                    ? { identifiers: identifierClaim(identifiersAfter) }
                    : {}),
                },
              },
              performedBy: ctx.actor.userId,
              ipAddress: c.req.header("x-forwarded-for") ?? null,
            },
            ctx.o,
          );
        }
        return { row: after, identifiers: identifiersAfter, locked };
      },
    );

    return profileResponse(outcome.row, outcome.identifiers, outcome.locked);
  },
);

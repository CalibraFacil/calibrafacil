import { and, eq, isNull, ne } from "drizzle-orm";
import { financeEndpoints } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  organization,
  organizationTaxRegistration,
} from "@calibra-facil/db/schema";
import {
  allowedTaxTypes,
  applicableMentionKeys,
  defaultLegalMention,
  effectiveTaxCountry,
  normalizeRatePercent,
} from "@calibra-facil/shared/tax";
import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import type { AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { loadLabTaxRegistrations } from "../billing-taxes";
import {
  einvoiceFormatsForCountry,
  isValidIban,
} from "@calibra-facil/einvoice";

const PREFIX = "/api/finance/tax-settings";

export const financeTaxSettingsRouter = createRouter<{
  Variables: AuthVariables;
}>();

async function readTaxSettings(o: OrgDb, organizationId: string) {
  const [lab] = await o
    .select({
      country: organization.country,
      billingMentions: organization.billingMentions,
      paymentIban: organization.paymentIban,
      paymentBic: organization.paymentBic,
      paymentAccountName: organization.paymentAccountName,
      einvoiceEndpoint: organization.einvoiceEndpoint,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!lab) throw notFound("not_found", "Organização não encontrada");
  const country = effectiveTaxCountry(lab.country);
  const registrations = await loadLabTaxRegistrations(o);
  const overrides = lab.billingMentions ?? {};
  return {
    country,
    registrations: registrations.map((row) => ({
      id: row.id,
      country: row.country,
      subdivision: row.subdivision,
      taxType: row.taxType,
      registrationNumber: row.registrationNumber,
      ratePercent: row.ratePercent,
      appliesToCalibration: row.appliesToCalibration,
    })),
    mentions: applicableMentionKeys(country).map((key) => ({
      key,
      defaultText: defaultLegalMention(key, country)?.text ?? "",
      text: overrides[key]?.trim() || null,
    })),
    einvoice: {
      formats: [...einvoiceFormatsForCountry(lab.country)],
      paymentIban: lab.paymentIban,
      paymentBic: lab.paymentBic,
      paymentAccountName: lab.paymentAccountName,
      einvoiceEndpoint: lab.einvoiceEndpoint,
    },
  };
}

type RegistrationInput = {
  country: string;
  subdivision: string | null;
  taxType: (typeof organizationTaxRegistration.$inferInsert)["taxType"];
  registrationNumber: string | null;
  ratePercent: string | null;
  appliesToCalibration: boolean;
};

function checkRegistration(input: RegistrationInput): RegistrationInput {
  if (!allowedTaxTypes(input.country).includes(input.taxType)) {
    throw invalid(
      "tax_registration_type_not_allowed",
      `${input.taxType} não se aplica a ${input.country}`,
    );
  }
  if (input.subdivision && !input.subdivision.startsWith(`${input.country}-`)) {
    throw invalid(
      "tax_registration_subdivision_mismatch",
      "A região precisa pertencer ao país do registro",
    );
  }
  if (input.taxType === "US_SALES_TAX" && !input.subdivision) {
    throw invalid(
      "tax_registration_state_required",
      "Informe o estado do registro de imposto sobre vendas",
    );
  }
  return {
    ...input,
    registrationNumber: input.registrationNumber?.trim() || null,
    ratePercent:
      input.ratePercent === null
        ? null
        : normalizeRatePercent(input.ratePercent),
  };
}

async function assertNoDuplicate(
  o: OrgDb,
  input: RegistrationInput,
  exceptId: number | null,
) {
  const [existing] = await o
    .select({ id: organizationTaxRegistration.id })
    .from(organizationTaxRegistration)
    .where(
      and(
        eq(organizationTaxRegistration.country, input.country),
        input.subdivision
          ? eq(organizationTaxRegistration.subdivision, input.subdivision)
          : isNull(organizationTaxRegistration.subdivision),
        eq(organizationTaxRegistration.taxType, input.taxType),
        exceptId === null
          ? undefined
          : ne(organizationTaxRegistration.id, exceptId),
      ),
    )
    .limit(1);
  if (existing) {
    throw conflict(
      "tax_registration_duplicate",
      "Já existe um registro para esse imposto nessa região",
    );
  }
}

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.getTaxSettings,
  async (c) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      readTaxSettings(o, member.organizationId),
    );
    return { data };
  },
);

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.updateBillingMentions,
  async (c, { body }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [lab] = await ctx.o
          .select({ billingMentions: organization.billingMentions })
          .from(organization)
          .where(eq(organization.id, member.organizationId))
          .limit(1);
        const next: Record<string, string> = {
          ...lab?.billingMentions,
        };
        for (const [key, text] of Object.entries(body.mentions)) {
          if (text?.trim()) next[key] = text.trim();
          else delete next[key];
        }
        await ctx.o
          .update(organization)
          .set({ billingMentions: next })
          .where(eq(organization.id, member.organizationId));
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.billing_mentions.updated",
            entityType: "organization",
            entityId: member.organizationId,
            details: { from: lab?.billingMentions ?? {}, to: next },
          },
          ctx.o,
        );
        return readTaxSettings(ctx.o, member.organizationId);
      },
    );
    return { data };
  },
);

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.updateEInvoiceSettings,
  async (c, { body }) => {
    const member = c.get("member");
    const paymentIban = body.paymentIban || null;
    if (paymentIban && !isValidIban(paymentIban)) {
      throw invalid(
        "einvoice_iban_invalid",
        "O IBAN não confere: verifique os dígitos",
      );
    }
    const next = {
      paymentIban,
      paymentBic: body.paymentBic || null,
      paymentAccountName: body.paymentAccountName?.trim() || null,
      einvoiceEndpoint: body.einvoiceEndpoint?.trim() || null,
    };
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [lab] = await ctx.o
          .select({
            paymentIban: organization.paymentIban,
            paymentBic: organization.paymentBic,
            paymentAccountName: organization.paymentAccountName,
            einvoiceEndpoint: organization.einvoiceEndpoint,
          })
          .from(organization)
          .where(eq(organization.id, member.organizationId))
          .limit(1);
        await ctx.o
          .update(organization)
          .set(next)
          .where(eq(organization.id, member.organizationId));
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.einvoice_settings.updated",
            entityType: "organization",
            entityId: member.organizationId,
            details: { from: lab ?? null, to: next },
          },
          ctx.o,
        );
        return readTaxSettings(ctx.o, member.organizationId);
      },
    );
    return { data };
  },
);

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.createTaxRegistration,
  async (c, { body }) => {
    const member = c.get("member");
    const input = checkRegistration(body);
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await assertNoDuplicate(ctx.o, input, null);
        const [created] = await ctx.o
          .insert(organizationTaxRegistration)
          .values({
            organizationId: member.organizationId,
            ...input,
            createdBy: ctx.actor.userId,
          })
          .returning({ id: organizationTaxRegistration.id });
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.tax_registration.created",
            entityType: "organization_tax_registration",
            entityId: String(created?.id ?? ""),
            details: { ...input },
          },
          ctx.o,
        );
        return readTaxSettings(ctx.o, member.organizationId);
      },
    );
    return { data };
  },
);

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.updateTaxRegistration,
  async (c, { params, body }) => {
    const member = c.get("member");
    const input = checkRegistration(body);
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await assertNoDuplicate(ctx.o, input, params.id);
        const updated = await ctx.o
          .update(organizationTaxRegistration)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(organizationTaxRegistration.id, params.id))
          .returning({ id: organizationTaxRegistration.id });
        if (updated.length === 0) {
          throw notFound(
            "tax_registration_not_found",
            "Registro fiscal não encontrado",
          );
        }
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.tax_registration.updated",
            entityType: "organization_tax_registration",
            entityId: String(params.id),
            details: { ...input },
          },
          ctx.o,
        );
        return readTaxSettings(ctx.o, member.organizationId);
      },
    );
    return { data };
  },
);

mount(
  financeTaxSettingsRouter,
  PREFIX,
  financeEndpoints.deleteTaxRegistration,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const removed = await ctx.o
          .delete(organizationTaxRegistration)
          .where(eq(organizationTaxRegistration.id, params.id))
          .returning({
            id: organizationTaxRegistration.id,
            country: organizationTaxRegistration.country,
            subdivision: organizationTaxRegistration.subdivision,
            taxType: organizationTaxRegistration.taxType,
          });
        if (removed.length === 0) {
          throw notFound(
            "tax_registration_not_found",
            "Registro fiscal não encontrado",
          );
        }
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.tax_registration.deleted",
            entityType: "organization_tax_registration",
            entityId: String(params.id),
            details: { ...removed[0] },
          },
          ctx.o,
        );
        return readTaxSettings(ctx.o, member.organizationId);
      },
    );
    return { data };
  },
);

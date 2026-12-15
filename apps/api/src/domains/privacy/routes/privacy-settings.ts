import { privacyEndpoints } from "@calibra-facil/contracts";
import { organization, retentionPolicy } from "@calibra-facil/db/schema";
import {
  renderDpaHtml,
  renderPrivacyNoticeTemplate,
  renderSubprocessorsHtml,
} from "@calibra-facil/documents";
import { sweepOrganizationInTransaction } from "@calibra-facil/jobs-core/retention-sweep";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  canSweepAlter,
  checkRetentionOverride,
  getPrivacyProfile,
  marketingDecision,
  privacyLawName,
  RETENTION_RECORD_CLASSES,
} from "@calibra-facil/shared/country/privacy";
import { eq } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { invalid } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  memberTimeZone,
  type AuthVariables,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import {
  labAddress,
  labIdentifierLines,
  loadLabPrivacy,
  loadPrivacySettings,
  loadRetentionPolicies,
  retentionSetting,
} from "../privacy-settings";
import { detectSubprocessors } from "../subprocessors";

const PREFIX = "/api/privacy";

export const privacySettingsRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(privacySettingsRouter, PREFIX, privacyEndpoints.settings, async (c) => {
  const organizationId = c.get("member").organizationId;
  return orgDb(organizationId).transaction((o) =>
    loadPrivacySettings(o, organizationId),
  );
});

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.updateOfficer,
  async (c, { body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      await ctx.o
        .update(organization)
        .set({
          privacyOfficerName: body.name,
          privacyOfficerTitle: body.title,
          privacyOfficerEmail: body.email,
          privacyOfficerPhone: body.phone,
        })
        .where(eq(organization.id, ctx.org));
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "privacy.officer.update",
          entityType: "organization",
          entityId: ctx.org,
          details: {
            filled: Object.entries(body)
              .filter(([, v]) => v)
              .map(([k]) => k),
          },
        },
        ctx.o,
      );
      return body;
    });
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.updateNotice,
  async (c, { body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const updatedAt = new Date();
      await ctx.o
        .update(organization)
        .set({ privacyNotice: body.text, privacyNoticeUpdatedAt: updatedAt })
        .where(eq(organization.id, ctx.org));
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "privacy.notice.update",
          entityType: "organization",
          entityId: ctx.org,
          details: { length: body.text?.length ?? 0 },
        },
        ctx.o,
      );
      return { text: body.text, updatedAt: updatedAt.toISOString() };
    });
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.noticeTemplate,
  async (c, { query }) => {
    const organizationId = c.get("member").organizationId;
    const lab = await orgDb(organizationId).transaction((o) =>
      loadLabPrivacy(o, organizationId),
    );
    const profile = getPrivacyProfile(lab.country);
    const contact =
      [lab.privacyOfficerName, lab.privacyOfficerEmail ?? lab.email]
        .filter(Boolean)
        .join(", ") || "[e-mail]";
    const text = renderPrivacyNoticeTemplate(
      {
        labName: lab.name,
        address: labAddress(lab) ?? "[endereço]",
        contact,
        authority: profile.authority || "[autoridade]",
        lawName: privacyLawName(lab.country, lab.subdivision),
        marketingOptIn: !marketingDecision(
          lab.country,
          { status: null, basis: null, recordedAt: null },
          new Date(),
        ).allowed,
      },
      query.language,
    );
    return { text };
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.updateRetention,
  async (c, { params, body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const lab = await loadLabPrivacy(ctx.o, ctx.org);
      const check = checkRetentionOverride(
        lab.country,
        params.recordClass,
        body.years,
      );
      if (!check.ok) {
        throw invalid(
          "retention_below_minimum",
          `O prazo mínimo para este tipo de registro é de ${check.minimumYears} anos.`,
        );
      }
      const sweepEnabled =
        body.sweepEnabled && canSweepAlter(params.recordClass);
      const values = {
        organizationId: ctx.org,
        recordClass: params.recordClass,
        years: body.years,
        sweepEnabled,
        updatedByUserId: ctx.actor.userId,
      };
      await ctx.o
        .insert(retentionPolicy)
        .values(values)
        .onConflictDoUpdate({
          target: [retentionPolicy.organizationId, retentionPolicy.recordClass],
          set: {
            years: body.years,
            sweepEnabled,
            updatedByUserId: ctx.actor.userId,
            updatedAt: new Date(),
          },
        });
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "retention.policy.update",
          entityType: "retention_policy",
          entityId: params.recordClass,
          details: {
            recordClass: params.recordClass,
            years: body.years,
            sweepEnabled,
          },
        },
        ctx.o,
      );
      const policies = await loadRetentionPolicies(ctx.o);
      return retentionSetting(
        lab.country,
        params.recordClass,
        policies.find((policy) => policy.recordClass === params.recordClass),
      );
    });
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.runRetentionReport,
  async (c) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const run = await sweepOrganizationInTransaction(ctx.tx, ctx.org, {
        mode: "report",
        now: new Date(),
        triggeredByUserId: ctx.actor.userId,
      });
      return {
        mode: "report" as const,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt.toISOString(),
        classes: run.classes,
      };
    });
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.subprocessors,
  async (c) => {
    const organizationId = c.get("member").organizationId;
    const subprocessors = await orgDb(organizationId).transaction((o) =>
      detectSubprocessors(o),
    );
    return { subprocessors };
  },
);

mount(
  privacySettingsRouter,
  PREFIX,
  privacyEndpoints.document,
  async (c, { params, query }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const lab = await loadLabPrivacy(ctx.o, ctx.org);
      const subprocessors = await detectSubprocessors(ctx.o);
      const policies = await loadRetentionPolicies(ctx.o);
      const identifiers = await labIdentifierLines(ctx.o, lab);
      const input = {
        lab: {
          name: lab.name,
          address: labAddress(lab),
          identifiers,
        },
        officer: {
          name: lab.privacyOfficerName,
          title: lab.privacyOfficerTitle,
          email: lab.privacyOfficerEmail,
          phone: lab.privacyOfficerPhone,
        },
        lawName: privacyLawName(lab.country, lab.subdivision),
        subprocessors,
        retention: RETENTION_RECORD_CLASSES.map((recordClass) => {
          const setting = retentionSetting(
            lab.country,
            recordClass,
            policies.find((policy) => policy.recordClass === recordClass),
          );
          return {
            recordClass,
            years: setting.effectiveYears,
            minimumYears: setting.minimum?.years ?? null,
            basis: setting.basis,
          };
        }),
        generatedOn: calendarDateKey(new Date(), memberTimeZone(member)),
      };
      const html =
        params.document === "dpa"
          ? renderDpaHtml(input, query.language)
          : renderSubprocessorsHtml(input, query.language);
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "privacy.document.generate",
          entityType: "organization",
          entityId: ctx.org,
          details: { document: params.document, language: query.language },
        },
        ctx.o,
      );
      return {
        fileName: `${params.document}-${query.language}.html`,
        language: query.language,
        html,
      };
    });
  },
);

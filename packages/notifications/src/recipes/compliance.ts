import {
  accreditedScopeLine,
  customer,
  asset,
  referenceStandard,
  organizationSigningCertificate,
  organizationUnit,
  ptPlanItem,
} from "@calibra-facil/db/schema";
import { readPrimaryAccreditation } from "@calibra-facil/db/primary-accreditation";
import { eq, and } from "drizzle-orm";
import {
  accreditationBodyName,
  accreditationUsesSeal,
  quantityKindLabelPt,
} from "@calibra-facil/shared";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { inOrg } from "../lab-scope";
import { getDaysRemaining, getLabTimeZone, adminsAndOwners } from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

export const complianceRecipes = {
  async *ASSET_DUE_FOR_RECALIBRATION({ assetId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [assetData] = await inOrg(organizationId, (o) =>
      o
        .select({
          name: asset.name,
          serialNumber: asset.serialNumber,
          tag: asset.tag,
          nextCalibrationDate: asset.nextCalibrationDate,
          customerId: asset.customerId,
        })
        .from(asset)
        .where(eq(asset.id, assetId))
        .limit(1),
    );

    if (!assetData?.nextCalibrationDate) return;

    const [customerData] = await inOrg(organizationId, (o) =>
      o
        .select({ name: customer.name })
        .from(customer)
        .where(eq(customer.id, assetData.customerId))
        .limit(1),
    );

    const daysRemaining = getDaysRemaining(
      assetData.nextCalibrationDate,
      timeZone,
    );
    const dueDate = calendarDateKey(assetData.nextCalibrationDate, timeZone);
    const assetIdentifier =
      assetData.tag || assetData.serialNumber || assetData.name;
    const itemName = customerData
      ? `${assetData.name} (${customerData.name})`
      : assetData.name;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ASSET_DUE_FOR_RECALIBRATION",
        priority: daysRemaining <= 3 ? "HIGH" : "MEDIUM",
        content: {
          key: "asset.recalibration_due",
          assetIdentifier,
          daysRemaining,
          dueDate: calendarDateKey(assetData.nextCalibrationDate, timeZone),
        },
        relatedEntity: {
          entityType: "asset",
          entityId: assetId,
        },
        actionUrl: await recordPath(organizationId, "assets", assetId),
        emailContext: {
          type: "compliance",
          data: {
            itemName,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },

  async *ASSET_DUE_FOR_LEGAL_VERIFICATION({ assetId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [assetData] = await inOrg(organizationId, (o) =>
      o
        .select({
          name: asset.name,
          serialNumber: asset.serialNumber,
          tag: asset.tag,
          metrologyRegime: asset.metrologyRegime,
          nextLegalVerificationDate: asset.nextLegalVerificationDate,
          regulatedInterval: asset.regulatedInterval,
          customerId: asset.customerId,
        })
        .from(asset)
        .where(eq(asset.id, assetId))
        .limit(1),
    );

    if (assetData?.metrologyRegime !== "LEGAL") return;
    if (!assetData.nextLegalVerificationDate) return;

    const regulated = assetData.regulatedInterval;
    const operationalizedByDelegate =
      regulated?.operationalizedByDelegate === true;
    const regulationRefValue = regulated?.regulationReference;
    const regulationReference =
      typeof regulationRefValue === "string" ? regulationRefValue : null;

    const [customerData] = await inOrg(organizationId, (o) =>
      o
        .select({ name: customer.name })
        .from(customer)
        .where(eq(customer.id, assetData.customerId))
        .limit(1),
    );

    const daysRemaining = getDaysRemaining(
      assetData.nextLegalVerificationDate,
      timeZone,
    );
    const dueDate = calendarDateKey(
      assetData.nextLegalVerificationDate,
      timeZone,
    );
    const assetIdentifier =
      assetData.tag || assetData.serialNumber || assetData.name;
    const itemName = customerData
      ? `${assetData.name} (${customerData.name})`
      : assetData.name;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        priority: daysRemaining <= 3 ? "HIGH" : "MEDIUM",
        content: {
          key: "asset.legal_verification_due",
          assetIdentifier,
          daysRemaining,
          dueDate: calendarDateKey(
            assetData.nextLegalVerificationDate,
            timeZone,
          ),
          operationalizedByDelegate,
          regulationReference,
        },
        relatedEntity: {
          entityType: "asset",
          entityId: assetId,
        },
        actionUrl: await recordPath(organizationId, "assets", assetId),
        emailContext: {
          type: "compliance",
          data: {
            itemName,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },

  async *STANDARD_EXPIRING({ standardId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [standardData] = await inOrg(organizationId, (o) =>
      o
        .select({
          name: referenceStandard.name,
          serialNumber: referenceStandard.serialNumber,
          certificateNumber: referenceStandard.certificateNumber,
          nextCalibrationDate: referenceStandard.nextCalibrationDate,
        })
        .from(referenceStandard)
        .where(eq(referenceStandard.id, standardId))
        .limit(1),
    );

    if (!standardData?.nextCalibrationDate) return;

    const daysRemaining = getDaysRemaining(
      standardData.nextCalibrationDate,
      timeZone,
    );
    const dueDate = calendarDateKey(standardData.nextCalibrationDate, timeZone);
    const standardIdentifier =
      standardData.certificateNumber ||
      standardData.serialNumber ||
      standardData.name;
    const itemName = `${standardData.name} (${standardIdentifier})`;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "STANDARD_EXPIRING",
        priority: daysRemaining <= 3 ? "HIGH" : "MEDIUM",
        content: {
          key: "standard.expiring",
          standardIdentifier,
          daysRemaining,
          dueDate: calendarDateKey(standardData.nextCalibrationDate, timeZone),
        },
        relatedEntity: {
          entityType: "standard",
          entityId: standardId,
        },
        actionUrl: await recordPath(organizationId, "standards", standardId),
        emailContext: {
          type: "compliance",
          data: {
            itemName,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },

  async *PT_PLAN_DUE({ planItemId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [planItem] = await inOrg(organizationId, (o) =>
      o
        .select({
          scopePart: ptPlanItem.scopePart,
          nextDueAt: ptPlanItem.nextDueAt,
        })
        .from(ptPlanItem)
        .where(eq(ptPlanItem.id, planItemId))
        .limit(1),
    );

    if (!planItem?.nextDueAt) return;

    const daysRemaining = getDaysRemaining(planItem.nextDueAt, timeZone);
    const overdue = daysRemaining < 0;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "PT_PLAN_DUE",
        priority: overdue ? "HIGH" : "MEDIUM",
        content: overdue
          ? {
              key: "proficiency.overdue",
              scopePart: planItem.scopePart,
              dueDate: calendarDateKey(planItem.nextDueAt, timeZone),
            }
          : {
              key: "proficiency.due",
              scopePart: planItem.scopePart,
              daysRemaining,
              dueDate: calendarDateKey(planItem.nextDueAt, timeZone),
            },
        relatedEntity: {
          entityType: "pt_plan_item",
          entityId: planItemId,
        },
        actionUrl: `/dashboard/proficiency-tests/plan`,
      };
    }
  },

  async *STANDARD_EXPIRED({ standardId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [standardData] = await inOrg(organizationId, (o) =>
      o
        .select({
          name: referenceStandard.name,
          serialNumber: referenceStandard.serialNumber,
          certificateNumber: referenceStandard.certificateNumber,
          nextCalibrationDate: referenceStandard.nextCalibrationDate,
        })
        .from(referenceStandard)
        .where(eq(referenceStandard.id, standardId))
        .limit(1),
    );

    if (!standardData?.nextCalibrationDate) return;

    const daysRemaining = getDaysRemaining(
      standardData.nextCalibrationDate,
      timeZone,
    );
    const dueDate = calendarDateKey(standardData.nextCalibrationDate, timeZone);
    const standardIdentifier =
      standardData.certificateNumber ||
      standardData.serialNumber ||
      standardData.name;
    const itemName = `${standardData.name} (${standardIdentifier})`;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "STANDARD_EXPIRED",
        priority: "HIGH",
        content: {
          key: "standard.expired",
          standardIdentifier,
          dueDate: calendarDateKey(standardData.nextCalibrationDate, timeZone),
        },
        relatedEntity: {
          entityType: "standard",
          entityId: standardId,
        },
        actionUrl: await recordPath(organizationId, "standards", standardId),
        emailContext: {
          type: "compliance",
          data: {
            itemName,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },

  async *SIGNING_CERTIFICATE_EXPIRING({
    certificateId,
    organizationId,
    context,
  }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [certData] = await inOrg(organizationId, (o) =>
      o
        .select({
          name: organizationSigningCertificate.name,
          serialNumber: organizationSigningCertificate.serialNumber,
          validUntil: organizationSigningCertificate.validUntil,
          unitName: organizationUnit.name,
        })
        .from(organizationSigningCertificate)
        .innerJoin(
          organizationUnit,
          eq(organizationSigningCertificate.unitId, organizationUnit.id),
        )
        .where(
          and(
            eq(organizationSigningCertificate.id, certificateId),
            eq(organizationSigningCertificate.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!certData) return;

    const daysRemaining = context.daysRemaining;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "SIGNING_CERTIFICATE_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        content: {
          key: "signing_certificate.expiring",
          certificateName: certData.name,
          serialNumber: certData.serialNumber,
          unitName: certData.unitName,
          daysRemaining,
          validUntil: calendarDateKey(certData.validUntil, timeZone),
        },
        actionUrl: "/dashboard/settings/certificates",
      };
    }
  },

  async *AUDIT_CHAIN_BROKEN({ organizationId, context }) {
    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "AUDIT_CHAIN_BROKEN",
        priority: "HIGH",
        content: {
          key: "audit_chain.broken",
          table: context.table,
          kind: context.kind,
          chainSeq: context.chainSeq,
          rowId: context.rowId,
        },
      };
    }
  },

  async *ACCREDITATION_EXPIRING({ organizationId, context }) {
    const timeZone = await getLabTimeZone(organizationId);
    const daysRemaining = context.daysRemaining;

    const lab = await inOrg(organizationId, (o) =>
      readPrimaryAccreditation(o, organizationId),
    );
    const bodyCode = lab.accreditationBodyCode;
    const usesSeal = accreditationUsesSeal(bodyCode);
    const namedBody = accreditationBodyName({
      accreditationBodyCode: bodyCode,
      accreditationBody: lab.accreditationBody,
    });
    const bodyName = usesSeal ? "Cgcre/RBC" : (namedBody ?? "do laboratório");

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ACCREDITATION_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        content: {
          key: "accreditation.expiring",
          bodyName: usesSeal ? "Cgcre/RBC" : (namedBody ?? null),
          usesSeal,
          daysRemaining,
          validUntil: calendarDateKey(context.validUntil, timeZone),
        },
        actionUrl: "/dashboard/settings/organization",
      };
    }
  },

  async *ACCREDITED_SCOPE_LINE_EXPIRING({
    scopeLineId,
    organizationId,
    context,
  }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [lineData] = await inOrg(organizationId, (o) =>
      o
        .select({
          quantityKind: accreditedScopeLine.quantityKind,
          rangeMin: accreditedScopeLine.rangeMin,
          rangeMax: accreditedScopeLine.rangeMax,
          rangeUnit: accreditedScopeLine.rangeUnit,
          description: accreditedScopeLine.description,
          validUntil: accreditedScopeLine.validUntil,
          unitName: organizationUnit.name,
        })
        .from(accreditedScopeLine)
        .innerJoin(
          organizationUnit,
          eq(accreditedScopeLine.unitId, organizationUnit.id),
        )
        .where(
          and(
            eq(accreditedScopeLine.id, scopeLineId),
            eq(accreditedScopeLine.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!lineData?.validUntil) return;

    const daysRemaining = context.daysRemaining;
    const kindLabel = quantityKindLabelPt(lineData.quantityKind);
    const lineName = `${kindLabel} ${lineData.rangeMin} a ${lineData.rangeMax} ${lineData.rangeUnit}${lineData.description ? ` (${lineData.description})` : ""} na unidade ${lineData.unitName}`;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ACCREDITED_SCOPE_LINE_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        content: {
          key: "accredited_scope_line.expiring",
          quantityKind: lineData.quantityKind,
          rangeMin: lineData.rangeMin,
          rangeMax: lineData.rangeMax,
          rangeUnit: lineData.rangeUnit,
          description: lineData.description ?? null,
          unitName: lineData.unitName,
          daysRemaining,
          validUntil: calendarDateKey(lineData.validUntil, timeZone),
        },
        actionUrl: "/dashboard/settings/accredited-scope",
      };
    }
  },
} satisfies Partial<NotificationRecipes>;

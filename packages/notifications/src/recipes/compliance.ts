import {
  accreditedScopeLine,
  customer,
  asset,
  referenceStandard,
  organizationSigningCertificate,
  organizationUnit,
  organization,
  ptPlanItem,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import {
  accreditationBodyName,
  accreditationUsesSeal,
  quantityKindLabelPt,
} from "@calibra-facil/shared";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { inOrg } from "../lab-scope";
import { buildLegalVerificationMessage } from "../legal-verification-message";
import { getDaysRemaining, getLabTimeZone, adminsAndOwners } from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

const AUDIT_CHAIN_BREAK_LABEL: Record<string, string> = {
  row_hash_mismatch: "um registro foi alterado depois de gravado",
  prev_hash_mismatch: "o encadeamento entre dois registros não confere",
  sequence_gap: "há um registro removido da sequência",
  unchained_row: "há um registro que nunca foi encadeado",
  checkpoint_missing:
    "registros verificados anteriormente foram removidos do fim da trilha",
  checkpoint_mismatch:
    "um registro verificado anteriormente foi alterado ou substituído",
};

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
    const dueDate = formatCalendarDate(assetData.nextCalibrationDate, "date", {
      timeZone,
    });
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
        title: "Instrumento vencendo calibração",
        message: `O instrumento ${assetIdentifier} está com calibração vencendo em ${daysRemaining} dias (${dueDate}).`,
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
    const dueDate = formatCalendarDate(
      assetData.nextLegalVerificationDate,
      "date",
      { timeZone },
    );
    const assetIdentifier =
      assetData.tag || assetData.serialNumber || assetData.name;
    const itemName = customerData
      ? `${assetData.name} (${customerData.name})`
      : assetData.name;

    const message = buildLegalVerificationMessage({
      assetIdentifier,
      dueDate,
      daysRemaining,
      operationalizedByDelegate,
      regulationReference,
    });

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        priority: daysRemaining <= 3 ? "HIGH" : "MEDIUM",
        title: "Verificação metrológica legal próxima",
        message,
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
    const dueDate = formatCalendarDate(
      standardData.nextCalibrationDate,
      "date",
      { timeZone },
    );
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
        title: "Padrão de referência vencendo",
        message: `O padrão ${standardIdentifier} está com calibração vencendo em ${daysRemaining} dias (${dueDate}).`,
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
    const dueDate = formatCalendarDate(planItem.nextDueAt, "date", {
      timeZone,
    });
    const overdue = daysRemaining < 0;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "PT_PLAN_DUE",
        priority: overdue ? "HIGH" : "MEDIUM",
        title: overdue
          ? "Participação em ensaio de proficiência vencida"
          : "Participação em ensaio de proficiência vencendo",
        message: overdue
          ? `O escopo "${planItem.scopePart}" está com a participação em ensaio de proficiência vencida desde ${dueDate}.`
          : `O escopo "${planItem.scopePart}" precisa de participação em ensaio de proficiência até ${dueDate} (${daysRemaining} dias).`,
        relatedEntity: {
          entityType: "pt_plan_item",
          entityId: planItemId,
        },
        actionUrl: `/dashboard/proficiency-tests/plan`,
        emailContext: {
          type: "compliance",
          data: {
            itemName: `Ensaio de proficiência — ${planItem.scopePart}`,
            dueDate,
            daysRemaining,
          },
        },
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
    const dueDate = formatCalendarDate(
      standardData.nextCalibrationDate,
      "date",
      { timeZone },
    );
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
        title: "Padrão de referência vencido",
        message: `O padrão ${standardIdentifier} venceu em ${dueDate}. Atualize ou substitua antes de novas calibrações.`,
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

    const dueDate = formatInstant(certData.validUntil, "date", { timeZone });
    const daysRemaining = context.daysRemaining;
    const itemName = `${certData.name} (${certData.serialNumber}) — unidade ${certData.unitName}`;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "SIGNING_CERTIFICATE_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        title: "Certificado de assinatura expirando",
        message: `O certificado de assinatura ${certData.name} (${certData.serialNumber}) da unidade ${certData.unitName} expira em ${daysRemaining} ${daysRemaining === 1 ? "dia" : "dias"} (${dueDate}). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.`,
        actionUrl: "/dashboard/settings/certificates",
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

  async *AUDIT_CHAIN_BROKEN({ organizationId, context }) {
    const recipients = await adminsAndOwners(organizationId);
    const what =
      AUDIT_CHAIN_BREAK_LABEL[context.kind] ?? "a trilha não confere";
    const where =
      context.chainSeq !== null
        ? ` (posição ${context.chainSeq}${context.rowId !== null ? `, registro ${context.rowId}` : ""})`
        : context.rowId !== null
          ? ` (registro ${context.rowId})`
          : "";

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "AUDIT_CHAIN_BROKEN",
        priority: "HIGH",
        title: "Trilha de auditoria com inconsistência",
        message: `A verificação da trilha de auditoria de calibrações (${context.table}) encontrou uma inconsistência: ${what}${where}. Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.`,
      };
    }
  },

  async *ACCREDITATION_EXPIRING({ organizationId, context }) {
    const timeZone = await getLabTimeZone(organizationId);
    const dueDate = formatCalendarDate(context.validUntil, "date", {
      timeZone,
    });
    const daysRemaining = context.daysRemaining;

    const [lab] = await inOrg(organizationId, (o) =>
      o
        .select({
          accreditationBodyCode: organization.accreditationBodyCode,
          accreditationBody: organization.accreditationBody,
        })
        .from(organization)
        .where(eq(organization.id, organizationId))
        .limit(1),
    );
    const bodyCode = lab?.accreditationBodyCode ?? null;
    const usesSeal = accreditationUsesSeal(bodyCode);
    const bodyName = usesSeal
      ? "Cgcre/RBC"
      : (accreditationBodyName({
          accreditationBodyCode: bodyCode,
          accreditationBody: lab?.accreditationBody ?? null,
        }) ?? "do laboratório");
    const days = `${daysRemaining} ${daysRemaining === 1 ? "dia" : "dias"}`;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "ACCREDITATION_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        title: "Acreditação com vigência expirando",
        message: usesSeal
          ? `A vigência da acreditação Cgcre/RBC do laboratório termina em ${days} (${dueDate}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos SEM o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.`
          : `A vigência da acreditação do laboratório (${bodyName}) termina em ${days} (${dueDate}). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos SEM a acreditação. Atualize a janela de vigência nas configurações após a renovação.`,
        actionUrl: "/dashboard/settings/organization",
        emailContext: {
          type: "compliance",
          data: {
            itemName: `Acreditação ${bodyName}`,
            dueDate,
            daysRemaining,
          },
        },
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

    const dueDate = formatCalendarDate(lineData.validUntil, "date", {
      timeZone,
    });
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
        title: "Linha do escopo acreditado expirando",
        message: `A vigência da linha ${lineName} termina em ${daysRemaining} ${daysRemaining === 1 ? "dia" : "dias"} (${dueDate}). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.`,
        actionUrl: "/dashboard/settings/accredited-scope",
        emailContext: {
          type: "compliance",
          data: {
            itemName: lineName,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },
} satisfies Partial<NotificationRecipes>;

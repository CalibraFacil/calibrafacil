import { methodEndpoints } from "@calibra-facil/contracts";
import { LABORATORY_VALIDATION_ACTION } from "../laboratory-validation";
import {
  calibrationMethod,
  methodAuditLog,
  organization,
  user,
} from "@calibra-facil/db/schema";
import { renderMethodValidationRecordHtml } from "@calibra-facil/documents";
import { listTemplates } from "@calibra-facil/method-templates";
import { isRecord } from "@calibra-facil/shared/record";
import { and, asc, eq, inArray } from "drizzle-orm";

import { conflict, invalid } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { methodEngine } from "../../../lib/method-engine";
import { withOrg } from "../../../lib/org-context";
import {
  memberTimeZone,
  type AuthVariables,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import type { createRouter } from "../../../server/router";
import { methodScopeStatement } from "../../quality";
import { requireLabMethod } from "../method-access";
import {
  methodValidationRecordData,
  type StoredMethodVersion,
  unresolvedComparisons,
} from "../validation-record";

type MethodsRouter = ReturnType<
  typeof createRouter<{ Variables: AuthVariables }>
>;

function storedVersion(
  row: typeof calibrationMethod.$inferSelect,
): StoredMethodVersion {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    status: row.status,
    templateKey: row.templateKey,
    templateVersion: row.templateVersion,
    dataFields: row.dataFields,
    variableBindings: row.variableBindings,
    formulas: row.formulas,
    measurementModels: row.measurementModels,
    coverage: row.coverage,
    pooledRepeatabilities: row.pooledRepeatabilities,
    curveFits: row.curveFits,
    validations: row.validations,
    certificateContent: row.certificateContent,
    methodFingerprint: row.methodFingerprint,
    publicationEvidence: row.publicationEvidence,
    monteCarloValidation: row.monteCarloValidation,
  };
}

export function mountMethodValidationRecord(
  router: MethodsRouter,
  prefix: string,
): void {
  mount(
    router,
    prefix,
    methodEndpoints.validationRecord,
    async (c, { params, query }) => {
      const member = c.get("member");
      const loaded = await withOrg(
        member.organizationId,
        requestActor(c),
        async (ctx) => {
          const method = await requireLabMethod(
            params.id,
            member.organizationId,
            ctx.o,
          );
          const [parent] =
            method.parentId === null
              ? []
              : await ctx.o
                  .select()
                  .from(calibrationMethod)
                  .where(
                    and(
                      eq(calibrationMethod.id, method.parentId),
                      eq(
                        calibrationMethod.organizationId,
                        member.organizationId,
                      ),
                    ),
                  )
                  .limit(1);
          const events = await ctx.o
            .select({
              id: methodAuditLog.id,
              action: methodAuditLog.action,
              changes: methodAuditLog.changes,
              performedByName: user.name,
              performedAt: methodAuditLog.performedAt,
            })
            .from(methodAuditLog)
            .leftJoin(user, eq(methodAuditLog.performedBy, user.id))
            .where(
              and(
                eq(methodAuditLog.methodId, method.id),
                eq(methodAuditLog.organizationId, member.organizationId),
              ),
            )
            .orderBy(asc(methodAuditLog.performedAt), asc(methodAuditLog.id));
          const [lab] = await ctx.o
            .select({ name: organization.name, country: organization.country })
            .from(organization)
            .where(eq(organization.id, member.organizationId))
            .limit(1);
          const ranBy =
            isRecord(method.monteCarloValidation) &&
            typeof method.monteCarloValidation.ranBy === "string"
              ? [method.monteCarloValidation.ranBy]
              : [];
          const people =
            ranBy.length === 0
              ? []
              : await ctx.o
                  .select({ id: user.id, name: user.name })
                  .from(user)
                  .where(inArray(user.id, ranBy));
          const template = listTemplates().find(
            (entry) => entry.key === method.templateKey,
          );
          const scope = await methodScopeStatement(
            ctx.o,
            member.organizationId,
            method.id,
            new Date(),
          );
          return { method, parent, events, lab, people, template, scope };
        },
      );
      const { method, parent, events, lab, people, template, scope } = loaded;
      const outcome = methodValidationRecordData(
        {
          labName: lab?.name ?? "",
          timeZone: memberTimeZone(member),
          method: storedVersion(method),
          previous: parent ? storedVersion(parent) : null,
          previousVersion:
            parent?.version ??
            (method.parentId === null ? null : method.version - 1),
          events,
          templateName: template?.defaultName ?? method.templateKey ?? null,
          templateAwaitsValidation:
            template?.governance?.reviewStatus === "draft_pending_revalidation",
          scope,
        },
        methodEngine(),
        (userId) =>
          people.find((person) => person.id === userId)?.name ?? userId,
      );
      if (!outcome.ok) {
        throw conflict(
          "method_validation_record_no_evidence",
          "Esta versão do método ainda não tem evidência de revisão técnica ou de publicação: envie-a para aprovação antes de gerar o registro de validação",
        );
      }
      return {
        fileName: `validacao-metodo-${method.id}-v${method.version}-${query.language}.html`,
        language: query.language,
        html: renderMethodValidationRecordHtml(outcome.data, {
          language: query.language,
          labCountry: lab?.country ?? null,
        }),
      };
    },
  );

  mount(
    router,
    prefix,
    methodEndpoints.recordLaboratoryValidation,
    async (c, { params, body }) => {
      const member = c.get("member");
      return await withOrg(
        member.organizationId,
        requestActor(c),
        async (ctx) => {
          const method = await requireLabMethod(
            params.id,
            member.organizationId,
            ctx.o,
          );
          if (method.methodFingerprint === null) {
            throw invalid(
              "method_validation_no_evidence",
              "Esta versão do método ainda não foi compilada para revisão: a validação do laboratório se refere a uma versão revisada ou publicada",
            );
          }
          const unresolved = unresolvedComparisons(storedVersion(method), body);
          if (unresolved === null) {
            throw invalid(
              "method_validation_no_evidence",
              "Esta versão do método ainda não tem os resultados da revisão técnica: a validação do laboratório compara esses resultados com uma referência",
            );
          }
          if (unresolved.length > 0) {
            const positions = unresolved.map((index) => index + 1).join(", ");
            throw invalid(
              "method_validation_comparison_unresolved",
              `A comparação ${positions} não corresponde a nenhum resultado desta versão do método: o cenário, o resultado e a linha (contada a partir de 0) precisam nomear um resultado que a revisão técnica calculou`,
            );
          }
          await ctx.audit("method", method.id, {
            action: LABORATORY_VALIDATION_ACTION,
            changes: {
              methodFingerprint: method.methodFingerprint,
              resolvedComparisons: body.comparisons.length,
              validation: body,
            },
          });
          return { recordedAt: new Date().toISOString() };
        },
      );
    },
  );
}

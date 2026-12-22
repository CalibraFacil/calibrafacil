import {
  listTemplates,
  type MethodTemplateLanguage,
  type TemplateModule,
} from "@calibra-facil/method-templates";
import { systemDb as ownerDb } from "@calibra-facil/db";
import { calibrationMethod, type MethodStatus } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

import { LAB_ID, numberField, recordOf, stringField } from "./api";
import type { SeedContext, SeedRefs } from "./context";

const DEMO_METHODS = [
  { templateKey: "weighing-instrument", assetTypeSlug: "balanca-digital" },
  { templateKey: "electrical-indication", assetTypeSlug: "multimetro-digital" },
  { templateKey: "force-indication", assetTypeSlug: "dinamometro" },
  { templateKey: "frequency-indication", assetTypeSlug: "tacometro" },
] as const;

export type DemoTemplateKey = (typeof DEMO_METHODS)[number]["templateKey"];

const METHOD_STATUSES: readonly MethodStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "TECHNICAL_REVIEWED",
  "PUBLISHED",
  "ARCHIVED",
];

function toMethodStatus(value: string): MethodStatus {
  const match = METHOD_STATUSES.find((status) => status === value);
  if (!match) throw new Error(`Unexpected method status ${value}`);
  return match;
}

function findTemplate(
  key: string,
  language: MethodTemplateLanguage,
): TemplateModule {
  const template = listTemplates(language).find(
    (candidate) => candidate.key === key,
  );
  if (!template) throw new Error(`Method template not found: ${key}`);
  return template;
}

const PROCEDURE_CODES: Readonly<Record<DemoTemplateKey, string>> = {
  "weighing-instrument": "PO-CAL-001 rev. 03 (EURAMET cg-18 v4.0)",
  "electrical-indication": "PO-CAL-004 rev. 02 (EA-4/02 M:2022)",
  "force-indication": "PO-CAL-006 rev. 01 (EURAMET cg-4 v3.0)",
  "frequency-indication": "PO-CAL-007 rev. 01 (EA-4/02 M:2022)",
};

async function setProcedureCode(
  ctx: SeedContext,
  methodId: number,
  key: DemoTemplateKey,
  template: TemplateModule,
): Promise<void> {
  const [row] = await ownerDb
    .select()
    .from(calibrationMethod)
    .where(eq(calibrationMethod.id, methodId))
    .limit(1);
  if (!row) throw new Error(`Method ${methodId} vanished`);
  await ctx.api.call(
    "owner",
    "PUT",
    `/api/methods/${methodId}`,
    procedureCodeUpdate(row, key, template),
  );
}

export function procedureCodeUpdate(
  row: Pick<
    typeof calibrationMethod.$inferSelect,
    | "assetTypeId"
    | "name"
    | "description"
    | "dataFields"
    | "variableBindings"
    | "formulas"
    | "measurementModels"
    | "validations"
    | "uncertaintyParams"
  >,
  key: DemoTemplateKey,
  template: TemplateModule,
) {
  return {
    assetTypeId: row.assetTypeId,
    name: row.name,
    description: row.description,
    dataFields: row.dataFields,
    variableBindings: row.variableBindings,
    formulas: row.formulas,
    measurementModels: row.measurementModels,
    validations: row.validations,
    uncertaintyParams: row.uncertaintyParams,
    certificateContent: {
      ...template.productDefinition.certificateContent,
      procedureCode: PROCEDURE_CODES[key],
    },
  };
}

export type MethodIds = Map<DemoTemplateKey, number>;

export async function seedMethods(
  ctx: SeedContext,
  refs: SeedRefs,
  language: MethodTemplateLanguage = "pt-BR",
): Promise<MethodIds> {
  const ids: MethodIds = new Map();

  for (const entry of DEMO_METHODS) {
    const template = findTemplate(entry.templateKey, language);
    const name = template.defaultName;
    const assetTypeId = refs.assetTypeIds.get(entry.assetTypeSlug);
    if (!assetTypeId)
      throw new Error(`Unknown asset type ${entry.assetTypeSlug}`);

    const [existing] = await ownerDb
      .select({ id: calibrationMethod.id, status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.organizationId, LAB_ID),
          eq(calibrationMethod.name, name),
          eq(calibrationMethod.version, 1),
        ),
      )
      .limit(1);

    let methodId = existing?.id;
    let status = existing?.status;

    if (methodId === undefined) {
      const actionRefs = (template.governance?.verificarItems ?? [])
        .filter((item) => item.severity === "action")
        .map((item) => item.ref)
        .filter((ref): ref is string => typeof ref === "string");
      const created = await ctx.api.call(
        "owner",
        "POST",
        "/api/methods/from-template",
        {
          templateKey: template.key,
          language,
          assetTypeId,
          name,
          acknowledgements: {
            readVerificarAndOmitted: true,
            acceptsVerificationDuty: true,
            understandsDraftGate: true,
            acknowledgedAt: ctx.now.toISOString(),
            templateVersion: template.templateVersion,
            acceptedVerificarRefs: actionRefs,
          },
        },
      );
      methodId = numberField(created, "id");
      status = toMethodStatus(stringField(created, "status"));
    }

    if (status === "DRAFT") {
      await setProcedureCode(ctx, methodId, entry.templateKey, template);
      const sampleData = template.previewScenarios[0]?.inputs;
      await ctx.api.call(
        "owner",
        "POST",
        `/api/methods/${methodId}/request-approval`,
        { sampleData },
      );
      status = "PENDING_APPROVAL";
    }
    if (status === "PENDING_APPROVAL") {
      await ctx.api.call(
        "reviewer",
        "POST",
        `/api/methods/${methodId}/technical-review`,
        {},
      );
      status = "TECHNICAL_REVIEWED";
    }
    if (status === "TECHNICAL_REVIEWED") {
      const published = await ctx.api.call(
        "owner",
        "POST",
        `/api/methods/${methodId}/quality-approve`,
        {
          reasonForChange:
            "Adoção inicial do modelo da biblioteca para o laboratório de demonstração.",
        },
      );
      status = toMethodStatus(
        stringField(recordOf(published, "method"), "status"),
      );
    }
    if (status !== "PUBLISHED") {
      throw new Error(`Method ${name} ended as ${status}, expected PUBLISHED`);
    }
    ids.set(entry.templateKey, methodId);
    ctx.log(`  method ${entry.templateKey} -> #${methodId} PUBLISHED`);
  }

  return ids;
}

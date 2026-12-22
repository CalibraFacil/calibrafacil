import type {
  MethodDraft,
  MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import {
  MethodCertificateContentSchema,
  MethodCurveFitSchema,
  MethodFormulaSchema,
  MethodInputFieldSchema,
  MethodMeasurementModelSchema,
  type MethodTemplateLanguage,
  normalizeMethodValidationsInput,
} from "@calibra-facil/schemas";

import {
  localizeTemplateSource,
  translationFor,
  withVerifyMarkers,
} from "./localization";
import { buildDraftFromProduct } from "./product-to-draft";
import type {
  BuildDraftArgs,
  MetrologyGovernance,
  TemplateKey,
  TemplateModule,
  TemplateSource,
  TemplateTranslations,
} from "./types";

type GovernedTemplateSource = TemplateSource & {
  previewScenarios: readonly MethodPreviewScenario[];
  governance: MetrologyGovernance;
};

export type TemplateDefinition = {
  key: TemplateKey;
  templateVersion: number;
  discipline: string;
  citations: readonly string[];
  assetTypeSlug: string;
  source: GovernedTemplateSource;
  translations: TemplateTranslations;
};

export function buildTemplateSourceDraft(
  source: TemplateSource,
  assetTypeSlug: string,
  metadataSource: string,
  args: BuildDraftArgs = {},
): MethodDraft {
  return buildDraftFromProduct(
    {
      name: source.name,
      description: source.description,
      assetTypeId: assetTypeSlug,
      dataFields: source.dataFields,
      formulas: source.formulas,
      ...(source.measurementModels
        ? { measurementModels: source.measurementModels }
        : {}),
      ...(source.curveFits ? { curveFits: source.curveFits } : {}),
      coverage: source.coverage ?? null,
      validations: source.validations ?? [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: metadataSource,
      },
    },
    args,
  );
}

function templateInLanguage(
  definition: TemplateDefinition,
  language: MethodTemplateLanguage,
): TemplateModule {
  const localized = withVerifyMarkers(
    localizeTemplateSource(
      definition.source,
      translationFor(definition.translations, language),
    ),
    language,
  );
  const governance = localized.governance ?? definition.source.governance;
  const measurementModels = localized.measurementModels ?? [];
  return {
    key: definition.key,
    language,
    inLanguage: (next) => templateInLanguage(definition, next),
    localization: {
      source: definition.source,
      translations: definition.translations,
    },
    templateVersion: definition.templateVersion,
    discipline: definition.discipline,
    defaultName: localized.name,
    citations: definition.citations,
    buildDraft: (args) =>
      buildTemplateSourceDraft(
        localized,
        definition.assetTypeSlug,
        `method-templates:${definition.key}`,
        args,
      ),
    productDefinition: {
      assetTypeSlug: definition.assetTypeSlug,
      name: localized.name,
      description: localized.description,
      dataFields: MethodInputFieldSchema.array().parse(localized.dataFields),
      variableBindings: [],
      formulas: MethodFormulaSchema.array().parse(localized.formulas),
      measurementModels:
        MethodMeasurementModelSchema.array().parse(measurementModels),
      curveFits: MethodCurveFitSchema.array().parse(localized.curveFits ?? []),
      coverage: localized.coverage ?? null,
      validations: normalizeMethodValidationsInput(localized.validations ?? []),
      uncertaintyParams: [],
      certificateContent: MethodCertificateContentSchema.parse(
        localized.certificateContent ?? {},
      ),
    },
    previewScenarios:
      localized.previewScenarios ?? definition.source.previewScenarios,
    governance,
  };
}

export function defineTemplate(definition: TemplateDefinition): TemplateModule {
  return templateInLanguage(definition, "pt-BR");
}

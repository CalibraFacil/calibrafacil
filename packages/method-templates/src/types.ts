import type {
  MethodDraft,
  MethodDraftStatus,
  MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import type {
  MethodCertificateContent,
  MethodCoverage,
  MethodCurveFit,
  MethodTemplateLanguage,
  MethodFormula,
  MethodInputField,
  MethodMeasurementModel,
  MethodTypeBComponent,
  MethodValidation,
  MethodVariableBinding,
} from "@calibra-facil/schemas";

export type TemplateKey =
  | "force-indication"
  | "frequency-indication"
  | "electrical-indication"
  | "volume-glassware"
  | "humidity-magnus"
  | "weighing-instrument";

export type TemplateProductDefinition = {
  assetTypeSlug?: string;
  name: string;
  description?: string;
  dataFields: MethodInputField[];
  variableBindings: MethodVariableBinding[];
  formulas: MethodFormula[];
  measurementModels: MethodMeasurementModel[];
  curveFits: MethodCurveFit[];
  coverage: MethodCoverage | null;
  validations: MethodValidation[];
  uncertaintyParams: MethodTypeBComponent[];
  certificateContent: MethodCertificateContent | null;
};

type VerificarSeverity = "info" | "action" | "platform";

export type MetrologyGovernance = {
  summary: string;
  measurand: string;
  model: "formulas" | "gum_measurement_model";
  sources: ReadonlyArray<{
    title: string;
    edition: string;
    section?: string;
    url?: string;
  }>;
  conformanceNotes: ReadonlyArray<{ ref: string; note: string }>;
  verificarItems: ReadonlyArray<{
    ref?: string;
    item: string;
    severity: VerificarSeverity;
    fieldKeys?: readonly string[];
  }>;
  omittedComponents: ReadonlyArray<{
    ref: string;
    component: string;
    appliesWhen?: string;
  }>;
  workedExample?: {
    scenarioKey: string;
    provenance: "cited_guide_table" | "independent_reference";
    source: string;
    expected: Record<string, string>;
  };
  reviewStatus: "draft_pending_revalidation";
};

type JsonRecord = Record<string, unknown>;

export type TemplateTranslation = Readonly<Record<string, string>>;

export type TranslatedLanguage = Exclude<MethodTemplateLanguage, "pt-BR">;

export type TemplateTranslations = Readonly<
  Record<TranslatedLanguage, TemplateTranslation>
>;

export type TemplateSource = {
  name: string;
  description: string;
  dataFields: readonly JsonRecord[];
  formulas: readonly JsonRecord[];
  measurementModels?: readonly JsonRecord[];
  curveFits?: readonly JsonRecord[];
  validations?: readonly JsonRecord[];
  coverage?: MethodCoverage;
  certificateContent?: JsonRecord;
  previewScenarios?: readonly MethodPreviewScenario[];
  governance?: MetrologyGovernance;
};

export type TemplateLocalization = {
  source: TemplateSource;
  translations: TemplateTranslations;
};

export type BuildDraftArgs = {
  methodId?: string | number;
  version?: number;
  status?: MethodDraftStatus;
};

export type TemplateModule = {
  key: TemplateKey;
  language: MethodTemplateLanguage;
  inLanguage(language: MethodTemplateLanguage): TemplateModule;
  localization: TemplateLocalization;
  templateVersion: number;
  discipline: string;
  defaultName: string;
  citations: readonly string[];
  buildDraft(args?: BuildDraftArgs): MethodDraft;
  productDefinition: TemplateProductDefinition;
  previewScenarios: readonly MethodPreviewScenario[];
  governance?: MetrologyGovernance;
};

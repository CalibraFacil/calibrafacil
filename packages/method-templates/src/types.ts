import type {
  MethodDraft,
  MethodDraftStatus,
  MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import type {
  MethodCertificateContent,
  MethodCoverage,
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
    provenance: "cited_guide_table" | "engine_characterization";
    source: string;
    expected: Record<string, string>;
  };
  reviewStatus: "draft_pending_revalidation";
};

export type BuildDraftArgs = {
  methodId?: string | number;
  version?: number;
  status?: MethodDraftStatus;
};

export type TemplateModule = {
  key: TemplateKey;
  templateVersion: number;
  discipline: string;
  defaultName: string;
  defaultAccreditedScope: boolean;
  citations: readonly string[];
  buildDraft(args?: BuildDraftArgs): MethodDraft;
  productDefinition: TemplateProductDefinition;
  previewScenarios: readonly MethodPreviewScenario[];
  governance?: MetrologyGovernance;
};

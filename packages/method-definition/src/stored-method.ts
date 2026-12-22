import { fingerprintJson } from "./fingerprint";
import { productFormatToMethodDraft } from "./product-format";
import type { MethodDraft } from "./types";

export type StoredMethodContent = {
  readonly id: number;
  readonly version: number;
  readonly status?: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly assetTypeId: number | null;
  readonly dataFields: unknown;
  readonly variableBindings?: unknown;
  readonly formulas: unknown;
  readonly measurementModels?: unknown;
  readonly coverage?: unknown;
  readonly pooledRepeatabilities?: unknown;
  readonly curveFits?: unknown;
  readonly validations: unknown;
};

export function storedMethodDraft(method: StoredMethodContent): MethodDraft {
  return productFormatToMethodDraft({
    id: method.id,
    version: method.version,
    name: method.name,
    description: method.description ?? undefined,
    assetTypeId: method.assetTypeId ?? undefined,
    status: method.status ?? undefined,
    dataFields: method.dataFields,
    variableBindings: method.variableBindings,
    formulas: method.formulas,
    measurementModels: method.measurementModels,
    coverage: method.coverage ?? undefined,
    pooledRepeatabilities: method.pooledRepeatabilities,
    curveFits: method.curveFits,
    validations: method.validations,
  });
}

export function methodContentFingerprint(method: StoredMethodContent): string {
  return fingerprintJson(
    {
      id: method.id,
      version: method.version,
      name: method.name,
      description: method.description,
      assetTypeId: method.assetTypeId,
      dataFields: method.dataFields,
      variableBindings: method.variableBindings ?? null,
      formulas: method.formulas,
      measurementModels: method.measurementModels ?? null,
      coverage: method.coverage ?? null,
      pooledRepeatabilities: method.pooledRepeatabilities ?? null,
      curveFits: method.curveFits ?? null,
      validations: method.validations,
    },
    "method-content",
  );
}

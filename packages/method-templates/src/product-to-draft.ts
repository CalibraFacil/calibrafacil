import {
  buildDefaultVariableBindings,
  mapPersistedStatus,
  methodFormulaToDefinitionFormula,
  methodInputToDefinitionInput,
  methodValidationToAcceptanceCriterion,
  methodVariableBindingToDefinitionInput,
  parseMethodDraft,
  safeMethodId,
  type MethodDraft,
} from "@calibra-facil/method-definition";

import type { BuildDraftArgs } from "./types";
import { stripUndefinedDeep } from "./util";

export type ProductDraftSource = {
  name: string;
  description?: string;
  assetTypeId?: string;
  dataFields: readonly Record<string, unknown>[];
  formulas: readonly Record<string, unknown>[];
  measurementModels?: readonly Record<string, unknown>[];
  curveFits?: readonly Record<string, unknown>[];
  coverage?: Record<string, unknown> | null;
  validations?: readonly unknown[];
  metadata: Record<string, unknown>;
};

export function buildDraftFromProduct(
  source: ProductDraftSource,
  args: BuildDraftArgs = {},
): MethodDraft {
  const { methodId, version, status } = args;
  const definitionInputs: Record<string, unknown>[] = [];
  const seenInputKeys = new Set<string>();

  for (const input of source.dataFields.map(methodInputToDefinitionInput)) {
    const key = input.key;
    if (typeof key !== "string") continue;
    definitionInputs.push(input);
    seenInputKeys.add(key);
  }

  for (const binding of buildDefaultVariableBindings(source.dataFields)) {
    const input = methodVariableBindingToDefinitionInput(binding);
    if (!input) continue;
    const key = input.key;
    if (typeof key !== "string" || seenInputKeys.has(key)) continue;
    definitionInputs.push(input);
    seenInputKeys.add(key);
  }

  return parseMethodDraft(
    stripUndefinedDeep({
      id: safeMethodId(methodId ?? source.name),
      version: version ?? 1,
      status: mapPersistedStatus(status),
      name: source.name,
      description: source.description,
      assetTypeId: source.assetTypeId,
      inputs: definitionInputs,
      formulas: source.formulas.map(methodFormulaToDefinitionFormula),
      measurementModels: source.measurementModels ?? [],
      ...(source.curveFits && source.curveFits.length > 0
        ? { curveFits: source.curveFits }
        : {}),
      coverage: source.coverage ?? undefined,
      acceptanceCriteria: (source.validations ?? [])
        .map(methodValidationToAcceptanceCriterion)
        .filter((criterion) => criterion !== null),
      previewScenarios: [],
      metadata: source.metadata,
    }),
  );
}

import type {
  DecimalText,
  DegreesOfFreedomText,
  ModelInput,
  ModelResult,
} from "@calibra-facil/math-engine";
import { fingerprintJson } from "./fingerprint";

export type StatedInfluence = {
  symbol: string;
  kind: string;
  estimate: DecimalText;
  variance: DecimalText;
  degreesOfFreedom: DegreesOfFreedomText;
  sensitivity: DecimalText;
  unit?: string;
  label?: string;
};

export type StatedRelationship = {
  kind: "correlation" | "covariance";
  between: [string, string];
  value: string;
};

export type StatedResult = {
  estimate: DecimalText;
  influences: StatedInfluence[];
  relationships: StatedRelationship[];
  fingerprint: string;
};

export function statedResult(
  result: ModelResult,
  request: ModelInput,
): StatedResult {
  const influences = result.budget.map((entry): StatedInfluence => {
    const label = entry.metadata?.label;
    return {
      symbol: entry.symbol,
      kind: entry.kind,
      estimate: entry.estimate,
      variance: entry.variance,
      degreesOfFreedom: entry.degreesOfFreedom,
      sensitivity: entry.sensitivity,
      ...(entry.unit === undefined ? {} : { unit: entry.unit }),
      ...(typeof label === "string" ? { label } : {}),
    };
  });
  const relationships = (request.relationships ?? []).map(
    (relationship): StatedRelationship => ({
      kind: relationship.kind,
      between: [relationship.between[0], relationship.between[1]],
      value: String(relationship.value),
    }),
  );
  const content = { estimate: result.value, influences, relationships };
  return {
    ...content,
    fingerprint: fingerprintJson(content, "stated-result"),
  };
}

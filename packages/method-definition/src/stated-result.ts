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
  metadata?: { unit?: string; label?: string };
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
    const metadata = {
      ...(entry.unit === undefined ? {} : { unit: entry.unit }),
      ...(typeof label === "string" ? { label } : {}),
    };
    return {
      symbol: entry.symbol,
      kind: entry.kind,
      estimate: entry.estimate,
      variance: entry.variance,
      degreesOfFreedom: entry.degreesOfFreedom,
      sensitivity: entry.sensitivity,
      ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    };
  });
  const relationships = (request.relationships ?? []).map(
    (relationship): StatedRelationship => ({
      kind: relationship.kind,
      between: [relationship.between[0], relationship.between[1]],
      value: String(relationship.value),
    }),
  );
  return {
    estimate: result.value,
    influences,
    relationships,
    fingerprint: fingerprintJson(
      {
        estimate: result.value,
        influences: influences.map(
          ({ metadata: _metadata, ...numbers }) => numbers,
        ),
        relationships,
      },
      "stated-result",
    ),
  };
}

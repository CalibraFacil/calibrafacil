import {
  conformityTableIn,
  recordedConformity,
  summarizeDecisions,
  type DecisionRuleKind,
  type PointDecision,
} from "@calibra-facil/shared/decision-rule";
import { canonicalTextOf } from "@calibra-facil/shared/decimal";

type AsFoundConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type AsFoundReliabilityVerdict = {
  conformity: AsFoundConformity;
  pointsTotal: number;
  pointsWithin: number;
  margins: number[];
  decisionRule: DecisionRuleKind | "undeclared";
  decisions: PointDecision[];
};

export function buildAsFoundReliabilityVerdict(input: {
  results: Record<string, unknown> | null | undefined;
}): AsFoundReliabilityVerdict {
  const record = recordedConformity(input.results);
  const asFound = conformityTableIn(record, ["before", null]);
  const points = asFound?.points ?? [];
  const { conformity, decisions, pointsTotal, pointsWithin } =
    summarizeDecisions(points.map((point) => point.decision));
  return {
    conformity,
    pointsTotal,
    pointsWithin,
    margins: points.flatMap((point) => {
      const text = canonicalTextOf(point.margin);
      return text === null ? [] : [Number(text)];
    }),
    decisionRule: record?.rule.kind ?? "undeclared",
    decisions,
  };
}

import { certificateMessages, fillMessage } from "@calibra-facil/documents";
import type {
  ConformityPoint,
  ConformityRecord,
  DecisionRule,
  PointDecision,
} from "@calibra-facil/shared/decision-rule";
import { formatList } from "@calibra-facil/shared/format";
import type { ReportedResultSet } from "@calibra-facil/shared/measurement-report";
import { describe, expect, it } from "vitest";

import { buildConformityStatement } from "./conformity-statement";
import type { CertificateResultsSource } from "./stated-coverage";

const m = certificateMessages(null);

const SET: ReportedResultSet = {
  tableKey: "pontos",
  phase: null,
  outputs: {
    primary_result: {
      role: "primary_result",
      key: "erro",
      label: "Erro",
      unit: "g",
      includeInCertificate: true,
      source: { kind: "formula" },
    },
  },
  ambiguous: [],
};

function point(
  row: number,
  decision: PointDecision,
  conformanceProbability: string | null = null,
): ConformityPoint {
  return {
    row,
    value: "0.1",
    lowerLimit: "-1",
    upperLimit: "1",
    expandedUncertainty: "0.2",
    combinedStandardUncertainty: "0.1",
    decision,
    margin: "0.9",
    distribution: null,
    conformanceProbability,
    decisionRisk: null,
  };
}

const GUARDED: DecisionRule = {
  kind: "guarded_acceptance",
  guardBand: { basis: "ilac_g8", multiplier: "1.5" },
  specification: "EMT da classe III",
  conformanceProbabilityOnCertificate: false,
};

function record(
  points: ConformityPoint[],
  overrides: Partial<ConformityRecord> = {},
): ConformityRecord {
  return {
    rule: GUARDED,
    risk: "false_accept",
    ilacBound: "0.0016",
    claimHolds: true,
    tables: [{ tableKey: "pontos", phase: null, valueKey: "erro", points }],
    ...overrides,
  };
}

function source(conformity: ConformityRecord): CertificateResultsSource {
  return {
    methodSnapshot: {
      methodId: 1,
      methodName: "Método",
      methodVersion: 1,
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          pointColumn: "ponto",
          columns: [
            { key: "ponto", label: "Ponto", type: "number", unit: "g" },
          ],
        },
      ],
    },
    data: { pontos: [{ ponto: "10" }, { ponto: "20" }] },
    results: { __conformity: conformity },
    assetSnapshot: null,
  };
}

function statement(
  conformity: ConformityRecord,
  sets: ReportedResultSet[] = [SET],
) {
  return buildConformityStatement(
    source(conformity),
    sets,
    (set) => set.tableKey ?? "",
    m,
  );
}

const TEN = "10,00 g";
const TWENTY = "20,00 g";

describe("the conformity statement of a certificate", () => {
  it("says every point conforms in one sentence, and to what it applies", () => {
    expect(statement(record([point(0, "pass"), point(1, "pass")]))).toEqual({
      verdict: m.conformityVerdictAll,
      appliesTo: fillMessage(m.conformityAppliesTo, {
        result: "Erro",
        table: "pontos",
        points: formatList([TEN, TWENTY]),
      }),
      specification: "EMT da classe III",
      decisionRule: [
        fillMessage(m.conformityRuleGuardedAcceptance, { multiplier: "1,5" }),
        fillMessage(m.conformityRiskFalseAccept, { bound: "0,16" }),
      ].join(" "),
    });
  });

  it("lists each outcome with its points, in the order of the outcomes, and names an unlabelled point by its number", () => {
    const outcomes: [PointDecision, string][] = [
      ["pass", m.conformityOutcomePass],
      ["conditional_pass", m.conformityOutcomeConditionalPass],
      ["conditional_fail", m.conformityOutcomeConditionalFail],
      ["fail", m.conformityOutcomeFail],
      ["undetermined", m.conformityOutcomeUndetermined],
    ];
    const points = outcomes.map(([decision], index) =>
      point(index === 0 ? 0 : index + 1, decision),
    );
    const labels = [
      TEN,
      ...outcomes
        .slice(1)
        .map((_, index) => fillMessage(m.pointFallback, { n: index + 3 })),
    ];
    expect(
      statement(
        record(
          points.reduceRight<ConformityPoint[]>(
            (reversed, item) => [...reversed, item],
            [],
          ),
        ),
      )?.verdict,
    ).toBe(
      outcomes
        .map(([, outcome], index) =>
          fillMessage(m.conformityOutcomeAt, {
            outcome,
            points: formatList([labels[index] ?? ""]),
          }),
        )
        .join(m.conformityListSeparator),
    );
  });

  it("writes each decision rule, its guard band and whether the bound is claimed", () => {
    const rule = (overrides: Partial<ConformityRecord>) =>
      statement(record([point(0, "pass")], overrides))?.decisionRule;
    expect(
      rule({
        rule: {
          kind: "simple_acceptance",
          specification: "EMT",
          conformanceProbabilityOnCertificate: false,
        },
        ilacBound: null,
      }),
    ).toBe(m.conformityRuleSimple);
    expect(
      rule({
        rule: { ...GUARDED, kind: "guarded_rejection" },
        risk: "false_reject",
      }),
    ).toBe(
      [
        fillMessage(m.conformityRuleGuardedRejection, { multiplier: "1,5" }),
        fillMessage(m.conformityRiskFalseReject, { bound: "0,16" }),
      ].join(" "),
    );
    expect(
      rule({
        rule: {
          ...GUARDED,
          kind: "non_binary",
          guardBand: { basis: "customer_agreed", multiplier: "0.5" },
        },
        ilacBound: null,
      }),
    ).toBe(
      [
        fillMessage(m.conformityRuleNonBinary, { multiplier: "0,5" }),
        m.conformityRuleCustomerAgreed,
      ].join(" "),
    );
    expect(rule({ claimHolds: false })).toBe(
      [
        fillMessage(m.conformityRuleGuardedAcceptance, { multiplier: "1,5" }),
        m.conformityRiskNotClaimed,
      ].join(" "),
    );
  });

  it("states each point's conformance probability when the rule asks or the bound is not claimed", () => {
    const points = [point(0, "pass", "0.991"), point(1, "pass", null)];
    const stated = `${fillMessage(m.conformanceProbabilityAt, {
      point: TEN,
      percent: "99,1",
    })}. ${m.conformanceProbabilityBasis}`;
    expect(
      statement(
        record(points, {
          rule: { ...GUARDED, conformanceProbabilityOnCertificate: true },
        }),
      )?.conformanceProbability,
    ).toBe(stated);
    expect(
      statement(record(points, { claimHolds: false }))?.conformanceProbability,
    ).toBe(stated);
    expect(statement(record(points))).not.toHaveProperty(
      "conformanceProbability",
    );
    expect(
      statement(
        record(points, {
          rule: {
            ...GUARDED,
            guardBand: { basis: "customer_agreed", multiplier: "0.5" },
          },
          ilacBound: null,
          claimHolds: false,
        }),
      ),
    ).not.toHaveProperty("conformanceProbability");
    expect(
      statement(record([point(0, "pass")], { claimHolds: false })),
    ).not.toHaveProperty("conformanceProbability");
  });

  it("prints nothing without a specification or a table of points for the result", () => {
    expect(
      statement(
        record([point(0, "pass")], {
          rule: { ...GUARDED, specification: "  " },
        }),
      ),
    ).toBeNull();
    expect(statement(record([]))).toBeNull();
    expect(
      statement(record([point(0, "pass")]), [{ ...SET, phase: "after" }]),
    ).toBeNull();
    expect(
      statement(record([point(0, "pass")]), [{ ...SET, tableKey: "outra" }]),
    ).toBeNull();
  });

  it("matches a result set with no table to the record's unnamed table, and names the value by its key", () => {
    const unnamed = record([point(0, "pass")], {
      tables: [
        {
          tableKey: "",
          phase: null,
          valueKey: "erro",
          points: [point(0, "pass")],
        },
      ],
    });
    expect(
      statement(unnamed, [{ ...SET, tableKey: null, outputs: {} }])?.appliesTo,
    ).toBe(
      fillMessage(m.conformityAppliesTo, {
        result: "erro",
        table: "",
        points: formatList([fillMessage(m.pointFallback, { n: 1 })]),
      }),
    );
  });
});

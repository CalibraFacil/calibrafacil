import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  type MethodDiagnostic,
  type MethodDraft,
} from "../src";
import { certifiable, engine, validDraft } from "./support";

type TableInput = Extract<MethodDraft["inputs"][number], { kind: "table" }>;
type Column = TableInput["columns"][number];

function reading(key: string, phase?: "before" | "after" | "always"): Column {
  return {
    key,
    label: key,
    type: "number",
    unit: "g",
    role: "reading",
    ...(phase ? { phase } : {}),
  };
}

function table(
  key: string,
  role: TableInput["role"],
  columns: Column[],
): TableInput {
  return {
    kind: "table",
    key,
    label: key,
    ...(role ? { role } : {}),
    columns,
  };
}

const ECCENTRICITY = table("ecc", "eccentricity", [
  { key: "pos", label: "Posição", type: "text", role: "position" },
  reading("before", "before"),
  reading("after", "after"),
]);

const REPEATABILITY = table("rep", "repeatability", [
  { key: "cond", label: "Condição", type: "text", role: "condition" },
  reading("r1", "before"),
  reading("r2", "before"),
]);

function withTables(...tables: TableInput[]): MethodDraft {
  return certifiable(
    validDraft({
      inputs: tables.map((entry) => structuredClone(entry)),
      formulas: [],
      acceptanceCriteria: [],
      previewScenarios: [],
    }),
  );
}

function diagnosticsOf(
  draft: MethodDraft,
  publishing = false,
): MethodDiagnostic[] {
  return compileMethodDraft(draft, {
    engine,
    ...(publishing ? { requirePublishable: true } : {}),
  }).diagnostics;
}

function codes(draft: MethodDraft, publishing = false): string[] {
  return diagnosticsOf(draft, publishing).map((item) => item.code);
}

function inputCodes(draft: MethodDraft): string[] {
  return codes(draft).filter((code) => code.startsWith("INPUT_"));
}

describe("a method's tables and columns declare what they record", () => {
  it("accepts declared repeatability and eccentricity tables beside the calibration points", () => {
    expect(inputCodes(withTables(ECCENTRICITY, REPEATABILITY))).toEqual([]);
  });

  it("refuses two tables that declare the same block", () => {
    const second = { ...structuredClone(REPEATABILITY), key: "rep2" };
    const found = diagnosticsOf(withTables(REPEATABILITY, second)).find(
      (item) => item.code === "INPUT_TABLE_ROLE_DUPLICATED",
    );
    expect(found?.severity).toBe("error");
    expect(found?.details).toEqual({
      role: "repeatability",
      first: "rep",
      second: "rep2",
    });
  });

  it("refuses a position outside the eccentricity table and a condition outside the repeatability table", () => {
    const misplaced = table("rep", "repeatability", [
      { key: "pos", label: "Posição", type: "text", role: "position" },
      reading("r1"),
    ]);
    expect(inputCodes(withTables(misplaced))).toEqual([
      "INPUT_COLUMN_ROLE_OUTSIDE_TABLE_ROLE",
    ]);
  });

  it("refuses a second position column", () => {
    const doubled = table("ecc", "eccentricity", [
      ...ECCENTRICITY.columns,
      { key: "pos2", label: "Posição 2", type: "text", role: "position" },
    ]);
    expect(inputCodes(withTables(doubled))).toEqual([
      "INPUT_COLUMN_ROLE_DUPLICATED",
    ]);
  });

  it("refuses a reading that is not a number", () => {
    const textual = table("rep", "repeatability", [
      { key: "r1", label: "Leitura", type: "text", role: "reading" },
    ]);
    expect(inputCodes(withTables(textual))).toEqual([
      "INPUT_READING_NOT_NUMBER",
    ]);
  });

  it("refuses a repeatability table with no reading", () => {
    const empty = table("rep", "repeatability", [
      { key: "cond", label: "Condição", type: "text", role: "condition" },
      { key: "l1", label: "Leitura 1", type: "number" },
    ]);
    expect(inputCodes(withTables(empty))).toEqual([
      "INPUT_TABLE_READINGS_MISSING",
    ]);
  });

  it("refuses an eccentricity table without the position of the load", () => {
    const unplaced = table("ecc", "eccentricity", [
      reading("before", "before"),
    ]);
    expect(inputCodes(withTables(unplaced))).toEqual([
      "INPUT_ECCENTRICITY_POSITION_MISSING",
    ]);
  });

  it("takes one unphased reading per position, and refuses an unphased reading beside another, and two readings in one phase", () => {
    const single = table("ecc", "eccentricity", [
      { key: "pos", label: "Posição", type: "text", role: "position" },
      reading("reading"),
    ]);
    expect(inputCodes(withTables(single))).toEqual([]);
    const unphased = table("ecc", "eccentricity", [
      { key: "pos", label: "Posição", type: "text", role: "position" },
      reading("reading"),
      reading("after", "after"),
    ]);
    const twice = table("ecc", "eccentricity", [
      ...ECCENTRICITY.columns,
      reading("again", "before"),
    ]);
    expect(inputCodes(withTables(unphased))).toEqual([
      "INPUT_ECCENTRICITY_READING_PHASE",
    ]);
    expect(inputCodes(withTables(twice))).toEqual([
      "INPUT_ECCENTRICITY_READING_PHASE",
    ]);
  });

  it("refuses a point column the table does not have", () => {
    const draft = withTables();
    const [points] = draft.inputs;
    expect(
      inputCodes({
        ...draft,
        inputs:
          points?.kind === "table" ? [{ ...points, pointColumn: "x" }] : [],
      }),
    ).toEqual(["INPUT_POINT_COLUMN_UNKNOWN"]);
  });
});

describe("a table of the certificate's results declares its points", () => {
  function undeclared(): MethodDraft {
    const draft = withTables();
    return {
      ...draft,
      inputs: draft.inputs.map((input) => {
        if (input.kind !== "table") return input;
        const { role: _role, pointColumn: _point, ...rest } = input;
        return rest;
      }),
    };
  }

  it("warns on a draft, so that an author can work incrementally", () => {
    const found = diagnosticsOf(undeclared()).filter((item) =>
      item.code.startsWith("INPUT_"),
    );
    expect(found.map((item) => [item.code, item.severity])).toEqual([
      ["INPUT_RESULTS_TABLE_ROLE_MISSING", "warning"],
      ["INPUT_POINT_COLUMN_MISSING", "warning"],
    ]);
  });

  it("refuses to publish it", () => {
    const found = diagnosticsOf(undeclared(), true).filter((item) =>
      item.code.startsWith("INPUT_"),
    );
    expect(found.map((item) => [item.code, item.severity])).toEqual([
      ["INPUT_RESULTS_TABLE_ROLE_MISSING", "error"],
      ["INPUT_POINT_COLUMN_MISSING", "error"],
    ]);
  });
});

describe("every published method can fill a certificate", () => {
  it("warns on a draft with no certificate table and refuses to publish it", () => {
    const draft = validDraft();
    const asDraft = diagnosticsOf(draft).find(
      (item) => item.code === "METHOD_CERTIFICATE_TABLE_MISSING",
    );
    const published = compileMethodDraft(draft, {
      engine,
      requirePublishable: true,
    });
    expect(asDraft?.severity).toBe("warning");
    expect(published.ok).toBe(false);
    expect(
      published.diagnostics.find(
        (item) => item.code === "METHOD_CERTIFICATE_TABLE_MISSING",
      )?.severity,
    ).toBe("error");
  });

  it("publishes the shared minimal certifiable method", () => {
    const published = compileMethodDraft(certifiable(validDraft()), {
      engine,
      requirePublishable: true,
    });
    expect(published.ok).toBe(true);
  });
});

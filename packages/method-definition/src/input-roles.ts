import {
  TABLE_ROLE_OF_COLUMN_ROLE,
  type MethodTableColumnRole,
  type MethodTableRole,
} from "@calibra-facil/shared";
import {
  reportedResultSets,
  type ReportedResultSet,
} from "@calibra-facil/shared/measurement-report";
import { errorDiagnostic, warningDiagnostic } from "./diagnostics";
import type { MethodDiagnostic, MethodDraft, TableInput } from "./types";

const SINGLE_TABLE_ROLES: readonly MethodTableRole[] = [
  "repeatability",
  "eccentricity",
];

const SINGLE_COLUMN_ROLES: readonly MethodTableColumnRole[] = [
  "position",
  "condition",
];

export type InputRoleOptions = { publishing: boolean };

function tablesOf(draft: MethodDraft): TableInput[] {
  return draft.inputs.flatMap((input) =>
    input.kind === "table" ? [input] : [],
  );
}

function columnPath(table: TableInput, column: string): string {
  return `inputs.${table.key}.columns.${column}`;
}

function certificateResultTables(draft: MethodDraft): Set<string> {
  const sets: ReportedResultSet[] = reportedResultSets({
    formulas: draft.formulas.map((formula) => ({
      outputKey: formula.key,
      scope: formula.scope ?? null,
      reporting: formula.reporting ?? null,
    })),
    measurementModels: draft.measurementModels.map((model) => ({
      key: model.key,
      scope: model.scope ?? null,
      reporting: model.reporting ?? null,
    })),
  });
  return new Set(
    sets.flatMap((set) =>
      set.tableKey !== null &&
      set.outputs.expanded_uncertainty?.includeInCertificate === true
        ? [set.tableKey]
        : [],
    ),
  );
}

function duplicatedTableRoles(tables: readonly TableInput[]) {
  const diagnostics: MethodDiagnostic[] = [];
  for (const role of SINGLE_TABLE_ROLES) {
    const declaring = tables.filter((table) => table.role === role);
    const [first, ...others] = declaring;
    if (!first) continue;
    for (const other of others) {
      diagnostics.push(
        errorDiagnostic(
          "INPUT_TABLE_ROLE_DUPLICATED",
          `${first.key} and ${other.key} both declare the ${role} table; a method has one`,
          `inputs.${other.key}`,
          { role, first: first.key, second: other.key },
        ),
      );
    }
  }
  return diagnostics;
}

function columnRoleDiagnostics(table: TableInput): MethodDiagnostic[] {
  const diagnostics: MethodDiagnostic[] = [];
  for (const column of table.columns) {
    const role = column.role;
    if (!role) continue;
    const expected = TABLE_ROLE_OF_COLUMN_ROLE[role];
    if (expected && table.role !== expected) {
      diagnostics.push(
        errorDiagnostic(
          "INPUT_COLUMN_ROLE_OUTSIDE_TABLE_ROLE",
          `${table.key}.${column.key} declares ${role}, which belongs to a table that declares ${expected}`,
          columnPath(table, column.key),
          { role, expected, table: table.key, column: column.key },
        ),
      );
    }
    if (role === "reading" && column.type !== "number") {
      diagnostics.push(
        errorDiagnostic(
          "INPUT_READING_NOT_NUMBER",
          `${table.key}.${column.key} declares a reading, but is not a number column`,
          columnPath(table, column.key),
          { table: table.key, column: column.key },
        ),
      );
    }
  }
  for (const role of SINGLE_COLUMN_ROLES) {
    const [first, ...others] = table.columns.filter(
      (column) => column.role === role,
    );
    if (!first) continue;
    for (const other of others) {
      diagnostics.push(
        errorDiagnostic(
          "INPUT_COLUMN_ROLE_DUPLICATED",
          `${first.key} and ${other.key} both declare ${role} in ${table.key}`,
          columnPath(table, other.key),
          { role, table: table.key, first: first.key, second: other.key },
        ),
      );
    }
  }
  return diagnostics;
}

function blockTableDiagnostics(table: TableInput): MethodDiagnostic[] {
  if (table.role !== "repeatability" && table.role !== "eccentricity") {
    return [];
  }
  const diagnostics: MethodDiagnostic[] = [];
  const readings = table.columns.filter((column) => column.role === "reading");
  if (readings.length === 0) {
    diagnostics.push(
      errorDiagnostic(
        "INPUT_TABLE_READINGS_MISSING",
        `${table.key} declares the ${table.role} table, but no column declares a reading`,
        `inputs.${table.key}`,
        { role: table.role, table: table.key },
      ),
    );
  }
  if (table.role !== "eccentricity") return diagnostics;
  if (!table.columns.some((column) => column.role === "position")) {
    diagnostics.push(
      errorDiagnostic(
        "INPUT_ECCENTRICITY_POSITION_MISSING",
        `${table.key} declares the eccentricity table, but no column declares the position of the load`,
        `inputs.${table.key}`,
        { table: table.key },
      ),
    );
  }
  const unphased = readings.filter(
    (reading) => reading.phase !== "before" && reading.phase !== "after",
  );
  const single = unphased.length === 1 && readings.length === 1;
  const seen = new Set<string>();
  for (const reading of readings) {
    if (single) break;
    const phase = reading.phase;
    const phased = phase === "before" || phase === "after";
    if (phased && !seen.has(phase)) {
      seen.add(phase);
      continue;
    }
    diagnostics.push(
      errorDiagnostic(
        "INPUT_ECCENTRICITY_READING_PHASE",
        phased
          ? `${table.key} declares more than one reading ${phase} adjustment; the eccentricity test records one per position`
          : `${table.key}.${reading.key} has no phase beside other readings: an eccentricity test records one reading per position, or one before and one after adjustment`,
        columnPath(table, reading.key),
        { table: table.key, column: reading.key },
      ),
    );
  }
  return diagnostics;
}

function resultTableDiagnostics(
  table: TableInput,
  options: InputRoleOptions,
): MethodDiagnostic[] {
  const diagnostics: MethodDiagnostic[] = [];
  const declare = options.publishing ? errorDiagnostic : warningDiagnostic;
  if (table.role !== "calibration_points") {
    diagnostics.push(
      declare(
        "INPUT_RESULTS_TABLE_ROLE_MISSING",
        `${table.key} holds the certificate's result rows; declare it as the table of calibration points`,
        `inputs.${table.key}`,
        { table: table.key },
      ),
    );
  }
  if (table.pointColumn === undefined) {
    diagnostics.push(
      declare(
        "INPUT_POINT_COLUMN_MISSING",
        `${table.key} holds the certificate's result rows; declare the column that identifies each point, which labels the point on the certificate and is compared with the accredited scope`,
        `inputs.${table.key}`,
        { table: table.key },
      ),
    );
  }
  return diagnostics;
}

export function validateInputRoles(
  draft: MethodDraft,
  options: InputRoleOptions,
): MethodDiagnostic[] {
  const tables = tablesOf(draft);
  const resultTables = certificateResultTables(draft);
  const diagnostics = duplicatedTableRoles(tables);
  for (const table of tables) {
    if (
      table.pointColumn !== undefined &&
      !table.columns.some((column) => column.key === table.pointColumn)
    ) {
      diagnostics.push(
        errorDiagnostic(
          "INPUT_POINT_COLUMN_UNKNOWN",
          `${table.key} names ${table.pointColumn} as its point column, but has no such column`,
          `inputs.${table.key}`,
          { table: table.key, column: table.pointColumn },
        ),
      );
    }
    diagnostics.push(...columnRoleDiagnostics(table));
    diagnostics.push(...blockTableDiagnostics(table));
    if (resultTables.has(table.key)) {
      diagnostics.push(...resultTableDiagnostics(table, options));
    }
  }
  return diagnostics;
}

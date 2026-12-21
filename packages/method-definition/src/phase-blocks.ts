import { errorDiagnostic } from "./diagnostics";
import type {
  CalibrationPhase,
  MethodDiagnostic,
  MethodDraft,
  QuantitySource,
  SafeMetadata,
} from "./types";

type PhaseSubject = {
  readonly kind: "formula" | "model";
  readonly key: string;
  readonly path: string;
  readonly metadata: SafeMetadata | undefined;
  readonly reportingPhase: CalibrationPhase | undefined;
  readonly sources: readonly QuantitySource[];
};

type DeclaredColumn = {
  readonly block: string | null;
  readonly phase: CalibrationPhase | null;
};

function phaseOf(value: unknown): CalibrationPhase | null {
  return value === "before" || value === "after" ? value : null;
}

function blockOf(metadata: SafeMetadata | undefined): string | null {
  const block = metadata?.phaseBlock;
  return typeof block === "string" && block.trim() !== "" ? block.trim() : null;
}

export function declaredPhaseBlocks(draft: MethodDraft): string[] {
  const blocks: string[] = [];
  for (const input of draft.inputs) {
    const block = blockOf(input.metadata);
    if (block !== null && !blocks.includes(block)) blocks.push(block);
  }
  return blocks;
}

function columnsOf(draft: MethodDraft): Map<string, DeclaredColumn> {
  const columns = new Map<string, DeclaredColumn>();
  for (const input of draft.inputs) {
    if (input.kind !== "table") continue;
    const block = blockOf(input.metadata);
    for (const column of input.columns) {
      columns.set(`${input.key}.${column.key}`, {
        block,
        phase: phaseOf(column.phase),
      });
    }
  }
  return columns;
}

function subjectsOf(draft: MethodDraft): PhaseSubject[] {
  return [
    ...draft.formulas.map(
      (formula): PhaseSubject => ({
        kind: "formula",
        key: formula.key,
        path: `formulas.${formula.key}`,
        metadata: formula.metadata,
        reportingPhase: formula.reporting?.phase,
        sources: [],
      }),
    ),
    ...draft.measurementModels.map(
      (model): PhaseSubject => ({
        kind: "model",
        key: model.key,
        path: `measurementModels.${model.key}`,
        metadata: model.metadata,
        reportingPhase: model.reporting?.phase,
        sources: model.quantities.flatMap((quantity) =>
          quantity.source === undefined ? [] : [quantity.source],
        ),
      }),
    ),
  ];
}

function otherPhaseSource(
  subject: PhaseSubject,
  block: string,
  phase: CalibrationPhase,
  columns: Map<string, DeclaredColumn>,
  formulaActivation: Map<
    string,
    { block: string | null; phase: CalibrationPhase | null }
  >,
): string | null {
  for (const source of subject.sources) {
    if (source.kind === "table_column") {
      const column = columns.get(`${source.tableKey}.${source.columnKey}`);
      if (
        column !== undefined &&
        column.block === block &&
        column.phase !== null &&
        column.phase !== phase
      ) {
        return `${source.tableKey}_${source.columnKey}`;
      }
    }
    if (source.kind === "formula") {
      const formula = formulaActivation.get(source.key);
      if (
        formula !== undefined &&
        formula.block === block &&
        formula.phase !== null &&
        formula.phase !== phase
      ) {
        return source.key;
      }
    }
  }
  return null;
}

function blockLabels(draft: MethodDraft): Map<string, string> {
  const labels = new Map<string, string>();
  for (const input of draft.inputs) {
    const block = blockOf(input.metadata);
    const label = input.metadata?.phaseBlockLabel;
    if (block !== null && !labels.has(block)) {
      labels.set(
        block,
        typeof label === "string" && label.trim() !== "" ? label.trim() : block,
      );
    }
  }
  return labels;
}

export function validatePhaseBlocks(draft: MethodDraft): MethodDiagnostic[] {
  const blocks = declaredPhaseBlocks(draft);
  const labels = blockLabels(draft);
  const columns = columnsOf(draft);
  const formulaActivation = new Map(
    draft.formulas.map((formula) => [
      formula.key,
      {
        block: blockOf(formula.metadata),
        phase: phaseOf(formula.metadata?.phase),
      },
    ]),
  );
  const diagnostics: MethodDiagnostic[] = [];
  for (const subject of subjectsOf(draft)) {
    const block = blockOf(subject.metadata);
    const phase = phaseOf(subject.metadata?.phase);
    const details = { kind: subject.kind, key: subject.key };
    if (block === null) {
      if (phase !== null) {
        diagnostics.push(
          errorDiagnostic(
            "PHASE_WITHOUT_BLOCK",
            `${subject.key} is evaluated ${phase} adjustment but names no phase block`,
            subject.path,
            { ...details, phase },
          ),
        );
      }
      continue;
    }
    if (!blocks.includes(block)) {
      diagnostics.push(
        errorDiagnostic(
          "PHASE_BLOCK_UNDECLARED",
          `${subject.key} belongs to the phase block ${block}, which no input declares`,
          subject.path,
          { ...details, block },
        ),
      );
      continue;
    }
    if (
      subject.reportingPhase !== undefined &&
      subject.reportingPhase !== phase
    ) {
      diagnostics.push(
        errorDiagnostic(
          "PHASE_REPORTING_MISMATCH",
          `${subject.key} is reported ${subject.reportingPhase} adjustment but evaluated ${phase ?? "in both phases"}`,
          subject.path,
          {
            ...details,
            block,
            blockLabel: labels.get(block) ?? block,
            reportingPhase: subject.reportingPhase,
            phase,
          },
        ),
      );
    }
    if (phase === null) continue;
    const other = otherPhaseSource(
      subject,
      block,
      phase,
      columns,
      formulaActivation,
    );
    if (other !== null) {
      diagnostics.push(
        errorDiagnostic(
          "PHASE_READS_OTHER_PHASE",
          `${subject.key} is evaluated ${phase} adjustment but reads ${other}, recorded in the other phase`,
          subject.path,
          {
            ...details,
            block,
            blockLabel: labels.get(block) ?? block,
            phase,
            source: other,
          },
        ),
      );
    }
  }
  return diagnostics;
}

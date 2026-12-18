import type {
  CalibrationPhase,
  CalibrationPhaseSnapshot,
  PlanActivation,
  PlanListItem,
  PlanReference,
  PlanStep,
  SafeMetadata,
} from "./types";

export function activationOf(
  metadata: SafeMetadata | undefined,
): PlanActivation | undefined {
  const phaseBlock = metadata?.phaseBlock;
  if (typeof phaseBlock !== "string" || phaseBlock.trim() === "") {
    return undefined;
  }
  const phase = metadata?.phase;
  return phase === "before" || phase === "after"
    ? { phaseBlock, phase }
    : { phaseBlock };
}

function phaseSelectionActive(
  phaseBlock: string,
  phase: CalibrationPhase,
  phases: CalibrationPhaseSnapshot | undefined,
): boolean {
  const mode = phases?.blocks?.[phaseBlock]?.mode ?? "before_and_after";
  if (mode === "before_only") return phase === "before";
  if (mode === "after_only") return phase === "after";
  return mode !== "not_performed";
}

export function isActive(
  activation: PlanActivation | undefined,
  phases: CalibrationPhaseSnapshot | undefined,
): boolean {
  if (activation === undefined) return true;
  if (phases?.blocks?.[activation.phaseBlock]?.mode === "not_performed") {
    return false;
  }
  if (activation.phase === undefined) return true;
  return phaseSelectionActive(activation.phaseBlock, activation.phase, phases);
}

export function isColumnActive(
  tableActivation: PlanActivation | undefined,
  columnPhase: CalibrationPhase | "always" | undefined,
  phases: CalibrationPhaseSnapshot | undefined,
): boolean {
  if (tableActivation === undefined) return true;
  if (phases?.blocks?.[tableActivation.phaseBlock]?.mode === "not_performed") {
    return false;
  }
  if (columnPhase === undefined || columnPhase === "always") return true;
  return phaseSelectionActive(tableActivation.phaseBlock, columnPhase, phases);
}

function referencedStep(reference: PlanReference): string | undefined {
  return reference.kind === "step" || reference.kind === "rowStep"
    ? reference.name
    : undefined;
}

function itemStep(item: PlanListItem): string | undefined {
  if (item.kind === "reference") return referencedStep(item.reference);
  if (item.kind === "series" && item.series.kind === "rowSteps") {
    return item.series.name;
  }
  return undefined;
}

export function stepDependencies(step: PlanStep): string[] {
  const names =
    step.kind === "formula"
      ? Object.values(step.references).map(referencedStep)
      : step.items.map(itemStep);
  return [
    ...new Set(names.filter((name): name is string => name !== undefined)),
  ];
}

export type OrderedSteps = {
  steps: PlanStep[];
  cycles: string[][];
};

export function orderSteps(
  roots: readonly string[],
  byName: ReadonlyMap<string, PlanStep>,
): OrderedSteps {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const steps: PlanStep[] = [];
  const cycles: string[][] = [];

  function visit(name: string, trail: string[]): void {
    if (visited.has(name)) return;
    if (visiting.has(name)) {
      cycles.push([...trail.slice(trail.indexOf(name)), name]);
      return;
    }
    const step = byName.get(name);
    if (step === undefined) return;
    visiting.add(name);
    for (const dependency of stepDependencies(step)) {
      visit(dependency, [...trail, name]);
    }
    visiting.delete(name);
    visited.add(name);
    steps.push(step);
  }

  for (const root of roots) visit(root, []);
  return { steps, cycles };
}

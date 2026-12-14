export interface RuleContext {
  readonly filename: string;
  readonly sourceCode: {
    readonly text: string;
    getAllComments?(): readonly SourceComment[];
  };
  readonly options?: readonly unknown[];
  report(descriptor: { node: unknown; message: string }): void;
}

interface SourceComment {
  readonly type: "Line" | "Block" | "Shebang";
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

type RuleVisitor = (node: unknown) => void;

export interface RuleModule {
  meta: {
    type: "problem";
    docs: { description: string };
    schema?: readonly unknown[];
  };
  create(context: RuleContext): Record<string, RuleVisitor | undefined>;
}

export type UnknownRecord = Record<string, unknown>;

export function toRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" ? Object(value) : null;
}

export function importSourceOf(node: unknown): string | null {
  const record = toRecord(node);
  const source = record ? toRecord(record.source) : null;
  const value = source?.value;
  return typeof value === "string" ? value : null;
}

export function importedNamesOf(node: unknown): string[] {
  const record = toRecord(node);
  const specifiers = record?.specifiers;
  if (!Array.isArray(specifiers)) return [];

  const names: string[] = [];
  for (const specifier of specifiers) {
    const spec = toRecord(specifier);
    if (spec?.type !== "ImportSpecifier") continue;
    const imported = toRecord(spec.imported);
    if (typeof imported?.name === "string") names.push(imported.name);
    else if (typeof imported?.value === "string") names.push(imported.value);
  }
  return names;
}

export function normalizedFilename(context: RuleContext): string {
  return context.filename.replaceAll("\\", "/");
}

export function resolveRelativeImport(
  filename: string,
  source: string,
): string | null {
  if (!source.startsWith(".")) return null;
  const base = filename.split("/").slice(0, -1);
  for (const segment of source.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") base.pop();
    else base.push(segment);
  }
  return base.join("/");
}

export type Baseline = ReadonlyMap<string, number>;

export function baselineFor(baseline: Baseline, filename: string): number {
  const normalized = filename.replaceAll("\\", "/");
  for (const [suffix, count] of baseline) {
    if (normalized.endsWith(suffix)) return count;
  }
  return 0;
}

export function createRatchet(baseline: Baseline, filename: string) {
  const allowed = baselineFor(baseline, filename);
  let seen = 0;
  return {
    exceeds(): boolean {
      seen += 1;
      return seen > allowed;
    },
    staleMessage(baselineName: string): string | null {
      if (seen >= allowed) return null;
      return `The ${baselineName} entry for this file allows ${allowed} occurrence${allowed === 1 ? "" : "s"} but only ${seen} remain: lower it to ${seen} (delete it when 0) in packages/oxlint-plugin-calibra, so it cannot allow a new one.`;
    },
  };
}

export function staleBaselineVisitor(
  context: RuleContext,
  ratchet: ReturnType<typeof createRatchet>,
  baselineName: string,
): (program: unknown) => void {
  return (program) => {
    const message = ratchet.staleMessage(baselineName);
    if (message) context.report({ node: program, message });
  };
}

const TEST_FILE_PATTERN = /(\.(test|spec)\.[cm]?[jt]sx?$|\/__tests__\/)/;

export function isTestFile(filename: string): boolean {
  return TEST_FILE_PATTERN.test(filename.replaceAll("\\", "/"));
}

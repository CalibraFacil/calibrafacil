// Minimal structural typings + shared helpers for the calibra oxlint plugin
// oxlint's JS-plugin API is ESLint-shaped: a rule exposes
// `create(context)` returning ESTree visitors. We type only the slice we read
// (import sources and specifier names) instead of depending on a full ESTree
// type package — the rules fail closed on unexpected shapes.

export interface RuleContext {
  /** Absolute path of the file being linted. */
  readonly filename: string;
  /** The linted file's source text (ESLint-compatible `context.sourceCode`). */
  readonly sourceCode: {
    readonly text: string;
    getAllComments?(): readonly SourceComment[];
  };
  /** The options of the rule in the oxlint config (ESLint-compatible). */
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
    /** JSON schema of the rule options, when it takes any. */
    schema?: readonly unknown[];
  };
  create(context: RuleContext): Record<string, RuleVisitor | undefined>;
}

export type UnknownRecord = Record<string, unknown>;

/** An AST node or node field as a plain record, or null. */
export function toRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" ? Object(value) : null;
}

/** The string source of an import/export-from/dynamic-import node, if any. */
export function importSourceOf(node: unknown): string | null {
  const record = toRecord(node);
  const source = record ? toRecord(record.source) : null;
  const value = source?.value;
  return typeof value === "string" ? value : null;
}

/**
 * Imported (not local-alias) names of an ImportDeclaration's named specifiers.
 * `import { useSearch as s }` yields "useSearch".
 */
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
    // `import { "useSearch" as s }` string-literal form.
    else if (typeof imported?.value === "string") names.push(imported.value);
  }
  return names;
}

/** Forward-slash form of the linted file's path. */
export function normalizedFilename(context: RuleContext): string {
  return context.filename.replaceAll("\\", "/");
}

/**
 * Resolve a relative import against the importing file, POSIX-style, so
 * `apps/web/src/a.ts` importing `../../../api/src/x` can be checked against
 * repo-layout patterns. Non-relative sources return null.
 */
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

/**
 * LEGACY_BASELINE ratchet: existing violations are
 * grandfathered as an exact per-file count; net-new occurrences fail. An
 * unlisted file must have zero. Keys are repo-relative path suffixes.
 */
export type Baseline = ReadonlyMap<string, number>;

export function baselineFor(baseline: Baseline, filename: string): number {
  const normalized = filename.replaceAll("\\", "/");
  for (const [suffix, count] of baseline) {
    if (normalized.endsWith(suffix)) return count;
  }
  return 0;
}

/**
 * Per-file occurrence counter honoring the baseline allowance, and the other half
 * of the ratchet: an entry that allows more than the file has is stale (a
 * migrated site whose entry stayed would keep allowing new ones).
 */
export function createRatchet(baseline: Baseline, filename: string) {
  const allowed = baselineFor(baseline, filename);
  let seen = 0;
  return {
    /** True when this occurrence exceeds the grandfathered allowance. */
    exceeds(): boolean {
      seen += 1;
      return seen > allowed;
    },
    /**
     * Call once the whole file was visited (`Program:exit`): the message to report
     * when the file's baseline entry allows more occurrences than remain, else null.
     */
    staleMessage(baselineName: string): string | null {
      if (seen >= allowed) return null;
      return `The ${baselineName} entry for this file allows ${allowed} occurrence${allowed === 1 ? "" : "s"} but only ${seen} remain: lower it to ${seen} (delete it when 0) in packages/oxlint-plugin-calibra, so it cannot allow a new one.`;
    },
  };
}

/** The `Program:exit` visitor that reports a stale baseline entry of the file. */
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

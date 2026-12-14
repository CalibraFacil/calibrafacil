import {
  importSourceOf,
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

const ROUTES_PATTERN = /(^|\/)apps\/api\/src\/domains\/[^/]+\/routes\//;
const DB_PACKAGE = "@calibra-facil/db";

const SKIPPED_KEYS = new Set(["parent", "tokens", "comments", "loc", "range"]);
const MAX_DEPTH = 400;

const RAW_EXPORTS = new Set(["db", "getDb", "systemDb", "getSystemDb"]);

type Bindings = {
  names: Set<string>;
  namespaces: Set<string>;
};

function dbBindings(program: UnknownRecord): Bindings {
  const names = new Set<string>();
  const namespaces = new Set<string>();
  const body = program.body;
  if (!Array.isArray(body)) return { names, namespaces };
  for (const statement of body) {
    const record = toRecord(statement);
    if (record?.type !== "ImportDeclaration") continue;
    const specifiers = record.specifiers;
    if (!Array.isArray(specifiers)) continue;
    const fromPackage = importSourceOf(record) === DB_PACKAGE;
    for (const specifier of specifiers) {
      const spec = toRecord(specifier);
      const local = toRecord(spec?.local);
      if (typeof local?.name !== "string") continue;
      if (spec?.type === "ImportNamespaceSpecifier" && fromPackage) {
        namespaces.add(local.name);
        continue;
      }
      if (spec?.type !== "ImportSpecifier") continue;
      const imported = toRecord(spec.imported);
      const importedName = imported?.name ?? imported?.value;
      if (typeof importedName === "string" && RAW_EXPORTS.has(importedName)) {
        names.add(local.name);
      }
    }
  }
  return { names, namespaces };
}

function isDynamicDbImport(record: UnknownRecord): boolean {
  if (record.type === "ImportExpression") {
    return importSourceOf(record) === DB_PACKAGE;
  }
  if (record.type !== "CallExpression") return false;
  if (toRecord(record.callee)?.type !== "Import") return false;
  const args = record.arguments;
  return Array.isArray(args) && toRecord(args[0])?.value === DB_PACKAGE;
}

function isRawReExport(record: UnknownRecord): boolean {
  if (record.type === "ExportAllDeclaration") {
    return importSourceOf(record) === DB_PACKAGE;
  }
  if (record.type !== "ExportNamedDeclaration") return false;
  if (importSourceOf(record) === null) return false;
  const specifiers = record.specifiers;
  if (!Array.isArray(specifiers)) return false;
  return specifiers.some((specifier) => {
    const local = toRecord(toRecord(specifier)?.local);
    const name = local?.name ?? local?.value;
    return typeof name === "string" && RAW_EXPORTS.has(name);
  });
}

function isReference(
  node: UnknownRecord,
  parent: UnknownRecord | null,
  key: string | null,
): boolean {
  switch (parent?.type) {
    case "ImportSpecifier":
    case "ImportDefaultSpecifier":
    case "ImportNamespaceSpecifier":
      return false;
    case "MemberExpression":
      return !(key === "property" && parent.computed !== true);
    case "Property":
    case "PropertyDefinition":
    case "MethodDefinition":
      return !(key === "key" && parent.computed !== true);
    default:
      return node.type === "Identifier";
  }
}

function isNamespaceUse(
  parent: UnknownRecord | null,
  key: string | null,
): boolean {
  if (parent?.type === "ImportNamespaceSpecifier") return false;
  if (parent?.type !== "MemberExpression" || key !== "object") return true;
  if (parent.computed === true) return true;
  const property = toRecord(parent.property);
  return typeof property?.name === "string" && RAW_EXPORTS.has(property.name);
}

function collectReferences(
  program: UnknownRecord,
  bindings: Bindings,
): unknown[] {
  const { names, namespaces } = bindings;
  const found: unknown[] = [];
  const visit = (
    node: unknown,
    parent: UnknownRecord | null,
    key: string | null,
    depth: number,
  ) => {
    if (depth > MAX_DEPTH) return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, parent, key, depth + 1);
      return;
    }
    const record = toRecord(node);
    if (!record) return;
    if (isDynamicDbImport(record) || isRawReExport(record)) {
      found.push(record);
      return;
    }
    if (
      record.type === "Identifier" &&
      typeof record.name === "string" &&
      namespaces.has(record.name) &&
      isNamespaceUse(parent, key)
    ) {
      found.push(record);
      return;
    }
    if (
      record.type === "Identifier" &&
      typeof record.name === "string" &&
      names.has(record.name) &&
      isReference(record, parent, key)
    ) {
      found.push(record);
      return;
    }
    for (const childKey of Object.keys(record)) {
      if (SKIPPED_KEYS.has(childKey)) continue;
      visit(
        record[childKey],
        typeof record.type === "string" ? record : parent,
        childKey,
        depth + 1,
      );
    }
  };
  visit(program, null, null, 0);
  return found;
}

const USE_MESSAGE =
  "Routes do not query through the global db: take an org-bound handle with orgDb(organizationId) from apps/api/src/lib/org-db.ts (forOrg from @calibra-facil/db/for-org), which adds the organization predicate to every statement. Cross-organization lookups belong in a lib module with a reason in tenant-sql-allowlist.ts.";

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ratchet: apps/api routes may not use the raw global db; use the org-bound handle (forOrg).",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!ROUTES_PATTERN.test(filename) || isTestFile(filename)) return {};

    return {
      Program(program: unknown) {
        const root = toRecord(program);
        if (!root) return;
        const found = collectReferences(root, dbBindings(root));

        for (const reference of found) {
          context.report({ node: reference, message: USE_MESSAGE });
        }
      },
    };
  },
};

export default rule;

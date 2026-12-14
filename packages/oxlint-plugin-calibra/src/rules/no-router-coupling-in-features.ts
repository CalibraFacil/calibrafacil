import {
  importedNamesOf,
  importSourceOf,
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";

const FEATURES_PATTERN = /(^|\/)apps\/web\/src\/features\//;
const ROUTER_MODULE = "@tanstack/react-router";
const BANNED_IMPORTS = new Set(["createFileRoute", "useParams", "useSearch"]);

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow createFileRoute/useParams/useSearch imports inside apps/web/src/features — route adapters pass params/search in as props.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!FEATURES_PATTERN.test(filename) || isTestFile(filename)) return {};

    return {
      ImportDeclaration(node: unknown) {
        if (importSourceOf(node) !== ROUTER_MODULE) return;
        const banned = importedNamesOf(node).filter((name) =>
          BANNED_IMPORTS.has(name),
        );
        for (const name of banned) {
          context.report({
            node,
            message: `Feature modules must not import ${name} from ${ROUTER_MODULE} — the route adapter in apps/web/src/routes owns router coupling and passes params/search as props (docs/architecture/web-frontend-architecture.md).`,
          });
        }
      },
    };
  },
};

export default rule;

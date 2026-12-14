import {
  importSourceOf,
  normalizedFilename,
  resolveRelativeImport,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";

const LOW_LAYER_PATTERN =
  /(^|\/)apps\/(web|portal)\/src\/(components|lib|utils|hooks)\//;
const FEATURES_ALIAS = /^@\/features(\/|$)/;
const FEATURES_PATH = /(^|\/)apps\/(web|portal)\/src\/features(\/|$)/;

function isFeatureImport(filename: string, source: string): boolean {
  if (FEATURES_ALIAS.test(source)) return true;
  const resolved = resolveRelativeImport(filename, source);
  return resolved !== null && FEATURES_PATH.test(resolved);
}

const MESSAGE =
  "apps/{web,portal}/src/{components,lib,utils,hooks} must not import features/* — low layers depend on nothing above them. Move the shared piece down into the low layer (or the feature-specific file into its feature) instead. See docs/architecture/web-frontend-architecture.md and portal-frontend.md.";

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow apps/{web,portal}/src/{components,lib,utils,hooks} from importing the same app's features/**.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!LOW_LAYER_PATTERN.test(filename)) return {};

    const check = (node: unknown) => {
      const source = importSourceOf(node);
      if (source === null || !isFeatureImport(filename, source)) return;
      context.report({ node, message: MESSAGE });
    };

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

export default rule;

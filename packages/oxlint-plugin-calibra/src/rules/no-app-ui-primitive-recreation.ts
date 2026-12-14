import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  importSourceOf,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";

const APP_UI_FILE =
  /(^|\/)apps\/(?:web|portal)\/src\/components\/ui\/([^/]+)\.tsx?$/;
const SHARED_UI_APP = /(^|\/)apps\/(?:web|portal)\//;
const APP_UI_IMPORT = /^@\/components\/ui\/([^/]+)$/;

const COMPONENTS_DIR = new URL("../../../ui/src/components/", import.meta.url);

function packageComponentNames(): ReadonlySet<string> {
  try {
    return new Set(
      readdirSync(fileURLToPath(COMPONENTS_DIR))
        .filter((entry) => entry.endsWith(".tsx") && !entry.includes(".test."))
        .map((entry) => entry.slice(0, -".tsx".length)),
    );
  } catch {
    return new Set();
  }
}

const OWNED = packageComponentNames();

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow app-local components/ui re-creations of @calibra-facil/ui components and imports of their old app-local paths.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!SHARED_UI_APP.test(filename)) return {};

    return {
      Program(node: unknown) {
        const name = APP_UI_FILE.exec(filename)?.[2];
        if (name === undefined || !OWNED.has(name)) return;
        context.report({
          node,
          message: `components/ui/${name} re-creates a @calibra-facil/ui component. Import it from "@calibra-facil/ui/${name}" and change packages/ui/src/components/${name}.tsx if it needs to behave differently.`,
        });
      },
      ImportDeclaration(node: unknown) {
        const source = importSourceOf(node);
        const name =
          source === null ? undefined : APP_UI_IMPORT.exec(source)?.[1];
        if (name === undefined || !OWNED.has(name)) return;
        context.report({
          node,
          message: `"@/components/ui/${name}" is not where ${name} lives any more. Import it from "@calibra-facil/ui/${name}".`,
        });
      },
    };
  },
};

export default rule;

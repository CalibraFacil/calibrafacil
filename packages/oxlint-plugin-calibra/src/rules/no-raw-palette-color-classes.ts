import {
  baselineFor,
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";
import { countRawPaletteClasses, FEATURES_PATTERN } from "../lib/palette.ts";
import { PALETTE_BASELINE } from "../lib/palette-baseline.ts";

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ratchet: no new raw Tailwind palette colour classes (text-red-500, bg-emerald-600/10, ...) in apps/*/src/features — use status-tone / theme tokens.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (!FEATURES_PATTERN.test(filename) || isTestFile(filename)) return {};

    const allowed = baselineFor(PALETTE_BASELINE, filename);

    return {
      Program(node: unknown) {
        const found = countRawPaletteClasses(context.sourceCode.text);
        if (found <= allowed) return;
        context.report({
          node,
          message: `${found} raw Tailwind palette colour classes (text-red-500, bg-emerald-600/10, ...) but this file is allowed ${allowed}. Status colour comes from the shared vocabulary: use STATUS_TONE[tone] from @calibra-facil/ui/status-tone, or a theme token (text-destructive, bg-primary/10, text-muted-foreground), instead of a palette step.`,
        });
      },
    };
  },
};

export default rule;

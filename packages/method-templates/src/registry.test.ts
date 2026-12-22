import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  parseCompiledMethod,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

import { VERIFY_MARKER_TEXT } from "@calibra-facil/shared/verify-marker";
import { listTemplates } from "./registry";
import type { TemplateModule } from "./types";

const engine = await loadMathEngine();

describe("method-templates registry — publishable oracle", () => {
  for (const template of listTemplates()) {
    describe(template.key, () => {
      const hasScenarios = template.previewScenarios.length > 0;
      const result = compileMethodDraft(template.buildDraft(), {
        engine,
        previewScenarios: [...template.previewScenarios],
        requirePublishable: hasScenarios,
        includePreviewScenariosInFingerprint: false,
      });

      it("compiles without errors", () => {
        if (!result.ok) {
          throw new Error(
            `compile failed:\n${result.diagnostics
              .map((d) => `  ${d.code}: ${d.message}`)
              .join("\n")}`,
          );
        }
        expect(result.ok).toBe(true);
      });

      it("compiles to a method the compiled-method schema accepts, as stored", () => {
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const stored: unknown = JSON.parse(JSON.stringify(result.method));
        expect(parseCompiledMethod(stored)).toEqual(stored);
      });

      it("passes every declared preview scenario", () => {
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        for (const preview of result.previewResults) {
          expect(preview.passed, `scenario "${preview.scenarioKey}"`).toBe(
            true,
          );
        }
      });
    });
  }
});

function collectDefinitionKeys(template: TemplateModule): Set<string> {
  const keys = new Set<string>();
  const KEY_PROPS = new Set(["key", "outputKey", "name", "symbol"]);
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry);
      return;
    }
    if (value !== null && typeof value === "object") {
      for (const [prop, val] of Object.entries(value)) {
        if (KEY_PROPS.has(prop) && typeof val === "string") keys.add(val);
        visit(val);
      }
    }
  };
  const def = template.productDefinition;
  visit(def.dataFields);
  visit(def.formulas);
  visit(def.uncertaintyParams);
  visit(def.measurementModels);
  return keys;
}

describe("method-templates governance — picker contract", () => {
  for (const template of listTemplates()) {
    const governance = template.governance;
    if (!governance) continue;

    describe(template.key, () => {
      it("is complete (summary, measurand, sources, verificarItems, reviewStatus)", () => {
        expect(governance.summary.trim().length).toBeGreaterThan(0);
        expect(governance.measurand.trim().length).toBeGreaterThan(0);
        expect(governance.sources.length).toBeGreaterThan(0);
        expect(governance.verificarItems.length).toBeGreaterThan(0);
        expect(governance.reviewStatus).toBe("draft_pending_revalidation");
        for (const source of governance.sources) {
          expect(source.title.trim().length, "source title").toBeGreaterThan(0);
          expect(
            source.edition.trim().length,
            "source edition",
          ).toBeGreaterThan(0);
        }
      });

      it("verificarItems fieldKeys resolve to real definition keys", () => {
        const known = collectDefinitionKeys(template);
        for (const item of governance.verificarItems) {
          for (const fieldKey of item.fieldKeys ?? []) {
            expect(known.has(fieldKey), `fieldKey "${fieldKey}"`).toBe(true);
          }
        }
      });

      it("does not understate the verification markers in the definition", () => {
        const serialized = JSON.stringify(
          template.productDefinition.certificateContent ?? {},
        );
        const literalMarkers =
          serialized.split(VERIFY_MARKER_TEXT["pt-BR"]).length - 1;
        expect(governance.verificarItems.length).toBeGreaterThanOrEqual(
          literalMarkers,
        );
      });

      const workedExample = governance.workedExample;
      if (workedExample) {
        it("workedExample.scenarioKey exists in previewScenarios", () => {
          const scenarioKeys = template.previewScenarios.map((s) => s.key);
          expect(scenarioKeys).toContain(workedExample.scenarioKey);
        });

        if (workedExample.provenance === "cited_guide_table") {
          it("cited_guide_table workedExample matches its scenario's shipped expected", () => {
            expect(workedExample.source.trim().length).toBeGreaterThan(0);
            const scenario = template.previewScenarios.find(
              (s) => s.key === workedExample.scenarioKey,
            );
            const formulas = scenario?.expected?.formulas ?? {};
            const models = scenario?.expected?.measurementModels ?? {};
            const shippedOf = (key: string) => {
              const [model, field] = key.split(".");
              if (field === undefined) return formulas[key];
              const figures = models[model ?? ""];
              return figures === undefined
                ? undefined
                : Object.entries(figures).find(([name]) => name === field)?.[1];
            };
            for (const [key, value] of Object.entries(workedExample.expected)) {
              const shipped = shippedOf(key);
              const representative = Array.isArray(shipped)
                ? shipped[0]
                : shipped;
              expect(String(representative), `expected.${key}`).toBe(value);
            }
          });
        }
      }

      it("governance prose is pt-BR (no English stopwords)", () => {
        const EN_STOPWORDS =
          /\b(the|and|with|assumed|uncertainty|readings?|weights?|combined?|applies|OMITTED)\b/i;
        const prose = [
          governance.summary,
          governance.measurand,
          ...governance.conformanceNotes.map((note) => note.note),
          ...governance.verificarItems.map((entry) => entry.item),
          ...governance.omittedComponents.map(
            (component) => component.component,
          ),
          ...governance.omittedComponents.map(
            (component) => component.appliesWhen ?? "",
          ),
        ];
        for (const text of prose) {
          const match = EN_STOPWORDS.exec(text);
          expect(
            match,
            `English stopword "${match?.[0] ?? ""}" in: ${text.slice(0, 70)}`,
          ).toBeNull();
        }
      });
    });
  }
});

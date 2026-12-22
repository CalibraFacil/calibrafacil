import { describe, expect, it } from "vitest";
import { compileMethodDraft } from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import { METHOD_TEMPLATE_LANGUAGES } from "@calibra-facil/schemas";
import {
  columnWithRole,
  declaredTable,
  pointColumnKeyOf,
  readingColumnInPhase,
  readingColumns,
} from "@calibra-facil/shared/measurement-report";

import { buildDraft as buildMassBalanceDraft } from "./templates/mass-balance";
import { massBalanceTranslations } from "./translations/mass-balance";
import { localizeTemplateSource, translationFor } from "./localization";
import { localization as massBalance } from "./templates/mass-balance";
import { listTemplates } from "./registry";

const engine = await loadMathEngine();

describe("every template declares its tables and the columns that matter", () => {
  for (const language of METHOD_TEMPLATE_LANGUAGES) {
    for (const template of listTemplates(language)) {
      it(`${template.key} (${language}) declares its calibration points and their point column`, () => {
        const fields = template.productDefinition.dataFields;
        const points = declaredTable(fields, "calibration_points");
        expect(points).not.toBeNull();
        expect(pointColumnKeyOf(points)).not.toBeNull();
        const compiled = compileMethodDraft(template.buildDraft(), { engine });
        expect(
          compiled.diagnostics.filter((item) => item.code.startsWith("INPUT_")),
        ).toEqual([]);
      });
    }
  }
});

describe("the example balance method declares repeatability and eccentricity", () => {
  for (const language of METHOD_TEMPLATE_LANGUAGES) {
    it(`in ${language}`, () => {
      const source = localizeTemplateSource(
        massBalance.source,
        translationFor(massBalanceTranslations, language),
      );
      const fields = source.dataFields.map((field) => ({
        key: String(field.key),
        tableRole: typeof field.tableRole === "string" ? field.tableRole : null,
        columns: Array.isArray(field.columns)
          ? field.columns.flatMap((column: unknown) =>
              typeof column === "object" && column !== null
                ? [
                    {
                      key: String(Reflect.get(column, "key")),
                      role: Reflect.get(column, "role"),
                      phase: Reflect.get(column, "phase"),
                    },
                  ]
                : [],
            )
          : [],
      }));
      const repeatability = declaredTable(fields, "repeatability");
      const eccentricity = declaredTable(fields, "eccentricity");
      expect(columnWithRole(repeatability, "condition")?.key).toBe("condicao");
      expect(
        readingColumns(repeatability, "before").map((column) => column.key),
      ).toEqual([
        "leitura_1",
        "leitura_2",
        "leitura_3",
        "leitura_4",
        "leitura_5",
      ]);
      expect(columnWithRole(eccentricity, "position")?.key).toBe("posicao");
      expect(readingColumnInPhase(eccentricity, "before")?.key).toBe("antes");
      expect(readingColumnInPhase(eccentricity, "after")?.key).toBe("apos");
      const compiled = compileMethodDraft(buildMassBalanceDraft({ language }), {
        engine,
      });
      expect(
        compiled.diagnostics.filter((item) => item.code.startsWith("INPUT_")),
      ).toEqual([]);
    });
  }
});

import { describe, expect, it } from "vitest";
import { findClauseCitation } from "@calibra-facil/shared/clause-citations";
import { METHOD_TEMPLATE_LANGUAGES } from "@calibra-facil/schemas";
import { listTemplates } from "./registry";
import type { TemplateModule } from "./types";

function displayedText(template: TemplateModule): string[] {
  const governance = template.governance;
  return [
    template.productDefinition.description ?? "",
    ...template.previewScenarios.map((scenario) => scenario.label),
    ...(governance
      ? [
          governance.summary,
          governance.measurand,
          ...governance.sources.flatMap((source) => [
            source.title,
            source.edition,
            source.section ?? "",
          ]),
          ...governance.conformanceNotes.flatMap((note) => [
            note.ref,
            note.note,
          ]),
          ...governance.verificarItems.flatMap((item) => [
            item.ref ?? "",
            item.item,
          ]),
          ...governance.omittedComponents.flatMap((component) => [
            component.ref,
            component.component,
            component.appliesWhen ?? "",
          ]),
          governance.workedExample?.source ?? "",
        ]
      : []),
  ];
}

describe("method templates cite documents, not their clause numbers", () => {
  it.each(
    METHOD_TEMPLATE_LANGUAGES.flatMap((language) =>
      listTemplates(language).map(
        (template) => [template.key, language, template] as const,
      ),
    ),
  )("%s in %s", (_key, _language, template) => {
    const citations = displayedText(template).flatMap((text) => {
      const citation = findClauseCitation(text);
      return citation ? [`“${citation}” in “${text.slice(0, 90)}”`] : [];
    });
    expect(citations).toEqual([]);
  });
});

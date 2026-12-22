import type { MethodPreviewScenario } from "@calibra-facil/method-definition";
import type { MethodTemplateLanguage } from "@calibra-facil/schemas";
import { withVerifyMarker } from "@calibra-facil/shared/verify-marker";

import type {
  MetrologyGovernance,
  TemplateSource,
  TemplateTranslation,
  TemplateTranslations,
} from "./types";

type JsonRecord = Record<string, unknown>;

type TextVisitor = (path: string, text: string) => string;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(record: JsonRecord, property: string, index: number): string {
  const id = record[property];
  return typeof id === "string" && id.length > 0 ? id : `#${index}`;
}

function withText(
  record: JsonRecord,
  property: string,
  path: string,
  visit: TextVisitor,
): JsonRecord {
  const value = record[property];
  if (typeof value !== "string" || value.length === 0) return record;
  return { ...record, [property]: visit(path, value) };
}

function visitColumns(
  columns: unknown,
  fieldPath: string,
  visit: TextVisitor,
): unknown {
  if (!Array.isArray(columns)) return columns;
  return columns.map((column: unknown, index) => {
    if (!isJsonRecord(column)) return column;
    const columnPath = `${fieldPath}.column.${idOf(column, "key", index)}`;
    return withText(column, "label", `${columnPath}.label`, visit);
  });
}

function visitDataFields(
  fields: readonly JsonRecord[],
  visit: TextVisitor,
): JsonRecord[] {
  return fields.map((field, index) => {
    const fieldPath = `field.${idOf(field, "key", index)}`;
    let next = withText(field, "label", `${fieldPath}.label`, visit);
    next = withText(
      next,
      "phaseBlockLabel",
      `${fieldPath}.phaseBlockLabel`,
      visit,
    );
    if (next.columns === undefined) return next;
    return { ...next, columns: visitColumns(next.columns, fieldPath, visit) };
  });
}

function visitFormulas(
  formulas: readonly JsonRecord[],
  visit: TextVisitor,
): JsonRecord[] {
  return formulas.map((formula, index) =>
    withText(
      formula,
      "label",
      `formula.${idOf(formula, "outputKey", index)}.label`,
      visit,
    ),
  );
}

function visitQuantities(
  quantities: unknown,
  modelPath: string,
  visit: TextVisitor,
): unknown {
  if (!Array.isArray(quantities)) return quantities;
  return quantities.map((quantity: unknown, index) => {
    if (!isJsonRecord(quantity)) return quantity;
    const quantityPath = `${modelPath}.quantity.${idOf(quantity, "symbol", index)}`;
    return withText(quantity, "label", `${quantityPath}.label`, visit);
  });
}

function visitMeasurementModels(
  models: readonly JsonRecord[],
  visit: TextVisitor,
): JsonRecord[] {
  return models.map((model, index) => {
    const modelPath = `model.${idOf(model, "key", index)}`;
    const next = withText(model, "label", `${modelPath}.label`, visit);
    if (next.quantities === undefined) return next;
    return {
      ...next,
      quantities: visitQuantities(next.quantities, modelPath, visit),
    };
  });
}

function visitSectionItems(
  items: unknown,
  sectionPath: string,
  visit: TextVisitor,
): unknown {
  if (!Array.isArray(items)) return items;
  return items.map((item: unknown, index) => {
    const itemPath = `${sectionPath}.item.${index}`;
    if (typeof item === "string") return visit(itemPath, item);
    if (!isJsonRecord(item)) return item;
    const withTerm = withText(item, "term", `${itemPath}.term`, visit);
    return withText(withTerm, "definition", `${itemPath}.definition`, visit);
  });
}

function visitCertificateContent(
  content: JsonRecord,
  visit: TextVisitor,
): JsonRecord {
  const rule = content.decisionRule;
  const next = isJsonRecord(rule)
    ? {
        ...content,
        decisionRule: withText(
          rule,
          "specification",
          "certificate.decisionRule.specification",
          visit,
        ),
      }
    : content;
  const sections = next.sections;
  if (!Array.isArray(sections)) return next;
  return {
    ...next,
    sections: sections.map((section: unknown, index) => {
      if (!isJsonRecord(section)) return section;
      const sectionPath = `certificate.section.${index}`;
      const titled = withText(section, "title", `${sectionPath}.title`, visit);
      const paragraphs = titled.paragraphs;
      const withParagraphs = Array.isArray(paragraphs)
        ? {
            ...titled,
            paragraphs: paragraphs.map((paragraph: unknown, paragraphIndex) =>
              typeof paragraph === "string"
                ? visit(`${sectionPath}.paragraph.${paragraphIndex}`, paragraph)
                : paragraph,
            ),
          }
        : titled;
      if (withParagraphs.items === undefined) return withParagraphs;
      return {
        ...withParagraphs,
        items: visitSectionItems(withParagraphs.items, sectionPath, visit),
      };
    }),
  };
}

function visitScenarios(
  scenarios: readonly MethodPreviewScenario[],
  visit: TextVisitor,
): MethodPreviewScenario[] {
  return scenarios.map((scenario) => ({
    ...scenario,
    label: visit(`scenario.${scenario.key}.label`, scenario.label),
  }));
}

function optionalText(
  value: string | undefined,
  path: string,
  visit: TextVisitor,
): string | undefined {
  return value === undefined || value.length === 0 ? value : visit(path, value);
}

function visitGovernance(
  governance: MetrologyGovernance,
  visit: TextVisitor,
): MetrologyGovernance {
  const workedExample = governance.workedExample;
  return {
    ...governance,
    summary: visit("governance.summary", governance.summary),
    measurand: visit("governance.measurand", governance.measurand),
    sources: governance.sources.map((source, index) => {
      const sourcePath = `governance.source.${index}`;
      const section = optionalText(
        source.section,
        `${sourcePath}.section`,
        visit,
      );
      return {
        ...source,
        title: visit(`${sourcePath}.title`, source.title),
        edition: visit(`${sourcePath}.edition`, source.edition),
        ...(section === undefined ? {} : { section }),
      };
    }),
    conformanceNotes: governance.conformanceNotes.map((note, index) => ({
      ref: visit(`governance.conformance.${index}.ref`, note.ref),
      note: visit(`governance.conformance.${index}.note`, note.note),
    })),
    verificarItems: governance.verificarItems.map((entry, index) => {
      const ref = optionalText(
        entry.ref,
        `governance.verificar.${index}.ref`,
        visit,
      );
      return {
        ...entry,
        ...(ref === undefined ? {} : { ref }),
        item: visit(`governance.verificar.${index}.item`, entry.item),
      };
    }),
    omittedComponents: governance.omittedComponents.map((component, index) => {
      const appliesWhen = optionalText(
        component.appliesWhen,
        `governance.omitted.${index}.appliesWhen`,
        visit,
      );
      return {
        ref: visit(`governance.omitted.${index}.ref`, component.ref),
        component: visit(
          `governance.omitted.${index}.component`,
          component.component,
        ),
        ...(appliesWhen === undefined ? {} : { appliesWhen }),
      };
    }),
    ...(workedExample
      ? {
          workedExample: {
            ...workedExample,
            source: visit(
              "governance.workedExample.source",
              workedExample.source,
            ),
          },
        }
      : {}),
  };
}

function visitTemplateSource(
  source: TemplateSource,
  visit: TextVisitor,
): TemplateSource {
  return {
    name: visit("name", source.name),
    description: visit("description", source.description),
    dataFields: visitDataFields(source.dataFields, visit),
    formulas: visitFormulas(source.formulas, visit),
    ...(source.coverage ? { coverage: source.coverage } : {}),
    ...(source.measurementModels
      ? {
          measurementModels: visitMeasurementModels(
            source.measurementModels,
            visit,
          ),
        }
      : {}),
    ...(source.curveFits
      ? {
          curveFits: source.curveFits.map((fit, index) =>
            withText(
              fit,
              "label",
              `curveFit.${idOf(fit, "key", index)}.label`,
              visit,
            ),
          ),
        }
      : {}),
    ...(source.validations
      ? {
          validations: source.validations.map((validation, index) =>
            withText(
              validation,
              "message",
              `validation.${idOf(validation, "key", index)}.message`,
              visit,
            ),
          ),
        }
      : {}),
    ...(source.certificateContent
      ? {
          certificateContent: visitCertificateContent(
            source.certificateContent,
            visit,
          ),
        }
      : {}),
    ...(source.previewScenarios
      ? { previewScenarios: visitScenarios(source.previewScenarios, visit) }
      : {}),
    ...(source.governance
      ? { governance: visitGovernance(source.governance, visit) }
      : {}),
  };
}

export function templateText(source: TemplateSource): Record<string, string> {
  const text: Record<string, string> = {};
  visitTemplateSource(source, (path, value) => {
    if (path in text) throw new Error(`Duplicate template text path ${path}`);
    text[path] = value;
    return value;
  });
  return text;
}

export function localizeTemplateSource(
  source: TemplateSource,
  translation: TemplateTranslation | undefined,
): TemplateSource {
  if (!translation) return source;
  return visitTemplateSource(source, (path, value) => {
    const translated = translation[path];
    return typeof translated === "string" && translated.length > 0
      ? translated
      : value;
  });
}

export function withVerifyMarkers(
  source: TemplateSource,
  language: MethodTemplateLanguage,
): TemplateSource {
  const marked = visitTemplateSource(source, (_path, value) =>
    withVerifyMarker(value, language),
  );
  const content = marked.certificateContent;
  const procedureCode = content?.procedureCode;
  if (!content || typeof procedureCode !== "string") return marked;
  return {
    ...marked,
    certificateContent: {
      ...content,
      procedureCode: withVerifyMarker(procedureCode, language),
    },
  };
}

export function templateStructure(source: TemplateSource): TemplateSource {
  return visitTemplateSource(source, () => "");
}

export function translationFor(
  translations: TemplateTranslations,
  language: MethodTemplateLanguage,
): TemplateTranslation | undefined {
  return language === "pt-BR" ? undefined : translations[language];
}

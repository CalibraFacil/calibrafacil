import {
  isTestFile,
  normalizedFilename,
  type RuleContext,
  type RuleModule,
  toRecord,
  type UnknownRecord,
} from "../lib/rule-support.ts";

// The lab app, the client portal and the shared UI package are translated with
// Lingui (docs/architecture/i18n.md): the pt-BR text in the code is the source
// message, wrapped in `t` / `<Trans>` so `lingui extract` takes it to the
// catalogs. Text left outside shows in pt-BR to everyone, whatever language
// they chose.
//
// Flags, in apps/web/src, apps/portal/src and packages/ui/src (tests exempt):
// - JSX text with words in it: `<p>Salvar</p>`;
// - a literal in a text attribute: `aria-label="Fechar"`, `placeholder`,
//   `title`, `alt`, and any prop named like a label/description/message;
// - a literal rendered as a child: `{"Salvar"}`, `{ok ? "Sim" : "Não"}`;
// - a literal handed straight to a toast: `toast.error("Falhou")`;
// - `t` from @lingui/core/macro at module level, where it runs once, before
//   any locale is active, and freezes the text in pt-BR (use `msg` there).
//
// Text that reads the same in every language is let through: no letters,
// acronyms (PDF, CNPJ), units (kgf, °C) and the product name. Anything else
// that must stay as written takes an oxlint-disable comment with the reason.

const SCOPE = /(^|\/)(apps\/(web|portal)\/src|packages\/ui\/src)\//;
const EXCLUDED = /\/routeTree\.gen\.ts$|\/locales\/|\.stories\.tsx?$/;

const WORD = /\p{L}{2,}/u;

const UNITS = new Set([
  "mm",
  "cm",
  "km",
  "nm",
  "µm",
  "kg",
  "kgf",
  "mg",
  "ml",
  "mL",
  "bar",
  "mbar",
  "psi",
  "Pa",
  "kPa",
  "MPa",
  "hPa",
  "Hz",
  "kHz",
  "MHz",
  "mV",
  "kV",
  "mA",
  "ms",
  "min",
  "lbf",
  "Nm",
  "N·m",
  "ppm",
  "lx",
  "dB",
  "rpm",
  "kWh",
  "°C",
  "°F",
]);

const SAME_IN_EVERY_LANGUAGE = new Set([
  "Calibra Fácil",
  "CalibraFácil",
  "ISO/IEC 17025",
  "ABNT NBR ISO/IEC 17025",
]);

/** Acronyms and codes, which no locale translates: PDF, CNPJ, ZPL, QR, ISO 9001. */
const ACRONYM = /^[\p{Lu}\d][\p{Lu}\d./\-_:#+ ]{0,11}$/u;

function needsTranslation(raw: string): boolean {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!WORD.test(text)) return false;
  if (SAME_IN_EVERY_LANGUAGE.has(text) || UNITS.has(text)) return false;
  return !ACRONYM.test(text);
}

// `title`, `placeholder`, `alt` and the aria texts; then any prop whose name
// ends like a text slot: `label`, `emptyLabel`, `description`, `message`, ...
const TEXT_ATTRIBUTE =
  /^(?:aria-(?:label|description|roledescription|valuetext|placeholder)|title|placeholder|alt)$|^(?!data-)[a-zA-Z]*(?:[lL]abel|[dD]escription|[mM]essage|[hH]int|[cC]aption|[hH]eading|[tT]ooltip|[pP]laceholder|[sS]ummary|[lL]egend|[eE]yebrow|[sS]ubtitle|[tT]itle|[tT]ext)$/;

const NOT_TEXT_ATTRIBUTE = /(?:ClassName|Id|Key|Href|Icon|Variant|Tone)$/;

const HINT =
  "Wrap pt-BR text with t`…` (@lingui/core/macro) or <Trans> (@lingui/react/macro) so it reaches the catalogs (docs/architecture/i18n.md).";

/** The text of a string literal or an expression-free template, else null. */
function literalText(node: UnknownRecord | null): string | null {
  if (!node) return null;
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node.type === "TemplateLiteral") {
    const expressions = node.expressions;
    const quasis = node.quasis;
    if (!Array.isArray(expressions) || expressions.length > 0) return null;
    if (!Array.isArray(quasis) || quasis.length !== 1) return null;
    const value = toRecord(toRecord(quasis[0])?.value);
    return typeof value?.cooked === "string" ? value.cooked : null;
  }
  return null;
}

/** Literal texts a rendered expression can evaluate to: `a ? "x" : "y"`, `a && "x"`, `a ?? "x"`. */
function renderedLiterals(node: UnknownRecord | null): string[] {
  if (!node) return [];
  const literal = literalText(node);
  if (literal !== null) return [literal];
  if (node.type === "ConditionalExpression") {
    return [
      ...renderedLiterals(toRecord(node.consequent)),
      ...renderedLiterals(toRecord(node.alternate)),
    ];
  }
  if (node.type === "LogicalExpression") {
    return renderedLiterals(toRecord(node.right)).concat(
      node.operator === "&&" ? [] : renderedLiterals(toRecord(node.left)),
    );
  }
  return [];
}

function attributeName(attribute: UnknownRecord): string | null {
  const name = toRecord(attribute.name);
  if (name?.type === "JSXIdentifier" && typeof name.name === "string") {
    return name.name;
  }
  return null;
}

/** `toast("x")`, `toast.error("x")`, `toastManager.add(...)` is left to review. */
function isToastCall(callee: UnknownRecord | null): boolean {
  if (!callee) return false;
  if (callee.type === "Identifier") return callee.name === "toast";
  if (callee.type !== "MemberExpression") return false;
  const object = toRecord(callee.object);
  return object?.type === "Identifier" && object.name === "toast";
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "MethodDefinition",
  "PropertyDefinition",
]);

/** Whether `node` sits inside a `<Trans>` / `<Plural>` / ... macro element. */
function insideJsxMacro(
  node: UnknownRecord,
  macros: ReadonlySet<string>,
): boolean {
  if (macros.size === 0) return false;
  let current = toRecord(node.parent);
  while (current) {
    if (current.type === "JSXElement") {
      const opening = toRecord(current.openingElement);
      const name = toRecord(opening?.name);
      if (typeof name?.name === "string" && macros.has(name.name)) return true;
    }
    current = toRecord(current.parent);
  }
  return false;
}

function insideFunction(node: UnknownRecord): boolean {
  let current = toRecord(node.parent);
  while (current) {
    if (typeof current.type === "string" && FUNCTION_TYPES.has(current.type)) {
      return true;
    }
    current = toRecord(current.parent);
  }
  return false;
}

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "pt-BR UI text must go through Lingui (t / <Trans>) in apps/web, apps/portal and packages/ui; no `t` at module level.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    if (
      !SCOPE.test(filename) ||
      EXCLUDED.test(filename) ||
      isTestFile(filename)
    ) {
      return {};
    }

    const report = (node: unknown, text: string) => {
      const shown = text.replace(/\s+/g, " ").trim();
      context.report({
        node,
        message: `Untranslated text "${shown.length > 40 ? `${shown.slice(0, 40)}…` : shown}". ${HINT}`,
      });
    };

    // Local names `t` is imported under from @lingui/core/macro, and the JSX
    // macros (Trans, Plural, Select, SelectOrdinal) from @lingui/react/macro.
    const coreMacroT = new Set<string>();
    const jsxMacros = new Set<string>();

    return {
      ImportDeclaration(node: unknown) {
        const record = toRecord(node);
        const source = toRecord(record?.source)?.value;
        if (
          source !== "@lingui/core/macro" &&
          source !== "@lingui/react/macro"
        ) {
          return;
        }
        const specifiers = record?.specifiers;
        if (!Array.isArray(specifiers)) return;
        for (const specifier of specifiers) {
          const spec = toRecord(specifier);
          const imported = toRecord(spec?.imported);
          const local = toRecord(spec?.local);
          if (typeof local?.name !== "string") continue;
          if (source === "@lingui/react/macro") jsxMacros.add(local.name);
          else if (imported?.name === "t") coreMacroT.add(local.name);
        }
      },
      JSXText(node: unknown) {
        const record = toRecord(node);
        const value = record?.value;
        if (
          record &&
          typeof value === "string" &&
          needsTranslation(value) &&
          !insideJsxMacro(record, jsxMacros)
        ) {
          report(node, value);
        }
      },
      JSXAttribute(node: unknown) {
        const attribute = toRecord(node);
        if (!attribute) return;
        const name = attributeName(attribute);
        if (
          !name ||
          !TEXT_ATTRIBUTE.test(name) ||
          NOT_TEXT_ATTRIBUTE.test(name)
        ) {
          return;
        }
        const value = toRecord(attribute.value);
        const texts =
          value?.type === "JSXExpressionContainer"
            ? renderedLiterals(toRecord(value.expression))
            : renderedLiterals(value);
        for (const text of texts) {
          if (needsTranslation(text)) report(node, text);
        }
      },
      JSXExpressionContainer(node: unknown) {
        const container = toRecord(node);
        const parent = toRecord(container?.parent);
        // Attribute values are handled (and filtered by name) above.
        if (!container || parent?.type === "JSXAttribute") return;
        if (insideJsxMacro(container, jsxMacros)) return;
        for (const text of renderedLiterals(toRecord(container.expression))) {
          if (needsTranslation(text)) report(node, text);
        }
      },
      CallExpression(node: unknown) {
        const call = toRecord(node);
        if (!call) return;
        const callee = toRecord(call.callee);
        if (isToastCall(callee)) {
          const args = call.arguments;
          const first = Array.isArray(args) ? toRecord(args[0]) : null;
          const text = literalText(first);
          if (text !== null && needsTranslation(text)) report(node, text);
          return;
        }
        if (
          callee?.type === "Identifier" &&
          typeof callee.name === "string" &&
          coreMacroT.has(callee.name) &&
          !insideFunction(call)
        ) {
          context.report({ node, message: MODULE_LEVEL_T });
        }
      },
      TaggedTemplateExpression(node: unknown) {
        const tagged = toRecord(node);
        const tag = toRecord(tagged?.tag);
        if (
          tagged &&
          tag?.type === "Identifier" &&
          typeof tag.name === "string" &&
          coreMacroT.has(tag.name) &&
          !insideFunction(tagged)
        ) {
          context.report({ node, message: MODULE_LEVEL_T });
        }
      },
    };
  },
};

const MODULE_LEVEL_T =
  "`t` at module level runs once, before any locale is active, and freezes the text in pt-BR. Declare it with `msg` and translate where it renders (i18n._(descriptor)), or move it into a function (docs/architecture/i18n.md).";

export default rule;

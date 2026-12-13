// Gives every code block, table and display equation of a page a distinct
// accessible name, for the moment it is a scroll region.
//
// Each of them scrolls sideways when it is wider than the column (a wide table,
// a long line of code, a long formula at 390px), and while it does it is a
// keyboard-focusable region (components/mdx/scroll-regions.tsx). A focusable
// region without a name is an unlabelled landmark, and two with the same name
// are an ambiguous one (axe `landmark-unique`). A box that fits is not a region
// at all: only a scrolling one takes the role, the tab stop and the name.
//
// The name says what is in the box. A table is named by its caption, or else by
// the heading it sits under ("Tabela: Matriz de permissões"), a display equation
// by the heading it sits under ("Equação: Incerteza combinada"); the second one
// under the same heading gets "(2)". Without a heading, and for code (a region
// fumadocs owns, named by its file title when it has one), the name is counted
// per kind and per page: "Tabela 1", "Código 2" ("Table 1", "Code 2" on an
// English page). A code block titled "Diagrama: ..." or "Diagram: ..." (an
// ASCII diagram: ```text title="Diagrama: ciclo da visita") is named by
// its title alone and is not counted among the code. The label is worked out here, at
// compile time, and carried to the components in mdx-components.tsx as
// `data-region-label`, which they turn into `aria-label` while the box scrolls.

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

type Kind = "code" | "table" | "equation";

// In the language of the page: an English page is a `.en.mdx` file
// (lib/i18n.ts), every other one is pt-BR.
const NAMES: Record<"pt-BR" | "en", Record<Kind, string>> = {
  "pt-BR": { code: "Código", table: "Tabela", equation: "Equação" },
  en: { code: "Code", table: "Table", equation: "Equation" },
};

/** The language of the file being compiled, from its name. */
function languageOf(file: { path?: string } | undefined): "pt-BR" | "en" {
  return file?.path?.endsWith(".en.mdx") === true ? "en" : "pt-BR";
}

/** The title a code block was given in its fence, when it is a diagram's. */
function diagramTitle(node: HastNode): string | undefined {
  const { title } = node.properties ?? {};
  return typeof title === "string" && /^Diagram(a)?\b/i.test(title.trim())
    ? title.trim()
    : undefined;
}

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

function kindOf(node: HastNode): Kind | undefined {
  if (node.type !== "element") return undefined;
  if (node.tagName === "pre") return "code";
  if (node.tagName === "table") return "table";
  const className = node.properties?.className;
  if (
    node.tagName === "span" &&
    Array.isArray(className) &&
    className.includes("katex-display")
  ) {
    return "equation";
  }
  return undefined;
}

/** Whether a node is the visual copy of a formula (KaTeX's HTML, hidden from readers). */
function isHidden(node: HastNode): boolean {
  const { ariaHidden, className } = node.properties ?? {};
  return (
    ariaHidden === true ||
    ariaHidden === "true" ||
    (Array.isArray(className) && className.includes("katex-html"))
  );
}

/** The text a node reads as, with the spaces collapsed. */
function textOf(node: HastNode): string {
  const parts: string[] = [];
  const walk = (current: HastNode) => {
    if (current.type === "text") parts.push(current.value ?? "");
    if (current.type === "element" && isHidden(current)) return;
    for (const child of current.children ?? []) walk(child);
  };
  walk(node);
  return parts.join("").replace(/\s+/g, " ").trim();
}

function captionOf(table: HastNode): string {
  const caption = table.children?.find(
    (child) => child.type === "element" && child.tagName === "caption",
  );
  return caption ? textOf(caption) : "";
}

export function rehypeRegionLabels() {
  return (tree: HastNode, file?: { path?: string }) => {
    const names = NAMES[languageOf(file)];
    const counts: Record<Kind, number> = { code: 0, table: 0, equation: 0 };
    const used = new Map<string, number>();
    let heading = "";

    /** The label, made distinct from the ones already given on the page. */
    const distinct = (base: string) => {
      const times = (used.get(base) ?? 0) + 1;
      used.set(base, times);
      return times === 1 ? base : `${base} (${times})`;
    };

    const visit = (node: HastNode) => {
      if (
        node.type === "element" &&
        node.tagName &&
        HEADINGS.has(node.tagName)
      ) {
        heading = textOf(node);
      }
      const kind = kindOf(node);
      const diagram = kind === "code" ? diagramTitle(node) : undefined;
      if (diagram) {
        node.properties = {
          ...node.properties,
          dataRegionLabel: distinct(diagram),
        };
      } else if (kind) {
        counts[kind] += 1;
        const subject =
          kind === "table"
            ? captionOf(node) || heading
            : kind === "equation"
              ? heading
              : "";
        const label = subject
          ? distinct(`${names[kind]}: ${subject}`)
          : `${names[kind]} ${counts[kind]}`;
        node.properties = { ...node.properties, dataRegionLabel: label };
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
  };
}

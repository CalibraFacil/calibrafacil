type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

type Kind = "code" | "table" | "equation";

const NAMES: Record<"pt-BR" | "en", Record<Kind, string>> = {
  "pt-BR": { code: "Código", table: "Tabela", equation: "Equação" },
  en: { code: "Code", table: "Table", equation: "Equation" },
};

function languageOf(file: { path?: string } | undefined): "pt-BR" | "en" {
  return file?.path?.endsWith(".en.mdx") === true ? "en" : "pt-BR";
}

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

function isHidden(node: HastNode): boolean {
  const { ariaHidden, className } = node.properties ?? {};
  return (
    ariaHidden === true ||
    ariaHidden === "true" ||
    (Array.isArray(className) && className.includes("katex-html"))
  );
}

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

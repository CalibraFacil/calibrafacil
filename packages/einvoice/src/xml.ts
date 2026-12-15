export type XmlNode = {
  name: string;
  attributes: ReadonlyArray<readonly [string, string]>;
  children: readonly XmlNode[];
  text: string | null;
};

type Child = XmlNode | null | undefined | false | "" | readonly Child[];

function flatten(children: readonly Child[]): XmlNode[] {
  const nodes: XmlNode[] = [];
  for (const child of children) {
    if (!child) continue;
    if (Array.isArray(child)) {
      nodes.push(...flatten(child));
    } else if (isNode(child)) {
      nodes.push(child);
    }
  }
  return nodes;
}

function isNode(value: unknown): value is XmlNode {
  return typeof value === "object" && value !== null && "name" in value;
}

export function el(
  name: string,
  attributes: Readonly<Record<string, string | null | undefined>> | null,
  ...children: Child[]
): XmlNode {
  return {
    name,
    attributes: Object.entries(attributes ?? {}).flatMap(([key, value]) =>
      value === null || value === undefined ? [] : [[key, value] as const],
    ),
    children: flatten(children),
    text: null,
  };
}

export function leaf(
  name: string,
  value: string | null | undefined,
  attributes: Readonly<Record<string, string | null | undefined>> | null = null,
): XmlNode | null {
  if (value === null || value === undefined || value === "") return null;
  return { ...el(name, attributes), text: value };
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

function render(node: XmlNode, depth: number): string {
  const indent = "  ".repeat(depth);
  const attributes = node.attributes
    .map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`)
    .join("");
  if (node.text !== null) {
    return `${indent}<${node.name}${attributes}>${escapeText(node.text)}</${node.name}>`;
  }
  if (node.children.length === 0) {
    return `${indent}<${node.name}${attributes}/>`;
  }
  const inner = node.children.map((child) => render(child, depth + 1));
  return [
    `${indent}<${node.name}${attributes}>`,
    ...inner,
    `${indent}</${node.name}>`,
  ].join("\n");
}

export function serializeXml(root: XmlNode): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${render(root, 0)}\n`;
}

export function amount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const units = Math.trunc(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${sign}${units}.${fraction}`;
}

export function compactDate(isoDate: string): string {
  return isoDate.slice(0, 10).replace(/-/g, "");
}

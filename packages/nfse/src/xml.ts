export type XmlChild = XmlElement | string | null | undefined | false;

export type XmlElement = {
  name: string;
  attributes: Readonly<Record<string, string>>;
  children: readonly XmlChild[];
};

export function el(
  name: string,
  children: readonly XmlChild[] | string = [],
  attributes: Readonly<Record<string, string>> = {},
): XmlElement {
  return {
    name,
    attributes,
    children: typeof children === "string" ? [children] : children,
  };
}

export function field(
  name: string,
  value: string | number | null | undefined,
): XmlElement | null {
  if (value === null || value === undefined || value === "") return null;
  return el(name, String(value));
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r/g, "&#xD;");
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#x9;")
    .replace(/\n/g, "&#xA;")
    .replace(/\r/g, "&#xD;");
}

// oxlint-disable-next-line no-control-regex -- the control characters are the point: they are removed.
const FORBIDDEN_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function cleanText(value: string): string {
  return value.replace(FORBIDDEN_CHARACTERS, "");
}

const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

export function serializeXml(element: XmlElement, namespace?: string): string {
  if (!NAME.test(element.name)) {
    throw new Error(`Not an XML name: ${element.name}`);
  }
  // oxlint-disable-next-line unicorn/no-array-sort -- a fresh array; this package targets a lib without toSorted.
  const attributes = Object.keys(element.attributes)
    .sort()
    .map((name) => {
      if (!NAME.test(name)) throw new Error(`Not an XML name: ${name}`);
      return ` ${name}="${escapeAttribute(element.attributes[name] ?? "")}"`;
    })
    .join("");
  const declaration =
    namespace === undefined ? "" : ` xmlns="${escapeAttribute(namespace)}"`;
  const content = element.children
    .map((child) => {
      if (child === null || child === undefined || child === false) return "";
      return typeof child === "string"
        ? escapeText(cleanText(child))
        : serializeXml(child);
    })
    .join("");
  return `<${element.name}${declaration}${attributes}>${content}</${element.name}>`;
}

export const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

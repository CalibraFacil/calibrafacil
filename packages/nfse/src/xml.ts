/**
 * A small XML writer whose output is already in Canonical XML 1.0 form
 * (https://www.w3.org/TR/2001/REC-xml-c14n-20010315), for the documents this
 * package builds itself (the DPS, the event request and their signatures).
 *
 * Because the writer controls every byte, the text it produces IS the
 * canonical form a verifier computes: no whitespace between elements, no
 * comments, no namespace prefixes (the layout forbids them, rule E1228), empty
 * elements as start-end pairs, attributes in lexicographic order and the two
 * escape tables of the recommendation. That is what makes signing possible
 * without a general canonicaliser. It must never be used to re-serialise XML
 * that came from elsewhere.
 */

export type XmlChild = XmlElement | string | null | undefined | false;

export type XmlElement = {
  name: string;
  attributes: Readonly<Record<string, string>>;
  children: readonly XmlChild[];
};

/** An element. `null`, `undefined` and `false` children are skipped. */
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

/** An element holding one text value, or nothing when the value is absent. */
export function field(
  name: string,
  value: string | number | null | undefined,
): XmlElement | null {
  if (value === null || value === undefined || value === "") return null;
  return el(name, String(value));
}

// Canonical XML 1.0, section 2.3: text nodes.
function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r/g, "&#xD;");
}

// Canonical XML 1.0, section 2.3: attribute values.
function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#x9;")
    .replace(/\n/g, "&#xA;")
    .replace(/\r/g, "&#xD;");
}

/** Characters XML 1.0 does not allow in a document at all. */
// oxlint-disable-next-line no-control-regex -- the control characters are the point: they are removed.
const FORBIDDEN_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

/** Text a person typed, made safe to carry in an element: forbidden control characters removed. */
export function cleanText(value: string): string {
  return value.replace(FORBIDDEN_CHARACTERS, "");
}

const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

/**
 * The canonical text of `element`. `namespace` is the default namespace
 * declared on it: pass it for the root of a document and for the apex of a
 * signed subset (whose inherited namespace the canonical form spells out).
 */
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
  // The namespace declaration comes before the attributes (section 2.3).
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

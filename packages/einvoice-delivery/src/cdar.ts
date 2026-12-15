import { frLifecycle } from "./status";
import type { LifecycleEvent } from "./types";

type Element = {
  name: string;
  text: string;
  children: Element[];
};

function localName(tag: string): string {
  const colon = tag.indexOf(":");
  return colon >= 0 ? tag.slice(colon + 1) : tag;
}

function decodeEntities(text: string): string {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function tagName(inner: string): string {
  let end = 0;
  while (end < inner.length) {
    const char = inner[end];
    if (char === " " || char === "\t" || char === "\n" || char === "\r") break;
    if (char === "/" || char === ">") break;
    end += 1;
  }
  return inner.slice(0, end);
}

export function parseXmlTree(xml: string): Element | null {
  const root: Element = { name: "#root", text: "", children: [] };
  const stack: Element[] = [root];
  let index = 0;
  while (index < xml.length) {
    const open = xml.indexOf("<", index);
    if (open < 0) break;
    const parent = stack.at(-1);
    if (parent && open > index) {
      parent.text += decodeEntities(xml.slice(index, open));
    }
    if (xml.startsWith("<!--", open)) {
      const close = xml.indexOf("-->", open);
      index = close < 0 ? xml.length : close + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", open)) {
      const close = xml.indexOf("]]>", open);
      const end = close < 0 ? xml.length : close;
      if (parent) parent.text += xml.slice(open + 9, end);
      index = close < 0 ? xml.length : close + 3;
      continue;
    }
    const close = xml.indexOf(">", open);
    if (close < 0) break;
    const inner = xml.slice(open + 1, close);
    index = close + 1;
    if (inner.startsWith("?") || inner.startsWith("!")) continue;
    if (inner.startsWith("/")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const element: Element = {
      name: localName(tagName(inner)),
      text: "",
      children: [],
    };
    stack.at(-1)?.children.push(element);
    if (!inner.endsWith("/")) stack.push(element);
  }
  return root.children[0] ?? null;
}

function find(element: Element, name: string): Element | null {
  for (const child of element.children) {
    if (child.name === name) return child;
    const nested = find(child, name);
    if (nested) return nested;
  }
  return null;
}

function findAll(element: Element, name: string): Element[] {
  const found: Element[] = [];
  for (const child of element.children) {
    if (child.name === name) found.push(child);
    found.push(...findAll(child, name));
  }
  return found;
}

function textOf(element: Element | null): string | null {
  if (!element) return null;
  const own = element.text.trim();
  if (own) return own;
  for (const child of element.children) {
    const nested = textOf(child);
    if (nested) return nested;
  }
  return null;
}

function parseCdarDate(raw: string | null): Date | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length >= 8) {
    const year = digits.slice(0, 4);
    const month = digits.slice(4, 6);
    const day = digits.slice(6, 8);
    const hour = digits.slice(8, 10) || "00";
    const minute = digits.slice(10, 12) || "00";
    const second = digits.slice(12, 14) || "00";
    const parsed = new Date(
      `${year}-${month}-${day}T${hour}:${minute}:${second}Z`,
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function readCdarLifecycle(xml: string): LifecycleEvent[] {
  const root = parseXmlTree(xml);
  if (!root) return [];
  const acknowledgements = findAll(root, "AcknowledgementDocument");
  const scopes = acknowledgements.length > 0 ? acknowledgements : [root];
  const events: LifecycleEvent[] = [];
  for (const scope of scopes) {
    const referenced = find(scope, "ReferenceReferencedDocument");
    if (!referenced) continue;
    const documentNumber = textOf(find(referenced, "IssuerAssignedID"));
    const statusCode =
      textOf(find(referenced, "ProcessConditionCode")) ??
      textOf(find(referenced, "StatusCode"));
    if (!documentNumber || !statusCode) continue;
    const meaning = frLifecycle(statusCode);
    const status = find(referenced, "SpecifiedDocumentStatus");
    const reason =
      (status ? textOf(find(status, "Reason")) : null) ??
      textOf(find(referenced, "Reason")) ??
      (status ? textOf(find(status, "ReasonCode")) : null);
    events.push({
      documentNumber,
      statusCode,
      status: meaning?.status ?? null,
      providerStatus: meaning?.label ?? statusCode,
      reason,
      at: parseCdarDate(textOf(find(scope, "IssueDateTime"))),
    });
  }
  return events;
}

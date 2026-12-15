import { createHmac, timingSafeEqual } from "node:crypto";
import { arrayField, stringField } from "./http";

function signatureMatches(
  secret: string,
  body: string,
  signature: string | null | undefined,
): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(body, "utf8").digest();
  let received: Buffer;
  try {
    received = Buffer.from(signature.trim(), "base64");
  } catch {
    return false;
  }
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export function verifyIntuitSignature(
  verifierToken: string,
  body: string,
  signature: string | null | undefined,
): boolean {
  return signatureMatches(verifierToken, body, signature);
}

export function verifyXeroSignature(
  webhookKey: string,
  body: string,
  signature: string | null | undefined,
): boolean {
  return signatureMatches(webhookKey, body, signature);
}

export type AccountingChange = {
  account: string;
  entity: "invoice" | "credit_note" | "payment";
  id: string;
};

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

const QUICKBOOKS_ENTITIES: Readonly<
  Record<string, AccountingChange["entity"]>
> = {
  invoice: "invoice",
  creditmemo: "credit_note",
  payment: "payment",
};

export function readQuickBooksWebhook(body: string): AccountingChange[] {
  const json = parse(body);
  const events = Array.isArray(json) ? json : json ? [json] : [];
  return events.flatMap((event) => {
    const type = stringField(event, "type") ?? "";
    const [namespace, entityType] = type.split(".");
    const entity = entityType
      ? QUICKBOOKS_ENTITIES[entityType.toLowerCase()]
      : undefined;
    const account = stringField(event, "intuitaccountid");
    const id = stringField(event, "intuitentityid");
    if (namespace !== "qbo" || !entity || !account || !id) return [];
    return [{ account, entity, id }];
  });
}

const XERO_CATEGORIES: Readonly<Record<string, AccountingChange["entity"]>> = {
  INVOICE: "invoice",
  CREDITNOTE: "credit_note",
};

export function readXeroWebhook(body: string): AccountingChange[] {
  return arrayField(parse(body), "events").flatMap((event) => {
    const category = stringField(event, "eventCategory") ?? "";
    const entity = XERO_CATEGORIES[category.toUpperCase()];
    const account = stringField(event, "tenantId");
    const id = stringField(event, "resourceId");
    if (!entity || !account || !id) return [];
    return [{ account, entity, id }];
  });
}

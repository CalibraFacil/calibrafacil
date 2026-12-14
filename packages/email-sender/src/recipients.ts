import type { CreateEmailOptions } from "resend";

function addresses(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string");
  }
  return [];
}

function bareAddress(value: string): string {
  const open = value.indexOf("<");
  const close = open >= 0 ? value.indexOf(">", open + 1) : -1;
  const inner = close > open + 1 ? value.slice(open + 1, close) : value;
  return inner.trim().toLowerCase();
}

export function undeliverableRecipient(
  payload: Pick<CreateEmailOptions, "to" | "cc" | "bcc">,
): string | null {
  for (const recipient of [
    ...addresses(payload.to),
    ...addresses(payload.cc),
    ...addresses(payload.bcc),
  ]) {
    const address = bareAddress(recipient);
    if (address.endsWith(".invalid")) return address;
  }
  return null;
}

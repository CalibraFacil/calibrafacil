import type { CreateEmailOptions } from "resend";

function addresses(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string");
  }
  return [];
}

function bareAddress(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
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

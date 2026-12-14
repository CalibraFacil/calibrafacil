export interface MailHeaderBrand {
  name: string;
  supportEmail?: string;
  isWhiteLabel?: boolean;
}

export function sanitizeMailHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function getEmailAddress(value: string): string {
  const open = value.indexOf("<");
  const close = open === -1 ? -1 : value.indexOf(">", open + 1);
  if (close > open + 1) return value.slice(open + 1, close).trim();
  return value.trim();
}

export function formatFromEmail(
  fromEmail: string,
  brand: MailHeaderBrand | undefined,
): string {
  if (!brand?.isWhiteLabel) return fromEmail;
  return `${sanitizeMailHeader(brand.name)} via CalibraFácil <${getEmailAddress(fromEmail)}>`;
}

export function formatLabFromHeader(
  displayName: string,
  fromAddress: string,
): string {
  const name = displayName.replace(/[\r\n"]+/g, " ").trim();
  return `${name} <${fromAddress}>`;
}

export function getReplyToEmail(
  brand: MailHeaderBrand | undefined,
): string | undefined {
  const email = brand?.supportEmail?.trim();
  if (!email || !email.includes("@")) return undefined;
  return sanitizeMailHeader(email);
}

export function stripBrandSender<B extends { name: string; sender?: unknown }>(
  brand: B | undefined,
): B | undefined {
  if (!brand?.sender) return brand;
  return { ...brand, sender: undefined };
}

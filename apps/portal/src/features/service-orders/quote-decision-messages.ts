import { msg } from "@lingui/core/macro";
import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";

export const QUOTE_DECISION_ERROR = {
  approved: msg`Não foi possível aprovar o orçamento. Tente novamente.`,
  rejected: msg`Não foi possível recusar o orçamento. Tente novamente.`,
} as const;

export const QUOTE_EXPIRED_NOTE = msg`A validade deste orçamento passou: o laboratório pode rever o valor ao receber sua decisão.`;

export function isQuoteExpired(
  validUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!validUntil) return false;
  const day = new Date(validUntil);
  if (Number.isNaN(day.getTime())) return false;
  return dateOnlyDaysBetween(now, day) < 0;
}

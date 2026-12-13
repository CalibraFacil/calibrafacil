import { msg } from "@lingui/core/macro";
import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";

/**
 * What a failed quote decision says, in the signed-in order page and on the
 * public quote link alike: the same words in both, never the transport's
 * "Falha ao …" line.
 */
export const QUOTE_DECISION_ERROR = {
  approved: msg`Não foi possível aprovar o orçamento. Tente novamente.`,
  rejected: msg`Não foi possível recusar o orçamento. Tente novamente.`,
} as const;

/** Shown beside a quote whose validity has passed. */
export const QUOTE_EXPIRED_NOTE = msg`A validade deste orçamento passou: o laboratório pode rever o valor ao receber sua decisão.`;

/**
 * Whether the quote's "válido até" day is behind the laboratory's today. The
 * API still accepts a decision on such a quote (it checks the status, not the
 * date), so this only informs the customer; it never blocks the buttons.
 */
export function isQuoteExpired(
  validUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!validUntil) return false;
  const day = new Date(validUntil);
  if (Number.isNaN(day.getTime())) return false;
  return dateOnlyDaysBetween(now, day) < 0;
}

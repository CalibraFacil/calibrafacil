export const SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS = [30, 14, 7] as const;

export const DEFAULT_EXPIRY_LEAD_DAYS = [30, 15, 7] as const;

export interface SigningCertificateExpiryInput {
  leadDays?: readonly number[];
  validUntil: Date;
  now: Date;
  alreadyAlertedLeadDays: readonly number[];
}

export interface SigningCertificateExpiryDecision {
  shouldAlert: boolean;
  leadTimeDays: number | null;
  daysUntilExpiry: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function utcMidnight(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function daysUntilCalendar(from: Date, target: Date): number {
  return Math.round((utcMidnight(target) - utcMidnight(from)) / MS_PER_DAY);
}

export function decideSigningCertificateExpiryAlert(
  input: SigningCertificateExpiryInput,
): SigningCertificateExpiryDecision {
  const daysUntilExpiry = daysUntilCalendar(input.now, input.validUntil);

  const leadDays = input.leadDays ?? DEFAULT_EXPIRY_LEAD_DAYS;
  const widest = Math.max(...leadDays);

  if (daysUntilExpiry < 0 || daysUntilExpiry > widest) {
    return { shouldAlert: false, leadTimeDays: null, daysUntilExpiry };
  }

  const ascending = [...leadDays].sort((a, b) => a - b);
  const leadTimeDays =
    ascending.find((lead) => daysUntilExpiry <= lead) ?? null;

  if (leadTimeDays === null) {
    return { shouldAlert: false, leadTimeDays: null, daysUntilExpiry };
  }

  if (input.alreadyAlertedLeadDays.includes(leadTimeDays)) {
    return { shouldAlert: false, leadTimeDays, daysUntilExpiry };
  }

  return { shouldAlert: true, leadTimeDays, daysUntilExpiry };
}

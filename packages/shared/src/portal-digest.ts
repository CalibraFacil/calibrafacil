export type PortalDigestFrequency = "DAILY" | "WEEKLY";

export function portalDigestFrequenciesFor(
  date: Date,
): PortalDigestFrequency[] {
  return date.getUTCDay() === 1 ? ["DAILY", "WEEKLY"] : ["DAILY"];
}

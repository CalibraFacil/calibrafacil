export const SCOPE_VERDICTS = [
  "inside",
  "partly_outside",
  "outside",
  "unverified",
  "not_accredited",
] as const;

export type ScopeVerdict = (typeof SCOPE_VERDICTS)[number];

export function isScopeVerdict(value: unknown): value is ScopeVerdict {
  return SCOPE_VERDICTS.some((verdict) => verdict === value);
}

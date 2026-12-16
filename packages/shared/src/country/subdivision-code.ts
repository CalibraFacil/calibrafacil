const BRAZILIAN_STATES: ReadonlySet<string> = new Set([
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
]);

export function subdivisionShort(code: string): string {
  const trimmed = code.trim().toUpperCase();
  const dash = trimmed.indexOf("-");
  return dash >= 0 ? trimmed.slice(dash + 1) : trimmed;
}

export function subdivisionFromBrazilianState(
  state: string | null | undefined,
): string | null {
  const wanted = (state ?? "").trim().toUpperCase();
  if (!wanted) return null;
  const short = wanted.startsWith("BR-") ? wanted.slice(3) : wanted;
  return BRAZILIAN_STATES.has(short) ? `BR-${short}` : null;
}

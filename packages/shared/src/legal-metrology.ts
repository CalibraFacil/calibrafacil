export const REGULATION_CATEGORY_BY_ASSET_TYPE_SLUG = {
  "balanca-digital": "Balanças (IPNA)",
  hidrometro: "Hidrômetros",
  esfigmomanometro: "Esfigmomanômetros",
  "medidor-gas": "Medidores de gás",
} as const satisfies Record<string, string>;

export function regulationCategoryForAssetTypeSlug(
  slug: string | null | undefined,
): string | null {
  if (!slug) return null;
  const map: Record<string, string> = REGULATION_CATEGORY_BY_ASSET_TYPE_SLUG;
  return map[slug] ?? null;
}

export const METROLOGY_REGIMES = ["INDUSTRIAL", "LEGAL", "UNKNOWN"] as const;
export type MetrologyRegimeValue = (typeof METROLOGY_REGIMES)[number];

export const REGULATED_INTERVAL_KINDS = [
  "fixed_months",
  "max_months_from_install",
  "per_technology",
  "not_nationally_fixed",
  "years_after_calendar_year",
  "ends_on_december_31",
  "window",
] as const;
export type RegulatedIntervalKind = (typeof REGULATED_INTERVAL_KINDS)[number];

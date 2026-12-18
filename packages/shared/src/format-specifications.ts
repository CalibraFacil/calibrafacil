export type SpecFieldDefinition = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "weighing_ranges";
  options?: string[];
  unit?: string | null;
  required?: boolean;
};

export type DisplaySpec = { key?: string; label: string; value: string };

export function formatSpecificationsForDisplay(
  definition: SpecFieldDefinition[] | null | undefined,
  specifications: Record<string, unknown> | null | undefined,
): DisplaySpec[] {
  if (!Array.isArray(definition) || !specifications) return [];

  const specs: DisplaySpec[] = [];
  for (const field of definition) {
    if (field.type === "weighing_ranges") continue;

    const raw = specifications[field.key];
    if (raw === null || raw === undefined || raw === "") continue;

    const base = String(raw);
    const value =
      field.type === "number" && field.unit ? `${base} ${field.unit}` : base;
    specs.push({ key: field.key, label: field.label, value });
  }
  return specs;
}

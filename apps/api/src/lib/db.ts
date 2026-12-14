import { z } from "zod";

function rowsOf(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  if (typeof result === "object" && result !== null && "rows" in result) {
    const rows = Reflect.get(result, "rows");
    if (Array.isArray(rows)) return rows;
  }
  throw new Error("A raw SQL execute returned a result of an unknown shape");
}

export function executeRows<S extends z.ZodType>(
  result: unknown,
  schema: S,
): Array<z.output<S>> {
  return rowsOf(result).map((row) => schema.parse(row));
}

export function executeRowCount(result: unknown): number {
  return rowsOf(result).length;
}
